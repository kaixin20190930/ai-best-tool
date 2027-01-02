import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { getAdminEmails } from '@/lib/auth/admin';
import { requireAdmin } from '@/lib/auth/middleware';
import { reviewSnapshot } from '@/lib/services/admin/submissionFeedback';
import { getAllCategories } from '@/lib/services/categories';
import { record } from '@/lib/services/submissionPolicy';
import { draftMissingFields, isNewUserSubmission } from '@/lib/services/submissionPrecheck';
import { currentFeedback } from '@/lib/services/submissionPrecheckRules';
import AdminToolEditForm from '@/components/admin/AdminToolEditForm';
import SubmissionReviewReturn from '@/components/admin/SubmissionReviewReturn';
import { issueLabel } from '@/components/submission/flow';
import { getAdminToolById } from '@/app/actions/admin/tools';
import { getToolStats } from '@/app/actions/analytics';
import { getCommentCount } from '@/app/actions/comments';

async function reviewPanel(tool: NonNullable<Awaited<ReturnType<typeof getAdminToolById>>>) {
  if (tool.status !== 'draft' || !tool.submitted_by || !isNewUserSubmission(tool)) return null;
  const user = await requireAdmin();
  if (
    !user.email_confirmed_at ||
    !getAdminEmails().includes(user.email?.toLowerCase() || '') ||
    user.id === tool.submitted_by
  )
    return null;
  const submission = record(tool.features?.submission);
  const p = record(submission.precheck);
  const feedback = currentFeedback(p);
  const missing = draftMissingFields(tool);
  const snapshot = !feedback && !submission.reviewFeedbackHistory?.at(-1)?.qaActor && reviewSnapshot(tool, user.id);
  return (
    <section className='mb-6 space-y-3 rounded border bg-white p-5'>
      <h2 className='font-semibold'>Independent review · no email, payment or publication</h2>
      {feedback ? (
        <p>
          Returned · {feedback.outcome} · Round {feedback.round} · {feedback.at} · {feedback.issues.length} issues
        </p>
      ) : missing.length ? (
        <p>Not reviewed. Missing English materials · {missing.map((field) => issueLabel(field, 'en')).join(' · ')}</p>
      ) : snapshot ? (
        <SubmissionReviewReturn key={p.snapshotHash + p.checkedAt} snapshot={snapshot} />
      ) : (
        <p>No result to return here. Verify the current precheck and original review channel.</p>
      )}
    </section>
  );
}

export async function generateMetadata({ params }: { params: { locale: string } }) {
  try {
    const t = await getTranslations({ locale: params.locale, namespace: 'admin' });

    return {
      title: t('tools.edit'),
    };
  } catch (error) {
    console.error('Admin tool edit metadata failed to load:', error);
    return {
      title: 'Edit Tool',
    };
  }
}

export default async function AdminToolEditPage({ params }: { params: { id: string } }) {
  try {
    const tool = await getAdminToolById(params.id);

    if (!tool) {
      notFound();
    }

    const [categories, toolStats, commentCount] = await Promise.all([
      getAllCategories(),
      getToolStats(tool.id),
      getCommentCount(tool.id),
    ]);

    return (
      <div>
        <div className='mb-8'>
          <h1 className='text-3xl font-bold text-slate-900'>Edit Tool</h1>
          <p className='mt-2 text-slate-600'>Update tool information and settings</p>
        </div>

        {await reviewPanel(tool)}
        <AdminToolEditForm tool={tool} categories={categories} toolStats={toolStats} commentCount={commentCount} />
      </div>
    );
  } catch (error) {
    console.error('Admin tool edit page failed to load:', error);
    return (
      <div className='rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900'>
        <h1 className='text-2xl font-bold'>Tool editor unavailable</h1>
        <p className='mt-2 text-sm leading-6'>
          The edit page could not finish loading right now. Please try again, or go back to the tools list and reopen
          this entry.
        </p>
      </div>
    );
  }
}
