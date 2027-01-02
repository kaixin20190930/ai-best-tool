'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { submissionMaterialGaps } from '@/lib/services/submissionMaterials';
import { precheckMaterialIssues } from '@/lib/services/submissionPrecheckRules';
import {
  evidenceLabels,
  focusField,
  issueLabel,
  issueLabelForState,
  trackFlow,
  whenVisible,
} from '@/components/submission/flow';
import SubmissionPolicyNotice from '@/components/submission/SubmissionPolicyNotice';
import SubmissionPrecheckPanel from '@/components/submission/SubmissionPrecheckPanel';
import { precheckOwnSubmission } from '@/app/actions/submissionPrecheck';
import { submitTool, type SubmitToolInput } from '@/app/actions/submitTool';
import { Link } from '@/app/navigation';

const blank: SubmitToolInput = {
  website: '',
  url: '',
  description: '',
  detail: '',
  categoryId: '',
  tags: '',
  pricing: '',
  imageUrl: '',
  thumbnailUrl: '',
};
export default function SubmitForm({
  categories,
  locale,
  initialDraft,
  initialPrecheck,
  authenticated,
  legacyReviewEligible = false,
  className,
}: {
  categories: { id: string; name?: unknown; title?: unknown; slug?: string }[];
  locale: string;
  initialDraft?: SubmitToolInput;
  initialPrecheck?: any;
  authenticated: boolean;
  legacyReviewEligible?: boolean;
  className?: string;
}) {
  const search = useSearchParams();
  const editRevision = useRef(0);
  const saveLock = useRef(false);
  const checkKey = useRef<{ snapshotHash: string; key: string }>();
  const resultRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const focusResult = () =>
    requestAnimationFrame(() => {
      resultRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
      resultRef.current?.focus({ preventScroll: true });
    });
  const [precheck, setPrecheck] = useState<any>(initialPrecheck || null),
    [dirty, setDirty] = useState(false);
  const [values, setValues] = useState<SubmitToolInput>(initialDraft || blank);
  const [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const cn = locale === 'cn',
    tw = locale === 'tw',
    zh = cn || tw;
  const t = (en: string, simplified: string, traditional: string) => (tw ? traditional : cn ? simplified : en);
  const restoring = authenticated && !legacyReviewEligible && ['archived', 'withdrawn'].includes(precheck?.state);
  const interacted = useRef(false);
  const invalid = useRef(false);
  const loginAttempt = useRef<string>();
  const localId = search.get('localDraft');
  const entry = !authenticated ? 'guest' : initialDraft ? 'resume' : localId ? 'restored' : 'new';
  const [shown, setShown] = useState<{ attempt: string; ms: number }>();
  const outcomeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (legacyReviewEligible) return;
    trackFlow('arrived', entry);
    return whenVisible(primaryRef.current, () => trackFlow('visible', entry));
  }, [entry, legacyReviewEligible]);
  useEffect(() => {
    if (shown && !dirty && !busy)
      return whenVisible(outcomeRef.current, () => trackFlow('result_shown', entry, shown.attempt, shown.ms));
  }, [shown, entry, dirty, busy]);

  useEffect(() => {
    if (initialDraft || !localId) return;
    try {
      if (!/^[a-f0-9-]{36}$/i.test(localId)) throw new Error();
      const saved = JSON.parse(localStorage.getItem(`submission:v1:${localId}`) || 'null');
      if (saved?.version !== 1 || typeof saved.values?.url !== 'string' || typeof saved.values?.website !== 'string')
        throw new Error();
      if (authenticated) {
        loginAttempt.current = saved.attempt;
        trackFlow('login_return', entry, saved.attempt);
      }
      setValues({ ...blank, ...saved.values, toolId: undefined });
      setMessage(
        authenticated
          ? t(
              'Draft restored. Confirm before checking. No check has started.',
              '草稿已恢复，请确认后检查。尚未发起检查。',
              '草稿已恢復，請確認後檢查。尚未發起檢查。',
            )
          : t(
              'Draft restored locally. Sign in to continue.',
              '已恢复本机草稿，请登录继续。',
              '已恢復本機草稿，請登入繼續。',
            ),
      );
      if (authenticated) trackFlow('restored', entry, saved.attempt);
      requestAnimationFrame(() => primaryRef.current?.focus());
    } catch {
      if (authenticated) trackFlow('restore_failed', entry);
      setError(
        t(
          'No local copy found. Retry in the same browser or resume a saved draft.',
          '未找到本机副本。请在原浏览器重试或继续已保存的原稿。',
          '找不到本機副本。請在原瀏覽器重試或繼續已儲存的原稿。',
        ),
      );
    }
  }, [initialDraft, localId, authenticated]);
  const missing = legacyReviewEligible ? [] : precheckMaterialIssues(values);
  const firstMissing = missing[0]?.field;
  const gaps = legacyReviewEligible
    ? submissionMaterialGaps(values)
    : Array.from(new Set(missing.map((item) => issueLabel(item.field, locale))));
  async function checkSaved(id: string, snapshot: any, revision: number) {
    if (!snapshot?.snapshotHash || editRevision.current !== revision) return;
    setError('');
    if (!checkKey.current || checkKey.current.snapshotHash !== snapshot.snapshotHash)
      checkKey.current = { snapshotHash: snapshot.snapshotHash, key: crypto.randomUUID() };
    try {
      const attempt = checkKey.current.key,
        started = performance.now();
      trackFlow('check_click', entry, attempt);
      const response = await precheckOwnSubmission(id, snapshot.snapshotHash, attempt);
      if (!response.success) trackFlow('check_failed', entry, attempt, performance.now() - started);
      if (editRevision.current !== revision) return;
      if (response.success) {
        setPrecheck(response.precheck);
        setShown({ attempt, ms: performance.now() - started });
        checkKey.current = undefined;
      } else
        setError(
          locale === 'en'
            ? 'Draft saved. ' + (response.error || 'Check unavailable; retry the saved check.')
            : '原稿已保存。' + (response.error || '檢查暫不可用，請只重試檢查。'),
        );
    } catch {
      trackFlow('interrupted', entry, checkKey.current?.key);
      if (editRevision.current === revision)
        setError(
          locale === 'en'
            ? 'Draft saved. Check connection interrupted; retry the saved check without saving again.'
            : '原稿已保存；檢查連線中斷，請只重試檢查。',
        );
    } finally {
      focusResult();
    }
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveLock.current) return;
    const action = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
    const shouldCheck = !legacyReviewEligible && !restoring && action !== 'save';
    const flowAttempt = legacyReviewEligible ? undefined : crypto.randomUUID();
    setError('');
    setMessage('');
    if (authenticated && !legacyReviewEligible) trackFlow(shouldCheck ? 'primary' : 'save_only', entry, flowAttempt);
    setShown(undefined);
    if (!authenticated) {
      const id = localId && /^[a-f0-9-]{36}$/i.test(localId) ? localId : crypto.randomUUID();
      try {
        localStorage.setItem(
          `submission:v1:${id}`,
          JSON.stringify({ version: 1, attempt: flowAttempt, values: { ...values, toolId: undefined } }),
        );
      } catch {
        trackFlow('storage_failed', entry);
        focusResult();
        setError(
          zh
            ? '浏览器无法保存草稿，请先登录后填写。'
            : 'This browser cannot save a draft. Sign in before entering materials.',
        );
        return;
      }
      const target = `/${locale}/submit?localDraft=${id}`;
      trackFlow('sign_in', entry, flowAttempt);
      window.history.replaceState(window.history.state, '', target);
      window.location.assign(`/${locale}/login?${new URLSearchParams({ redirect: target })}`);
      return;
    }
    const submittedRevision = editRevision.current;
    const submittedValues = values;
    saveLock.current = true;
    setBusy(true);
    try {
      const requestReview = action === 'review';
      const result = await submitTool({
        ...submittedValues,
        requestReview,
        flowAttempt,
        loginAttempt: loginAttempt.current,
      });
      if (!result.success) {
        if (!legacyReviewEligible) trackFlow('save_failed', entry, flowAttempt);
        setError(result.error || 'Unable to save');
        return;
      }
      if (!legacyReviewEligible) trackFlow('save_succeeded', entry, flowAttempt);
      loginAttempt.current = undefined;
      setValues((current) => ({ ...current, toolId: result.toolId }));
      const stillCurrent = editRevision.current === submittedRevision;
      if (stillCurrent) {
        setPrecheck(result.precheck);
        setDirty(false);
      } else setDirty(true);
      setMessage(
        !stillCurrent
          ? zh
            ? '较早版本已保存；当前后续编辑尚未保存，旧结果和意向不适用于当前内容。'
            : 'The earlier revision was saved. Your later edits are still unsaved; old results and interest do not approve the current content.'
          : result.status === 'pending'
            ? zh
              ? '旧记录补件已进入原审核队列。'
              : 'The original legacy submission resumed its review queue.'
            : zh
              ? '草稿已保存。可在「我的提交」继续补件。'
              : 'Draft saved. Resume it in My submissions.',
      );
      if (
        shouldCheck &&
        !result.restored &&
        stillCurrent &&
        result.precheck &&
        !result.precheck.feedback &&
        !['archived', 'withdrawn'].includes(result.precheck.state)
      )
        await checkSaved(result.toolId!, result.precheck, submittedRevision);
      try {
        if (localId) localStorage.removeItem(`submission:v1:${localId}`);
      } catch {
        /* Saved remotely. */
      }
      window.history.replaceState(null, '', `/${locale}/submit?draft=${result.toolId}`);
    } catch {
      if (!legacyReviewEligible) trackFlow('interrupted', entry);
      setError(
        zh
          ? '连接中断，材料保留在当前表单，请重试保存原稿。'
          : 'Connection interrupted. Materials remain in this form; retry the original draft save.',
      );
    } finally {
      saveLock.current = false;
      setBusy(false);
      focusResult();
    }
  }
  const labels: Record<string, string> = zh
    ? {
        url: tw ? '官網 URL' : '官网 URL',
        website: tw ? '產品名稱' : '产品名称',

        description: tw ? '英文摘要（至少 80 字元）' : '英文摘要（至少 80 字符）',
        detail: tw ? '英文詳細說明（至少 160 字元）' : '英文详细说明（至少 160 字符）',
        tags: tw ? '標籤（逗號分隔）' : '标签（逗号分隔）',
        imageUrl: 'Logo URL',
        thumbnailUrl: tw ? '產品截圖 URL' : '产品截图 URL',
      }
    : {
        url: 'Official website URL',
        website: 'Product name',
        description: 'Summary (80+ characters)',
        detail: 'Details (160+ characters)',
        tags: 'Tags (comma separated)',
        imageUrl: 'Logo URL',
        thumbnailUrl: 'Product screenshot URL',
      };
  return (
    <form
      onSubmit={save}
      onInvalidCapture={(e) => {
        if (legacyReviewEligible || invalid.current) return;
        invalid.current = true;
        queueMicrotask(() => {
          invalid.current = false;
        });
        trackFlow((e.target as HTMLElement).id === 'submission-url' ? 'blocked_url' : 'blocked_name', entry);
      }}
      onChange={() => {
        if (!legacyReviewEligible && !interacted.current) {
          interacted.current = true;
          trackFlow('started', entry);
        }
        setShown(undefined);
        setMessage('');
        editRevision.current++;
        setDirty(true);
      }}
      className={`min-w-0 space-y-3 [overflow-wrap:anywhere] [&_fieldset]:min-w-0 [&_select]:max-w-full ${className || ''}`}
    >
      {legacyReviewEligible ? (
        <p>{zh ? '原单补件免费，保留原有权益。' : 'Your original terms apply. Corrections are free.'}</p>
      ) : (
        <div className='space-y-1 rounded-lg border border-cyan-200 bg-cyan-50 p-3 text-sm text-slate-900'>
          <p className='font-semibold'>
            {t(
              'Standard listing · US$9 once per product. Free precheck. Checkout is closed. No charge today.',
              '标准收录每款一次性 US$9。免费预检，暂未开放付款，不扣款。',
              '標準收錄每款一次性 US$9。免費預檢，暫未開放付款，不扣款。',
            )}
          </p>
          <Link className='underline' href='/ai/meshy'>
            {t('Independent editorial example', '独立选品样页', '獨立選品範例')}
          </Link>
          {' · '}
          {t('No traffic, ranking or indexing guarantee.', '不保证流量、排名或索引。', '不保證流量、排名或索引。')}
        </div>
      )}
      {(['url', 'website'] as const).map((key) => (
        <label key={key} htmlFor={'submission-' + key} className='block space-y-1'>
          <span>{labels[key]}</span>
          <input
            id={'submission-' + key}
            required
            className='w-full rounded border p-2'
            value={values[key]}
            onChange={(event) => setValues({ ...values, [key]: event.target.value })}
          />
        </label>
      ))}
      {!legacyReviewEligible && (
        <p className='text-sm'>
          {authenticated
            ? t(
                'With just these two fields, we save and list missing materials. A complete English draft lets us read public URLs. Limit per 7 days: 2 products, 3 remote checks each. Saving and platform errors use no checks.',
                '只填两项会保存并列出缺项。英文材料齐备后检查公开网址。每 7 天最多 2 款，每款 3 次远程检查。保存和平台失败不扣次。',
                '只填兩項會儲存並列出缺項。英文資料齊備後檢查公開網址。每 7 天最多 2 款，每款 3 次遠端檢查。儲存和平台失敗不扣次。',
              )
            : t(
                'Your draft stays in this browser until you sign in and choose to save.',
                '先保存在本浏览器。登录后由你确认保存和检查。',
                '先儲存在本瀏覽器。登入後由你確認儲存和檢查。',
              )}
        </p>
      )}
      <div className='flex flex-wrap gap-2'>
        <button
          type='submit'
          ref={primaryRef}
          name='intent'
          value={legacyReviewEligible || restoring ? 'save' : 'check'}
          disabled={busy}
          className='scroll-mt-24 rounded bg-cyan-800 p-3 font-semibold text-white'
        >
          {busy
            ? zh
              ? '保存中…'
              : 'Saving…'
            : restoring
              ? t('Restore draft without checking', '恢复原稿，暂不检查', '恢復原稿，暫不檢查')
              : authenticated
                ? zh
                  ? legacyReviewEligible
                    ? '保存原稿'
                    : tw
                      ? '儲存並檢查英文資料'
                      : '保存并检查英文资料'
                  : legacyReviewEligible
                    ? 'Save draft'
                    : 'Save & check my listing'
                : zh
                  ? tw
                    ? '保留草稿並登入'
                    : '保留草稿并登录'
                  : 'Keep draft and sign in'}
        </button>
        {authenticated && !legacyReviewEligible && !restoring && (
          <button type='submit' name='intent' value='save' disabled={busy} className='rounded border p-3'>
            {zh ? (tw ? '僅儲存草稿' : '仅保存草稿') : 'Save draft'}
          </button>
        )}
        {legacyReviewEligible ? (
          <button
            type='submit'
            disabled={busy || gaps.length > 0}
            name='intent'
            value='review'
            className='rounded border p-3'
          >
            {zh ? '材料齐备，恢复原审核' : 'Materials complete: resume legacy review'}
          </button>
        ) : null}{' '}
      </div>
      <div ref={resultRef} tabIndex={-1} className='scroll-mt-24 space-y-3' aria-live='polite'>
        {error ? (
          <p role='alert' className='text-red-700'>
            {error}
          </p>
        ) : null}
        {error && !authenticated && (
          <Link className='underline' href={'/login?' + new URLSearchParams({ redirect: '/' + locale + '/submit' })}>
            {t('Sign in first', '先登录', '先登入')}
          </Link>
        )}
        {message ? <p role='status'>{message}</p> : null}
        {!dirty && precheck?.state === 'draft' && firstMissing && (
          <p>
            {t(
              'Materials still needed. No review decision yet. If a fact is unknown, say what you could not verify.',
              '材料待补，尚未审核。无法核实的事实请标明未知。',
              '資料待補，尚未審核。無法核實的事實請標明未知。',
            )}{' '}
            {Array.from(new Set(missing.map((item) => item.field))).map((field) => (
              <button
                key={field}
                className='mr-3 underline'
                type='button'
                onClick={() => focusField('submission-' + field)}
              >
                {field === firstMissing && t('Continue with ', '继续填写', '繼續填寫')}
                {issueLabel(field, locale)}
              </button>
            ))}
          </p>
        )}
        {shown && !dirty && (
          <div ref={outcomeRef} className='font-semibold'>
            {tw ? '檢查結果' : cn ? '检查结果' : 'Check result'} · {issueLabelForState(precheck?.state, locale)}
          </div>
        )}
        {!legacyReviewEligible && values.toolId && precheck ? (
          <SubmissionPrecheckPanel
            id={values.toolId}
            precheck={precheck}
            dirty={dirty}
            locale={locale}
            entry={entry}
            parentBusy={busy}
            onRun={async () => {
              if (saveLock.current) return;
              saveLock.current = true;
              setBusy(true);
              setShown(undefined);
              try {
                await checkSaved(values.toolId!, precheck, editRevision.current);
              } finally {
                saveLock.current = false;
                setBusy(false);
              }
            }}
            onChange={(next) =>
              setPrecheck((current: any) =>
                current?.snapshotHash && next.snapshotHash !== current.snapshotHash ? current : next,
              )
            }
          />
        ) : null}
      </div>
      <nav className='flex flex-wrap gap-x-4 gap-y-2 text-sm underline'>
        <Link href='/profile/submissions'>{t('Resume a draft', '继续原稿', '繼續原稿')}</Link>
        <Link href='/developer/listing#claim-form'>
          {t('Claim or correct a listing for free', '免费认领或纠错', '免費認領或更正')}
        </Link>
      </nav>
      <details
        className='space-y-4 rounded-lg border p-4'
        open={Boolean(initialDraft || localId || legacyReviewEligible)}
      >
        <summary className='cursor-pointer font-semibold'>
          {tw
            ? '補充英文說明、圖片與官方來源'
            : cn
              ? '补充英文说明、图片与官方来源'
              : 'Add English details, images and official sources'}
        </summary>
        {Object.entries(labels)
          .filter(([key]) => key !== 'url' && key !== 'website')
          .map(([key, label]) => (
            <label key={key} htmlFor={'submission-' + key} className='block space-y-1'>
              <span>{label}</span>
              {key === 'imageUrl' && (
                <small className='block'>
                  {tw
                    ? '使用已授權的 PNG、JPEG 或 WebP，請勿使用網站圖示或佔位圖。'
                    : cn
                      ? '使用有授权的 PNG、JPEG 或 WebP，请勿使用网站图标或占位图。'
                      : 'Use an authorized PNG, JPEG or WebP logo. No favicon or placeholder.'}
                </small>
              )}
              {['description', 'detail'].includes(key) ? (
                <textarea
                  id={`submission-${key}`}
                  className='w-full rounded border p-2'
                  rows={key === 'detail' ? 7 : 4}
                  maxLength={key === 'detail' ? 20000 : 2000}
                  value={String(values[key as keyof SubmitToolInput] || '')}
                  onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                />
              ) : (
                <input
                  id={`submission-${key}`}
                  className='w-full rounded border p-2'
                  value={String(values[key as keyof SubmitToolInput] || '')}
                  onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                />
              )}
            </label>
          ))}
        <label htmlFor='submission-categoryId' className='block'>
          {zh ? '分类' : 'Category'}
          <select
            id='submission-categoryId'
            className='block rounded border p-2'
            value={values.categoryId}
            onChange={(event) => setValues({ ...values, categoryId: event.target.value })}
          >
            <option value=''>{zh ? '选择分类' : 'Choose category'}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {typeof category.name === 'string' ? category.name : category.slug || category.id}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor='submission-pricing' className='block'>
          {zh ? '工具定价类型' : 'Product pricing'}
          <select
            id='submission-pricing'
            className='block rounded border p-2'
            value={values.pricing}
            onChange={(event) => setValues({ ...values, pricing: event.target.value })}
          >
            <option value=''>{zh ? '请选择，不确定请先留空' : 'Choose; leave blank if unknown'}</option>
            <option value='free'>{tw ? '工具免費' : cn ? '工具免费' : 'Free product'}</option>
            <option value='freemium'>{tw ? '免費及付費方案' : cn ? '免费及付费套餐' : 'Freemium'}</option>
            <option value='paid'>{tw ? '付費工具' : cn ? '付费工具' : 'Paid product'}</option>
          </select>
        </label>
        {!legacyReviewEligible ? (
          <fieldset className='space-y-4 rounded border p-4'>
            <legend>{zh ? '原始证据与选择边界' : 'Source materials and decision boundaries'}</legend>
            {Object.keys(evidenceLabels).map((key) => (
              <label key={key} htmlFor={'submission-' + key} className='block'>
                <span>{issueLabel(key, locale)}</span>
                <textarea
                  id={`submission-${key}`}
                  rows={key === 'officialSources' ? 3 : 2}
                  maxLength={4000}
                  className='block w-full rounded border p-2'
                  value={String(values[key as keyof SubmitToolInput] || '')}
                  onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                />
              </label>
            ))}
          </fieldset>
        ) : null}
      </details>
      {!legacyReviewEligible
        ? (['cn', 'tw'] as const).map((language) => (
            <details key={language} className='rounded border p-4'>
              <summary>
                {language === 'cn'
                  ? '简体中文稿（可提供；缺少时平台暂缓，不冒充已翻译）'
                  : '繁體中文稿（可提供；缺少時平台暫緩，不冒充已翻譯）'}
              </summary>
              {Object.entries({
                summary: '摘要',
                detail: '详细说明 / 詳細說明',
                task: '任务 / 任務',
                bestFor: '适合 / 適合',
                notFor: '不适合 / 不適合',
                limitations: '限制',
                pricingNotes: '费用与计费边界 / 費用與計費邊界',
                untested: '未实测 / 未實測',
              }).map(([key, label]) => (
                <label key={key} htmlFor={language + '-' + key} className='block py-2'>
                  {label}
                  <textarea
                    id={language + '-' + key}
                    className='block w-full rounded border p-2'
                    rows={key === 'detail' ? 5 : 2}
                    value={String((values.translations?.[language] as any)?.[key] || '')}
                    onChange={(event) =>
                      setValues({
                        ...values,
                        translations: {
                          ...values.translations,
                          [language]: { ...values.translations?.[language], [key]: event.target.value },
                        },
                      })
                    }
                  />
                </label>
              ))}
            </details>
          ))
        : null}
      <details className='space-y-3 rounded border p-4'>
        <summary>{zh ? '查看三語未發布預覽' : 'View unpublished three-language preview'}</summary>
        <h2>{zh ? '三语原稿预览（尚未发布）' : 'Three-language draft preview (not published)'}</h2>
        {(['en', 'cn', 'tw'] as const).map((language) => {
          const text =
            language === 'en'
              ? {
                  summary: values.description,
                  detail: values.detail,
                  task: values.task,
                  bestFor: values.bestFor,
                  notFor: values.notFor,
                  limitations: values.limitations,
                  pricingNotes: values.pricingNotes,
                  untested: values.untested,
                }
              : values.translations?.[language];
          return (
            <article
              key={language}
              lang={language === 'en' ? 'en' : language === 'cn' ? 'zh-Hans' : 'zh-Hant'}
              className='space-y-2 border-t pt-3'
            >
              <h3>
                {language.toUpperCase()} · {values.website}
              </h3>
              {(
                ['summary', 'detail', 'task', 'bestFor', 'notFor', 'limitations', 'pricingNotes', 'untested'] as const
              ).map((key) => (
                <p key={key}>
                  <strong>{key}: </strong>
                  {text?.[key] ||
                    (zh
                      ? '此语言字段尚未提供，未使用英文回退。'
                      : 'This language field is missing; no English fallback is used.')}
                </p>
              ))}
            </article>
          );
        })}
      </details>
      <details>
        <summary>{tw ? '查看英文待補材料' : cn ? '查看英文待补材料' : 'View English material gaps'}</summary>
        <ul>
          {Array.from(new Set(gaps)).map((gap) => (
            <li key={gap}>{gap}</li>
          ))}
        </ul>
      </details>
      {!legacyReviewEligible && (
        <details>
          <summary className='cursor-pointer'>
            {t('Listing terms and material examples', '收录条款与材料示例', '收錄條款與資料範例')}
          </summary>
          <SubmissionPolicyNotice locale={locale} />
        </details>
      )}
    </form>
  );
}
