'use client';

import { useRef, useState } from 'react';

import { effectivePrecheckState, INTENT_DISCLOSURE } from '@/lib/services/submissionPrecheckRules';
import { precheckOwnSubmission, updateSubmissionInterest } from '@/app/actions/submissionPrecheck';

export default function SubmissionPrecheckPanel({
  id,
  precheck,
  dirty,
  locale,
  onChange,
}: {
  id: string;
  precheck: any;
  dirty: boolean;
  locale: string;
  onChange: (value: any) => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [nextAt, setNextAt] = useState('');
  const requestKey = useRef<{ snapshotHash: string; key: string }>();
  const activeRunKey = useRef<string>();
  const currentSnapshot = useRef(precheck.snapshotHash);
  currentSnapshot.current = precheck.snapshotHash;
  const zh = locale === 'cn' || locale === 'tw';
  const state = effectivePrecheckState(precheck),
    issues = [...(precheck?.result?.issues || []), ...(precheck?.result?.holds || [])];
  async function run() {
    const snapshotHash = precheck.snapshotHash;
    if (!requestKey.current || requestKey.current.snapshotHash !== snapshotHash)
      requestKey.current = { snapshotHash, key: crypto.randomUUID() };
    const request = requestKey.current;
    activeRunKey.current = request.key;
    setBusy(true);
    setError('');
    try {
      const response = await precheckOwnSubmission(id, snapshotHash, request.key);
      if (currentSnapshot.current !== snapshotHash || activeRunKey.current !== request.key) return;
      if (response.success) {
        onChange(response.precheck);
        if (requestKey.current?.snapshotHash === snapshotHash && requestKey.current?.key === request.key)
          requestKey.current = undefined;
        setNextAt('');
      } else {
        setError(response.error || 'Precheck unavailable');
        setNextAt(response.nextAt || '');
      }
    } catch {
      if (currentSnapshot.current === snapshotHash && activeRunKey.current === request.key)
        setError(
          zh
            ? '连接中断；保留原稿，同一快照重试复用请求键，新版本使用新键。'
            : 'Connection interrupted. Retry reuses the key for this snapshot; a new version uses a new key.',
        );
    } finally {
      if (activeRunKey.current === request.key) {
        activeRunKey.current = undefined;
        setBusy(false);
      }
    }
  }
  async function intent(operation: 'confirm' | 'cancel' | 'withdraw') {
    setBusy(true);
    setError('');
    try {
      const result = await updateSubmissionInterest(id, precheck.snapshotHash, operation);
      if (result.success) onChange(result.precheck);
      else setError(result.error || 'Unable to update');
    } catch {
      setError('Connection interrupted; original draft retained.');
    } finally {
      setBusy(false);
    }
  }
  const verification = new URL(
    '.well-known/aibesttool-verification.txt',
    precheck.websiteUrl?.replace(/\/?$/, '/') || 'https://example.invalid/',
  ).toString();
  return (
    <section className='space-y-4 rounded border border-cyan-200 bg-cyan-50 p-4' aria-label='Submission precheck'>
      <h2 className='text-xl font-semibold'>{zh ? '免费预检与原稿状态' : 'Free precheck and original-draft status'}</h2>
      <p>
        {dirty
          ? zh
            ? '材料已修改：先保存，旧结果与意向不适用于新稿。'
            : 'Materials changed: save first; old results and interest do not approve this version.'
          : state}{' '}
        · {precheck?.rulesVersion}
      </p>
      <p>
        {zh ? '预览到期时间：' : 'Preview expires: '}
        {precheck?.expiresAt || 'unavailable'}
        {state === 'archived'
          ? zh
            ? '（已归档；无扣款，可保留历史或撤回）'
            : ' (archived; no charge; history retained)'
          : null}
      </p>
      {precheck?.ownershipChallenge ? (
        <div>
          <p>
            {zh
              ? '官网归属验证：在以下公开文本文件放入这一段随机值。验证邮箱的域名只作信号，不作为拒绝依据。'
              : 'Ownership check: place this challenge in the following public text file. Email domain is only a signal, never proof or a rejection rule.'}
          </p>
          <code className='block break-all'>{verification}</code>
          <code className='block break-all'>{precheck.ownershipChallenge}</code>
        </div>
      ) : null}
      <button
        type='button'
        disabled={busy || dirty || !precheck?.snapshotHash || ['archived', 'withdrawn'].includes(state)}
        onClick={run}
        className='rounded bg-cyan-800 p-3 text-white'
      >
        {busy
          ? zh
            ? '检查中…'
            : 'Checking…'
          : zh
            ? '检查已保存的原稿（只读公开网址）'
            : 'Precheck saved draft (public read-only URLs)'}
      </button>
      <p>
        {zh
          ? '保存不扣次数。新政策账号滚动 7 天最多 2 个新产品预检、2 个未完成新稿；每个实体最多 3 次用户远程复检。平台失败不扣次数。旧权益与独立选品不套用此限额。'
          : 'Saving uses no allowance. New-policy accounts: two new-product prechecks per rolling seven days, two unfinished drafts, three user remote rechecks per entity. Platform failures use no allowance. Legacy rights and independent editorial are exempt.'}
      </p>
      {error ? (
        <p role='alert' className='text-red-700'>
          {error}
        </p>
      ) : null}
      {nextAt || precheck?.nextAt || precheck?.platformRetryAt ? (
        <p>
          {zh ? '下次可用：' : 'Next available: '}
          {nextAt || precheck?.nextAt || precheck?.platformRetryAt}
        </p>
      ) : null}
      {issues.length ? (
        <ul className='list-disc pl-5'>
          {issues.map((item: any, index: number) => (
            <li key={`${item.code}:${item.field}:${index}`}>
              <strong>{item.code}</strong> · {item.field} ·{' '}
              {item.responsibility === 'platform'
                ? zh
                  ? '平台待处理'
                  : 'Platform hold'
                : zh
                  ? '可自行补件'
                  : 'Material correction'}
              : {item.message}
            </li>
          ))}
        </ul>
      ) : null}
      {precheck?.result?.evidence?.length ? (
        <details>
          <summary>{zh ? '本次实际证据时间与指纹' : 'Actual evidence times and fingerprints'}</summary>
          <ul className='break-all'>
            {precheck.result.evidence.map((item: any) => (
              <li key={item.url}>
                {item.contentType} · HTTP {item.status} · {item.checkedAt} · SHA256 {item.sha256}
                {item.width ? ` · ${item.width}×${item.height}` : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {precheck?.events?.length ? (
        <details>
          <summary>{zh ? '本人检查历史（有界保留）' : 'My bounded check history'}</summary>
          <ul className='break-all'>
            {precheck.events.map((entry: any) => (
              <li key={entry.key}>
                {entry.at} · {entry.kind} · {entry.state || entry.code || ''} · {entry.snapshotHash} ·{' '}
                {(entry.codes || []).join(', ')}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <p>{INTENT_DISCLOSURE}</p>
      {precheck?.newUserPolicy && state === 'precheck_complete' && !dirty ? (
        <>
          {precheck.intent?.active ? (
            <>
              <p>
                {zh
                  ? '已保存站内意向，未订阅邮件、未创建订单。'
                  : 'On-site interest saved; no email subscription or order created.'}
              </p>
              <button type='button' disabled={busy} onClick={() => intent('cancel')} className='rounded border p-2'>
                {zh ? '撤回意向' : 'Cancel interest'}
              </button>
            </>
          ) : (
            <button type='button' disabled={busy} onClick={() => intent('confirm')} className='rounded border p-3'>
              Notify me here when $9 publishing opens
            </button>
          )}
        </>
      ) : null}
      <button type='button' disabled={busy} onClick={() => intent('withdraw')} className='ml-3 rounded border p-2'>
        {zh ? '撤回原草稿（保留历史）' : 'Withdraw draft (retain history)'}
      </button>
    </section>
  );
}
