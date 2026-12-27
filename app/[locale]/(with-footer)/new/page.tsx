import type { Metadata } from 'next';
import { ArrowRight, Clock3, FolderOpen, Sparkles } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { buildLocalizedPageMetadata } from '@/lib/seo/metadata';
import { getAllCategories, getLocalizedField as getLocalizedCategoryField } from '@/lib/services/categories';
import { toolToListRow } from '@/lib/services/toolPresenter';
import { getLatestTools, type Tool } from '@/lib/services/tools';
import { createClient } from '@/lib/supabase/server';
import WebNavCardList from '@/components/webNav/WebNavCardList';
import { Link } from '@/app/navigation';

export const revalidate = 3600;

function wasPublishedRecently(tool: Tool, now: number) {
  const review = tool.features?.submission?.review;
  if (review?.publishMode !== 'monitor_noindex' || typeof review.approvedAt !== 'string') return false;
  const age = now - Date.parse(review.approvedAt);
  return age >= 0 && age < 7 * 24 * 60 * 60 * 1000;
}

// Keep account state out of the shared directory cache. One lookup for both lists.
async function getFavoriteIds(tools: Tool[]) {
  if (!tools.length) return new Set<string>();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new Set<string>();
  const { data, error } = await supabase
    .from('favorites')
    .select('tool_id')
    .eq('user_id', user.id)
    .in(
      'tool_id',
      tools.map((tool) => tool.id),
    );
  if (error) return undefined;
  return new Set<string>(data.map((row: { tool_id: string }) => row.tool_id));
}

export async function generateMetadata({ params: { locale } }: { params: { locale: string } }): Promise<Metadata> {
  const isChinese = locale === 'cn' || locale === 'tw';

  return buildLocalizedPageMetadata({
    locale,
    path: '/new',
    title: locale === 'tw' ? '最新收錄的 AI 工具' : isChinese ? '最新收录的 AI 工具' : 'Recently Added AI Tools',
    description: isChinese
      ? locale === 'tw'
        ? '查看最近 7 天新增的 AI 工具，了解功能、定價與限制。'
        : '查看最近 7 天新增的 AI 工具，了解功能、定价与限制。'
      : 'Browse AI tools published in the last seven days and compare their features, pricing and limits.',
    indexable: false,
  });
}

