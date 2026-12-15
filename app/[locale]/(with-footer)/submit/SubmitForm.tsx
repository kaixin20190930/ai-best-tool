'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { submissionMaterialGaps } from '@/lib/services/submissionMaterials';
import { precheckMaterialIssues } from '@/lib/services/submissionPrecheckRules';
import SubmissionPolicyNotice from '@/components/submission/SubmissionPolicyNotice';
import SubmissionPrecheckPanel from '@/components/submission/SubmissionPrecheckPanel';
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
  useEffect(() => {
    if (initialDraft || !localId || !/^[a-f0-9-]{36}$/i.test(localId)) return;
    try {
      const saved = JSON.parse(localStorage.getItem(`submission:v1:${localId}`) || 'null');
      if (saved?.version === 1) setValues({ ...blank, ...saved.values, toolId: undefined });
    } catch {
      /* Corrupt local draft never submits automatically. */
    }
  }, [initialDraft, localId]);
  const gaps = legacyReviewEligible
    ? submissionMaterialGaps(values)
    : precheckMaterialIssues(values).map((item) => `${item.code} · ${item.field}: ${item.message}`);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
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
    setBusy(true);
    try {
      const requestReview = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'review';
      const result = await submitTool({ ...submittedValues, requestReview });
      if (!result.success) {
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
              ? '草稿已保存，可在「我的提交」继续补件；新投稿暂不进入免费公开队列。'
              : 'Draft saved. Resume it in My submissions; new submissions do not enter a free publication queue.',
      );
      if (localId) localStorage.removeItem(`submission:v1:${localId}`);
      window.history.replaceState(null, '', `/${locale}/submit?draft=${result.toolId}`);
    } catch {
      setError(
        zh
          ? '连接中断，材料保留在当前表单，请重试保存原稿。'
          : 'Connection interrupted. Materials remain in this form; retry the original draft save.',
      );
    } finally {
      setBusy(false);
    }
  }
  const labels: Record<string, string> = zh
    ? {
        website: tw ? '產品名稱' : '产品名称',
        url: '官网 URL',
        description: tw ? '英文摘要（至少 80 字元）' : '英文摘要（至少 80 字符）',
        detail: tw ? '英文詳細說明（至少 160 字元）' : '英文详细说明（至少 160 字符）',
        tags: tw ? '標籤（逗號分隔）' : '标签（逗号分隔）',
        imageUrl: 'Logo URL',
        thumbnailUrl: tw ? '產品截圖 URL' : '产品截图 URL',
      }
    : {
        website: 'Product name',
        url: 'Official website URL',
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
        editRevision.current++;
        setDirty(true);
      }}
      className={`space-y-5 ${className || ''}`}
    >
      <p>
        {zh
          ? '免费保存材料、检查和补件。新的付费收录、优先审核及前排展示暂未开放；不保证发布、排名或收录。'
          : 'Save, check and repair materials for free. New paid listing, priority review and featured sales are paused. Publication, ranking and indexing are not promised.'}
      </p>
      <SubmissionPolicyNotice locale={locale} />
      {Object.entries(labels).map(([key, label]) => (
        <label key={key} className='block space-y-1'>
          <span>{label}</span>
          {['description', 'detail'].includes(key) ? (
            <textarea
              className='w-full rounded border p-2'
              rows={key === 'detail' ? 7 : 4}
              maxLength={key === 'detail' ? 20000 : 2000}
              value={String(values[key as keyof SubmitToolInput] || '')}
              onChange={(event) => setValues({ ...values, [key]: event.target.value })}
            />
          ) : (
            <input
              className='w-full rounded border p-2'
              value={String(values[key as keyof SubmitToolInput] || '')}
              onChange={(event) => setValues({ ...values, [key]: event.target.value })}
              required={['website', 'url'].includes(key)}
            />
          )}
        </label>
      ))}
      <label className='block'>
        {zh ? '分类' : 'Category'}
        <select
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
      <label className='block'>
        {zh ? '工具定价类型' : 'Product pricing'}
        <select
          className='ml-2 rounded border p-2'
          value={values.pricing}
          onChange={(event) => setValues({ ...values, pricing: event.target.value })}
        >
          <option value=''>{zh ? '请选择，不确定请先留空' : 'Choose; leave blank if unknown'}</option>
          <option value='free'>Free</option>
          <option value='freemium'>Freemium</option>
          <option value='paid'>Paid</option>
        </select>
      </label>
      {!legacyReviewEligible ? (
        <fieldset className='space-y-4 rounded border p-4'>
          <legend>{zh ? '原始证据与选择边界' : 'Source materials and decision boundaries'}</legend>
          {Object.entries({
            officialSources: 'Two to four complementary official URLs (one per line)',
            pricingSourceUrl: 'Official pricing source URL',
            pricingNotes: 'Current fees, billing/usage limits and unknowns',
            aiFunction: 'Specific AI function supported by the sources',
            task: 'Concrete task / workflow',
            bestFor: 'Suitable audience / workflow',
            notFor: 'Not suitable for / exclusions',
            limitations: 'Important product limitations',
            untested: 'Untested claims / unknowns',
            rightsStatement: 'Your right to use the logo and real screenshot',
            rightsSourceUrl: 'Public media rights / authorization source URL',
            factConflict: 'Known fact or price conflicts (optional)',
          }).map(([key, label]) => (
            <label key={key} className='block'>
              <span>{label}</span>
              <textarea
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
                <label key={key} className='block py-2'>
                  {label}
                  <textarea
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
      <section className='space-y-3 rounded border p-4'>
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
      </section>
      <div aria-live='polite'>
        {gaps.length ? (
          <>
            <p>{zh ? '待补材料（仍可保存草稿）：' : 'Missing materials (draft can still be saved):'}</p>
            <ul className='list-disc pl-5'>
              {gaps.map((gap) => (
                <li key={gap}>{gap}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>
            {zh
              ? '材料格式已齐备；这不代表已进入公开队列。'
              : 'Material format complete; this does not put a new draft in the publication queue.'}
          </p>
        )}
      </div>
      {error ? (
        <p role='alert' className='text-red-700'>
          {error}
        </p>
      ) : null}
      {message ? <p role='status'>{message}</p> : null}
      <button disabled={busy} className='rounded bg-cyan-800 p-3 text-white'>
        {busy
          ? zh
            ? '保存中…'
            : 'Saving…'
          : authenticated
            ? zh
              ? '保存原草稿'
              : 'Save draft'
            : zh
              ? '保留草稿并登录 / 注册'
              : 'Keep draft and sign in / register'}
      </button>
      {legacyReviewEligible ? (
        <button disabled={busy || gaps.length > 0} name='intent' value='review' className='ml-3 rounded border p-3'>
          {zh ? '材料齐备，恢复原审核' : 'Materials complete: resume legacy review'}
        </button>
      ) : null}{' '}
      {values.toolId && precheck ? (
        <SubmissionPrecheckPanel
          id={values.toolId}
          precheck={precheck}
          dirty={dirty}
          locale={locale}
          onChange={(next) =>
            setPrecheck((current: any) =>
              current?.snapshotHash && next.snapshotHash !== current.snapshotHash ? current : next,
            )
          }
        />
      ) : null}
      <Link href='/profile/submissions'>{zh ? '我的提交' : 'My submissions'}</Link>
    </form>
  );
}
