'use server';

import { getPool } from '@/db/neon/client';

import { requireAuth } from '@/lib/auth/middleware';
import { draftMissingFields, ownerDraftRow } from '@/lib/services/submissionPrecheck';

export interface SubmittedTool {
  id: string;
  name: string;
  title: Record<string, string> | string;
  url: string;
  status: 'draft' | 'pending' | 'published' | 'rejected';
  pricing: string | null;
  features: Record<string, unknown> | null;
  missingFields?: string[];
  created_at: Date;
  updated_at: Date;
}

export async function getMySubmittedTools(): Promise<{
  success: boolean;
  tools: SubmittedTool[];
  error?: string;
}> {
  try {
    const user = await requireAuth();
    const pool = getPool();
    const result = await pool.query(
      `
        SELECT id, name, title, url, status, pricing, features, created_at, updated_at,
          CASE WHEN status = 'draft' THEN jsonb_build_object(
            'content', content, 'detail', detail, 'category_id', category_id, 'tags', tags,
            'image_url', image_url, 'thumbnail_url', thumbnail_url
          ) END AS draft_fields
        FROM tools
        WHERE submitted_by = $1
        ORDER BY created_at DESC
      `,
      [user.id],
    );

    return {
      success: true,
      tools: result.rows.map(({ draft_fields, ...row }) => ({
        ...ownerDraftRow(row),
        missingFields: draftMissingFields({ ...row, ...draft_fields }),
      })),
    };
  } catch (error) {
    console.error('Error fetching submitted tools:', error);

    return {
      success: false,
      tools: [],
      error: error instanceof Error ? error.message : 'Failed to fetch submitted tools',
    };
  }
}