export default async function NewToolsPage({ params: { locale } }: { params: { locale: string } }) {
  const isChinese = locale === 'cn' || locale === 'tw';
  const t = await getTranslations('Navigation');
  const [latestToolsResult, categoriesResult] = await Promise.allSettled([getLatestTools(24), getAllCategories(false)]);
  const latestTools = latestToolsResult.status === 'fulfilled' ? latestToolsResult.value : [];
  const categories = categoriesResult.status === 'fulfilled' ? categoriesResult.value : [];
  const categoryMap = new Map(categories.map((category) => [category.id, category]));
  const favoriteIds = await getFavoriteIds(latestTools).catch(() => undefined);
  const now = Date.now();
  const current = latestTools.filter((tool) => wasPublishedRecently(tool, now));
  const thisWeekRows = current.map((tool) => toolToListRow(tool, locale));
  const recentRows = latestTools
    .filter((tool) => !current.includes(tool))
    .slice(0, 12)
    .map((tool) => toolToListRow(tool, locale));
  const groupedThisWeek = current
    .reduce<
      Array<{
        categoryId: string;
        categoryName: string;
        categorySlug: string;
        rows: ReturnType<typeof toolToListRow>[];
      }>
    >((groups, tool) => {
      if (!tool.categoryId) {
        return groups;
      }

      const category = categoryMap.get(tool.categoryId);
      if (!category) {
        return groups;
      }

      const existing = groups.find((group) => group.categoryId === tool.categoryId);
      const row = toolToListRow(tool, locale);

      if (existing) {
        existing.rows.push(row);
        return groups;
      }

      groups.push({
        categoryId: tool.categoryId,
        categoryName: getLocalizedCategoryField(category.name, locale),
        categorySlug: category.slug,
        rows: [row],
      });
      return groups;
    }, [])
    .sort((a, b) => b.rows.length - a.rows.length || a.categoryName.localeCompare(b.categoryName))
    .slice(0, 4);

  const tw = locale === 'tw';
  const heroTitle = tw ? '最新收錄' : isChinese ? '最新收录' : 'Recently added';
  const heroDescription = isChinese
    ? tw
      ? '選擇工具名稱或圖片查看功能、價格與限制，也可直接前往官網。'
      : '点击名称或图片查看功能、价格与限制，也可以直接前往官网。'
    : 'Select a name or image to check features, prices and limits, or go straight to the official site.';

  return (
    <div className='bg-slate-50'>
      <section className='border-b border-slate-200 bg-white'>
        <div className='mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-10 lg:px-6 lg:py-14'>
          <div className='flex flex-wrap gap-2'>
            <span className='inline-flex items-center gap-2 rounded-full bg-cyan-50 px-3 py-1 text-sm font-semibold text-cyan-700'>
              <Sparkles className='size-4' />
              {heroTitle}
            </span>
            <span className='inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700'>
              <Clock3 className='size-4' />
              {isChinese ? '最近 7 天' : 'Last 7 days'}
            </span>
          </div>

          <div className='grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]'>
            <div>
              <h1 className='text-4xl font-bold tracking-tight text-slate-950 lg:text-5xl'>{heroTitle}</h1>
              <p className='mt-4 max-w-3xl text-base leading-7 text-slate-600 lg:text-lg'>{heroDescription}</p>
              <div className='mt-6 flex flex-wrap gap-3'>
                <Link
                  href='/explore?sort=latest'
                  className='inline-flex items-center gap-2 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800'
                >
                  {tw ? '繼續瀏覽' : isChinese ? '继续浏览' : 'Browse by latest'}
                  <ArrowRight className='size-4' />
                </Link>
              </div>
            </div>

            <aside className='grid gap-3'>
              <div className='rounded-lg bg-slate-950 p-5 text-white shadow-sm'>
                <p className='text-sm text-slate-300'>{isChinese ? '最近 7 天新增' : 'Added in the last 7 days'}</p>
                <p className='mt-2 text-3xl font-bold'>{thisWeekRows.length}</p>
              </div>
              <div className='rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-200'>
                <p className='text-sm text-slate-500'>
                  {tw ? '本頁工具' : isChinese ? '本页工具' : 'Tools on this page'}
                </p>
                <p className='mt-2 text-3xl font-bold text-slate-950'>{thisWeekRows.length + recentRows.length}</p>
                <p className='mt-2 text-sm leading-6 text-slate-600'>
                  {isChinese
                    ? tw
                      ? '登入後可收藏工具，稍後再比較。'
                      : '登录后可收藏工具，稍后再比较。'
                    : 'Sign in to save tools for comparison later.'}
                </p>
              </div>
              <div className='rounded-lg bg-white p-5 shadow-sm ring-1 ring-slate-200'>
                <p className='text-sm text-slate-500'>{tw ? '繼續探索' : isChinese ? '继续探索' : 'Keep exploring'}</p>
                <Link
                  href='/guides'
                  className='mt-3 inline-flex items-center gap-2 text-sm font-semibold text-cyan-700 hover:text-cyan-800'
                >
                  <FolderOpen className='size-4' />
                  {t('guides')}
                </Link>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <div className='mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-10 lg:px-6 lg:py-12'>
        <section>
          <div className='mb-5 flex flex-col gap-2 lg:mb-6'>
            <h2 className='text-2xl font-bold text-slate-950 lg:text-3xl'>
              {isChinese ? '最近 7 天新增' : 'Added in the last 7 days'}
            </h2>
            <p className='max-w-3xl text-sm leading-6 text-slate-600'>
              {isChinese
                ? tw
                  ? '查看最近 7 天正式加入目錄的工具。'
                  : '查看最近 7 天正式加入目录的工具。'
                : 'These tools were published in the directory in the last seven days.'}
            </p>
          </div>
          {thisWeekRows.length > 0 ? (
            <WebNavCardList locale={locale} dataList={thisWeekRows} contextLabel='new' favoriteIds={favoriteIds} />
          ) : (
            <div className='rounded-lg border border-slate-200 bg-white p-6 text-sm leading-6 text-slate-600'>
              {isChinese
                ? tw
                  ? '目前沒有可顯示的近期收錄紀錄。'
                  : '目前没有可显示的近期收录记录。'
                : 'No recent publication records are available.'}
            </div>
          )}
        </section>

        {groupedThisWeek.length > 0 && (
          <section>
            <div className='mb-5 flex flex-col gap-2 lg:mb-6'>
              <h2 className='text-2xl font-bold text-slate-950 lg:text-3xl'>
                {tw ? '依分類瀏覽' : isChinese ? '按分类浏览' : 'Browse by category'}
              </h2>
              <p className='max-w-3xl text-sm leading-6 text-slate-600'>
                {isChinese
                  ? tw
                    ? '依用途探索最近 7 天新增的工具。'
                    : '按用途探索最近 7 天新增的工具。'
                  : 'Explore the latest additions by use case.'}
              </p>
            </div>

            <div className='grid gap-6'>
              {groupedThisWeek.map((group) => (
                <div
                  key={group.categoryId}
                  className='rounded-[18px] border border-slate-200 bg-white p-5 shadow-sm lg:p-6'
                >
                  <div className='mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between'>
                    <div>
                      <p className='text-sm font-semibold uppercase tracking-wide text-cyan-700'>
                        {tw ? '分類入口' : isChinese ? '分类入口' : 'Category'}
                      </p>
                      <h3 className='mt-1 text-xl font-bold text-slate-950'>{group.categoryName}</h3>
                      <p className='mt-1 text-sm leading-6 text-slate-600'>
                        {isChinese
                          ? `最近 7 天新增 ${group.rows.length} ${tw ? '個' : '个'}工具`
                          : `${group.rows.length} new ${group.rows.length === 1 ? 'tool' : 'tools'} in the last 7 days.`}
                      </p>
                    </div>
                    <Link
                      href={`/categories/${group.categorySlug}?sort=latest`}
                      className='inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-slate-950'
                    >
                      {tw ? '進入分類' : isChinese ? '进入分类' : 'Open category'}
                      <ArrowRight className='size-4' />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {recentRows.length > 0 && (
          <section>
            <div className='mb-5 flex flex-col gap-2 lg:mb-6'>
              <h2 className='text-2xl font-bold text-slate-950 lg:text-3xl'>{isChinese ? '更多工具' : 'More tools'}</h2>
              <p className='max-w-3xl text-sm leading-6 text-slate-600'>
                {isChinese
                  ? tw
                    ? '依功能、價格和使用限制繼續比較。'
                    : '按功能、价格和使用限制继续比较。'
                  : 'Compare more tools by capabilities, pricing and usage limits.'}
              </p>
            </div>
            <WebNavCardList locale={locale} dataList={recentRows} contextLabel='earlier' favoriteIds={favoriteIds} />
          </section>
        )}
      </div>
    </div>
  );
}
