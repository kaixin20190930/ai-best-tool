'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { submissionMaterialGaps } from '@/lib/services/submissionMaterials';
import { precheckMaterialIssues } from '@/lib/services/submissionPrecheckRules';
import { evidenceLabels, issueLabel, issueLabelForState, trackFlow, whenVisible } from '@/components/submission/flow';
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
  const localId = search.get('localDraft');
  const entry = !authenticated ? 'guest' : initialDraft ? 'resume' : localId ? 'restored' : 'new';
  const [shown, setShown] = useState<{ attempt: string; ms: number }>();
  const outcomeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    return legacyReviewEligible ? undefined : whenVisible(primaryRef.current, () => trackFlow('visible', entry));
  }, [entry, legacyReviewEligible]);
  useEffect(() => {
    if (shown && !dirty && !busy)
      return whenVisible(outcomeRef.current, () => trackFlow('result_shown', entry, shown.attempt, shown.ms));
  }, [shown, entry, dirty, busy]);

  useEffect(() => {
    if (initialDraft || !localId || !/^[a-f0-9-]{36}$/i.test(localId)) return;
    try {
      const saved = JSON.parse(localStorage.getItem(`submission:v1:${localId}`) || 'null');
      if (saved?.version === 1) {
        setValues({ ...blank, ...saved.values, toolId: undefined });
        setMessage(
          locale === 'en'
            ? 'Draft restored. Confirm Save & check when ready; no check has started.'
            : '原稿已恢復，確認後再檢查；尚未發起檢查。',
        );
        requestAnimationFrame(() => primaryRef.current?.focus());
      }
    } catch {
      /* Corrupt local draft never submits automatically. */
    }
  }, [initialDraft, localId]);
  const gaps = legacyReviewEligible
    ? submissionMaterialGaps(values)
    : Array.from(new Set(precheckMaterialIssues(values).map((item) => issueLabel(item.field, locale))));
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
    const shouldCheck = !legacyReviewEligible && action !== 'save';
    setError('');
    setMessage('');
    if (!legacyReviewEligible) trackFlow(!authenticated ? 'sign_in' : shouldCheck ? 'primary' : 'save_only', entry);
    setShown(undefined);
    if (!authenticated) {
      const id = localId && /^[a-f0-9-]{36}$/i.test(localId) ? localId : crypto.randomUUID();
      try {
        localStorage.setItem(
          `submission:v1:${id}`,
          JSON.stringify({ version: 1, values: { ...values, toolId: undefined } }),
        );
      } catch {
        setError(
          zh
            ? '浏览器无法保存草稿，请先登录后填写。'
            : 'This browser cannot save a draft. Sign in before entering materials.',
        );
        return;
      }
      const target = `/${locale}/submit?localDraft=${id}`;
      window.location.assign(`/login?${new URLSearchParams({ redirect: target })}`);
      return;
    }
    const submittedRevision = editRevision.current;
    const submittedValues = values;
    saveLock.current = true;
    setBusy(true);
    try {
      const requestReview = action === 'review';
      const result = await submitTool({ ...submittedValues, requestReview });
      if (!result.success) {
        if (!legacyReviewEligible) trackFlow('save_failed', entry);
        setError(result.error || 'Unable to save');
        return;
      }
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
      if (shouldCheck && stillCurrent && result.precheck)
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
      onChange={() => {
        setShown(undefined);
        setMessage('');
        editRevision.current++;
        setDirty(true);
      }}
      className={`space-y-5 ${className || ''}`}
    >
      {legacyReviewEligible ? (
        <p>{zh ? '原单补件免费，保留原有权益。' : 'Your original terms apply. Corrections are free.'}</p>
      ) : (
        <SubmissionPolicyNotice locale={locale} />
      )}
      <p>
        {tw
          ? '填寫官網與產品名稱即可儲存。檢查時請提供英文說明、來源和圖片，簡繁翻譯可稍後核對。'
          : cn
            ? '填写官网与产品名称即可保存。检查时请提供英文说明、来源和图片，简繁翻译可稍后核对。'
            : 'Start with a website and name. For a check, add English details, evidence and images. Chinese translations can wait.'}
      </p>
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
            className='ml-2 rounded border p-2'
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
            className='ml-2 rounded border p-2'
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
        <p>
          {zh
            ? tw
              ? '檢查僅讀取所填公開網址。儲存不扣次，每 7 天最多 2 個產品，每個產品 3 次遠端檢查，平台失敗不扣次。'
              : '检查只读访问所填公开网址。保存不扣次，每 7 天最多 2 个产品，每个产品 3 次远程检查，平台失败不扣次。'
            : 'Checking reads your public URLs. Saving uses no allowance; two products per seven days, three remote checks per entity. Platform failures use no allowance.'}
        </p>
      )}
      <button
        type='submit'
        ref={primaryRef}
        name='intent'
        value={legacyReviewEligible ? 'save' : 'check'}
        disabled={busy}
        className='rounded bg-cyan-800 p-3 text-white'
      >
        {busy
          ? zh
            ? '保存中…'
            : 'Saving…'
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
              ? '保留草稿并登录 / 注册'
              : 'Keep draft and sign in / register'}
      </button>
      {authenticated && !legacyReviewEligible && (
        <button type='submit' name='intent' value='save' disabled={busy} className='ml-3 rounded border p-3'>
          {zh ? (tw ? '僅儲存草稿' : '仅保存草稿') : 'Save draft'}
        </button>
      )}
      {legacyReviewEligible ? (
        <button
          type='submit'
          disabled={busy || gaps.length > 0}
          name='intent'
          value='review'
          className='ml-3 rounded border p-3'
        >
          {zh ? '材料齐备，恢复原审核' : 'Materials complete: resume legacy review'}
        </button>
      ) : null}{' '}
      <div ref={resultRef} tabIndex={-1} className='scroll-mt-24 space-y-3' aria-live='polite'>
        {error ? (
          <p role='alert' className='text-red-700'>
            {error}
          </p>
        ) : null}
        {message ? <p role='status'>{message}</p> : null}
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
      <Link href='/profile/submissions'>{zh ? '我的提交' : 'My submissions'}</Link>
    </form>
  );
}
