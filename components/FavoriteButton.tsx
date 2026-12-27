'use client';

import { useState, useTransition } from 'react';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';

import { toggleFavorite } from '@/app/actions/favorites';

interface FavoriteButtonProps {
  toolId: string;
  locale?: string;
  initialState?: boolean;
  showLabel?: boolean;
  className?: string;
}

export default function FavoriteButton({
  toolId,
  initialState = false,
  locale = 'en',
  showLabel = false,
  className = '',
}: FavoriteButtonProps) {
  const [isFavorited, setIsFavorited] = useState(initialState);
  const [isPending, startTransition] = useTransition();
  const chinese = locale === 'cn' || locale === 'tw';
  const label = chinese
    ? isFavorited
      ? '取消收藏'
      : '加入收藏'
    : isFavorited
      ? 'Remove from favorites'
      : 'Add to favorites';

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    startTransition(async () => {
      const result = await toggleFavorite(toolId);

      if (result.success) {
        setIsFavorited(result.isFavorited);
        toast.success(chinese ? (result.isFavorited ? '已收藏' : '已取消收藏') : result.message || label);
      } else {
        if (result.error === 'You must be logged in to favorite tools') {
          toast.error(
            locale === 'tw' ? '請先登入再收藏工具' : chinese ? '请先登录再收藏工具' : 'Please log in to favorite tools',
          );
        } else {
          toast.error(result.error || 'Failed to update favorite');
        }
      }
    });
  };

  return (
    <button
      onClick={handleToggle}
      disabled={isPending}
      className={`group flex items-center gap-2 transition-all ${
        isPending ? 'cursor-not-allowed opacity-50' : 'hover:opacity-70'
      } ${className}`}
      title={label}
      aria-label={label}
      aria-pressed={isFavorited}
    >
      <Heart
        className={`size-6 transition-all ${
          isFavorited ? 'fill-red-500 stroke-red-500' : 'fill-none stroke-slate-700 group-hover:stroke-red-500'
        }`}
      />
      {showLabel && (
        <span className='text-sm font-medium text-slate-700'>{isFavorited ? 'Favorited' : 'Favorite'}</span>
      )}
    </button>
  );
}
