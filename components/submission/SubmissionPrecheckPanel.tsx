'use client';

import { useEffect, useRef, useState } from 'react';

import { effectivePrecheckState, INTENT_DISCLOSURE } from '@/lib/services/submissionPrecheckRules';
import { precheckOwnSubmission, updateSubmissionInterest } from '@/app/actions/submissionPrecheck';

import { focusField, issueLabel, issueLabelForState, trackFlow, whenVisible } from './flow';

export default function SubmissionPrecheckPanel({
  id,
  precheck,
  dirty,
  locale,
  onChange,
  onRun,
  entry = 'resume',
  parentBusy = false,
}: {
  id: string;
  precheck: any;
  dirty: boolean;
  locale: string;
  onChange: (value: any) => void;
  onRun?: () => Promise<void>;
  entry?: string;
  parentBusy?: boolean;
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
    issues = Array.from(
      new Map(
        [...(precheck?.result?.issues || []), ...(precheck?.result?.holds || [])].map((item: any) => [
          item.field,
          item,
        ]),
      ).values(),
    ) as any[];
  const t = (en: string, cn: string, tw: string) => (locale === 'tw' ? tw : zh ? cn : en);
  const correctionRef = useRef<HTMLHeadingElement>(null);
  const review = !['archived', 'withdrawn'].includes(state) ? precheck.feedback : undefined;
  const corrections = review?.outcome === 'needs_changes' ? review.issues : [];
  useEffect(() => {
    if (!dirty && !parentBusy && corrections.length)
      return whenVisible(correctionRef.current, () =>
        trackFlow('corrections_visible', entry, undefined, undefined, {
          id,
          hash: precheck.snapshotHash,
          round: review.round,
          checkedAt: review.checkedAt,
        }),
      );
  }, [dirty, parentBusy, corrections.length, id, entry, precheck.snapshotHash, review?.round, review?.checkedAt]);
  const offerRef = useRef<HTMLButtonElement>(null);
  const showInterest = precheck?.newUserPolicy && state === 'precheck_complete' && !dirty;
  useEffect(() => {
    if (showInterest && !precheck.intent?.active && !parentBusy)
      return whenVisible(offerRef.current, () =>
        trackFlow('interest_visible', entry, undefined, undefined, { id, hash: precheck.snapshotHash }),
      );
  }, [showInterest, precheck.snapshotHash, precheck.intent?.active, id, entry, parentBusy]);
  async function run() {
    if (busy || parentBusy || activeRunKey.current) return;
    if (onRun) {
      await onRun();
      return;
    }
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
    <section
      className='space-y-4 break-words rounded border border-cyan-200 bg-cyan-50 p-4'
      aria-label='Submission precheck'
    >
      <h2 className='text-xl font-semibold'>{zh ? '免费预检与原稿状态' : 'Free precheck and original-draft status'}</h2>
      <p>
        {dirty
          ? zh
            ? '材料已修改：先保存，旧结果与意向不适用于新稿。'
            : 'Materials changed: save first; old results and interest do not approve this version.'
          : review?.outcome === 'passed'
            ? t(
                'Independent review complete. Checkout remains closed.',
                '独立审核已通过，暂未开放付款。',
                '獨立審核已通過，暫未開放付款。',
              )
            : issueLabelForState(state, locale)}
      </p>
      {corrections.length > 0 && (
        <div className='space-y-2'>
          <h3 ref={correctionRef} className='font-semibold'>
            {t('Independent review · corrections', '独立审核需补件', '獨立審核需補件')} ({corrections.length})
          </h3>
          {corrections.map((item: { code: string; field: string; locale: string }) => {
            const target = (item.locale === 'en' ? 'submission' : item.locale) + '-' + item.field;
            return (
              <div key={target}>
                <strong>
                  {item.locale.toUpperCase()} · {issueLabel(item.field, locale)}
                </strong>
                <p>
                  {item.code === 'fact_scope'
                    ? t(
                        'The retention claim is too broad. For each data type, give the retention period, when it starts, exceptions and an official source.',
                        '保存期限的适用范围不清。请按数据类型写明期限、起算点和例外，并附官方依据。',
                        '保存期限的適用範圍不清。請按資料類型寫明期限、起算點和例外，並附官方依據。',
                      )
                    : t(
                        'Media rights are unclear. Document permission for both the logo and screenshot with a public source, or replace them with authorized images.',
                        '素材授权依据不足。请说明 Logo 与截图的使用许可，附公开授权链接，或替换成有权使用的素材。',
                        '素材授權依據不足。請說明 Logo 與截圖的使用許可，附公開授權連結，或換成有權使用的素材。',
                      )}
                </p>
                <button type='button' className='underline' onClick={() => focusField(target)}>
                  {t('Edit this field', '修改此项', '修改此項')}
                </button>
                {item.code === 'fact_scope' && item.locale === 'en' && (
                  <p>
                    {t(
                      'Check related storage claims in your English pricing notes. Distinguish the provider’s policy from verified deletion.',
                      '请一并核对英文费用说明中的存储表述，区分官方政策和已验证的删除行为。',
                      '請一併核對英文費用說明中的儲存敘述，區分官方政策和已驗證的刪除行為。',
                    )}{' '}
                    <button type='button' className='underline' onClick={() => focusField('submission-pricingNotes')}>
                      {issueLabel('pricingNotes', locale)}
                    </button>
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {['archived', 'withdrawn'].includes(state) && (
        <p>
          {t(
            'No charge. Save this original draft to restore it, then check the new version. Previous interest is not renewed.',
            '未扣款。请主动保存原稿以恢复，再检查新版本。旧意向不会自动恢复。',
            '未扣款。請主動儲存原稿以恢復，再檢查新版本。舊意向不會自動恢復。',
          )}
        </p>
      )}
      {!dirty && !['archived', 'withdrawn'].includes(state) && issues.length > 0 && (
        <ul className='space-y-2'>
          {issues.map((item) => {
            const field = item.field === 'media' ? 'imageUrl' : item.field;
            const ownership = field === 'ownership';
            const correct =
              item.responsibility === 'submitter' && !['duplicate', 'redirect_duplicate'].includes(item.code);
            const title = issueLabel(item.field, locale);
            const reason: Record<string, string> = {
              ownership_unverified: '请按下方说明验证官网归属。',
              translation_pending: '平台待核对译文，不影响英文检查。',
              independent_qa_pending: '还需独立审核，登记意向不会下单。',
              fact_conflict: '资料存在冲突，待平台核实。',
              media_or_source_invalid: '请检查图片格式、尺寸或来源链接。',
              invalid_source_url: '请提供完整、可公开访问的网址。',
              two_official_sources_required: '请提供两个不同的官方页面。',
              source_limit: '最多提供四个官方页面。',
              english_required: '请填写英文。',
              meaningless_text: '请用具体信息替换重复文本。',
              placeholder: '请替换占位文字。',
              source_unavailable: '请检查网址是否公开可用。',
              unsafe_public_url: '请改用安全的公开网址。',
              duplicate: '请在已有记录上更正。',
              redirect_duplicate: '跳转后指向已有产品，请走认领或更正。',
            };
            return (
              <li key={item.field}>
                <strong>{title}</strong>
                {' · '}
                {zh
                  ? reason[item.code] || (correct ? '请核对并补齐此项。' : '平台待核查，暂不需要修改。')
                  : [
                        'evidence_missing',
                        'invalid_source_url',
                        'placeholder',
                        'english_required',
                        'meaningless_text',
                      ].includes(item.code)
                    ? item.code === 'invalid_source_url'
                      ? 'Enter an absolute public HTTP or HTTPS URL.'
                      : 'Provide specific information that meets the field requirements.'
                    : item.message}
                {(correct || ownership) && (
                  <button type='button' className='ml-2 underline' onClick={() => focusField('submission-' + field)}>
                    {ownership ? (zh ? '查看验证方法' : 'See instructions') : zh ? '修改此项' : 'Fix this field'}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button
        type='button'
        disabled={
          busy ||
          parentBusy ||
          dirty ||
          !!review ||
          !precheck?.snapshotHash ||
          ['archived', 'withdrawn'].includes(state)
        }
        onClick={run}
        className='rounded bg-cyan-800 p-3 text-white'
      >
        {busy || parentBusy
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
      <p>
        {zh ? '预览到期时间：' : 'Preview expires: '}
        {precheck?.expiresAt || 'unavailable'}
        {state === 'archived'
          ? zh
            ? '（已归档；无扣款，可保留历史或撤回）'
            : ' (archived; no charge; history retained)'
          : null}
      </p>
      {precheck?.ownershipChallenge && !dirty ? (
        <div id='submission-ownership' tabIndex={-1}>
          <p>
            {zh
              ? '官网归属验证：在以下公开文本文件放入这一段随机值。验证邮箱的域名只作信号，不作为拒绝依据。'
              : 'Ownership check: place this challenge in the following public text file. Email domain is only a signal, never proof or a rejection rule.'}
          </p>
          <code className='block break-all'>{verification}</code>
          <code className='block break-all'>{precheck.ownershipChallenge}</code>
        </div>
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
      {!dirty && !review && !['archived', 'withdrawn'].includes(state) && precheck?.result?.englishRemoteChecked ? (
        <p>
          {zh
            ? '英文公开资料已检查，简繁译文和官网归属请查看上方结果。'
            : 'English public evidence checks ran. Translation, ownership and any other listed issues remain pending; this is not publishing approval.'}
        </p>
      ) : null}
      <details>
        <summary>{zh ? '意向與權益說明' : 'Interest and rights terms'}</summary>
        <p>{INTENT_DISCLOSURE}</p>
      </details>
      {showInterest || (!dirty && precheck.canCancelInterest) ? (
        <>
          {(precheck.canCancelInterest || precheck.intent?.active) && (
            <>
              <p>
                {!showInterest || !precheck.intent?.active
                  ? t(
                      'Your previous interest is on file but does not qualify. No charge.',
                      '原意向留档，已不计入合格意向。未扣款。',
                      '原意向留存，已不計入合格意向。未扣款。',
                    )
                  : zh
                    ? '已保存站内意向，未订阅邮件、未创建订单。'
                    : 'On-site interest saved; no email subscription or order created.'}
              </p>
              <button
                type='button'
                disabled={busy || parentBusy}
                onClick={() => intent('cancel')}
                className='rounded border p-2'
              >
                {zh ? '撤回意向' : 'Cancel interest'}
              </button>
            </>
          )}
          {showInterest && !precheck.intent?.active && (
            <button
              type='button'
              disabled={busy || parentBusy}
              ref={offerRef}
              onClick={() => intent('confirm')}
              className='rounded border p-3'
            >
              {precheck.intent?.requiresReconfirmation
                ? t(
                    'Reconfirm US$9 interest · No charge',
                    '再次确认 US$9 意向（不扣款）',
                    '再次確認 US$9 意向（不扣款）',
                  )
                : locale === 'tw'
                  ? '登記一次性 US$9 收錄意向（不扣款）'
                  : zh
                    ? '登记一次性 US$9 收录意向（不扣款）'
                    : 'Register interest in a one-time US$9 listing · No charge'}
            </button>
          )}
        </>
      ) : null}
      <button
        type='button'
        disabled={busy || parentBusy}
        onClick={() => intent('withdraw')}
        className='ml-3 rounded border p-2'
      >
        {zh ? '撤回原草稿（保留历史）' : 'Withdraw draft (retain history)'}
      </button>
    </section>
  );
}
