import { WebNavigationListRow } from '@/lib/data';

import WebNavCard from './WebNavCard';

export default function WebNavCardList({
  dataList,
  contextLabel,
  favoriteIds,
  locale = 'en',
}: {
  dataList: WebNavigationListRow[];
  contextLabel?: 'latest' | 'popular' | 'new' | 'earlier';
  favoriteIds?: ReadonlySet<string>;
  locale?: string;
}) {
  const isNewPage = contextLabel === 'new' || contextLabel === 'earlier';
  return (
    <div className={`grid ${isNewPage ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2'} gap-5 lg:grid-cols-3 lg:gap-7`}>
      {dataList.map((item) => (
        <WebNavCard
          key={item.id}
          // eslint-disable-next-line react/jsx-props-no-spreading
          {...item}
          {...(isNewPage ? { toolId: item.id, isFavorited: favoriteIds?.has(item.id) } : {})}
          contextLabel={contextLabel}
          locale={locale}
        />
      ))}
    </div>
  );
}
