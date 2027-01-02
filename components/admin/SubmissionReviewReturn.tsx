'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import type { ReviewReturn } from '@/lib/services/admin/submissionFeedback';
import { confirmSubmissionFeedback } from '@/app/actions/admin/submissionFeedback';

type Snapshot = Pick<
  ReviewReturn,
  'toolId' | 'ownerId' | 'identity' | 'snapshotHash' | 'rulesVersion' | 'checkedAt' | 'expiresAt' | 'round'
>;
const guidance = [
  { code: 'fact_scope', locale: 'en', label: 'EN · retention scope and pricing notes' },
  { code: 'fact_scope', locale: 'cn', label: 'CN · retention scope' },
  { code: 'fact_scope', locale: 'tw', label: 'TW · retention scope' },
  { code: 'media_rights', locale: 'en', label: 'EN · permission for logo and screenshot' },
] as const;

export default function SubmissionReviewReturn({ snapshot }: { snapshot: Snapshot }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  return (
    <form
      className='space-y-3'
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        const data = new FormData(event.currentTarget);
        const issues = guidance
          .filter((g) => data.getAll('guidance').includes(g.code + g.locale))
          .map(({ code, locale }) => ({ code, locale }));
        const passed = data.get('outcome') === 'passed';
        if (passed !== (issues.length === 0)) {
          setMessage('Select issues for corrections only. A pass requires no issues.');
          return;
        }
        if (!data.has('confirmed')) return;
        setBusy(true);
        try {
          const result = await confirmSubmissionFeedback({
            ...snapshot,
            confirmDisclosure: true,
            reportSha256: String(data.get('report')),
            outcome: passed ? 'passed' : 'needs_changes',
            issues,
          });
          setMessage(result.applied ? 'Saved to the original draft.' : 'Already recorded.');
          router.refresh();
        } catch {
          setMessage(
            'Could not confirm delivery. Reload and verify permissions and the latest review before retrying.',
          );
          setBusy(false);
        }
      }}
    >
      <p className='break-all text-sm'>
        Round {snapshot.round} · Checked {snapshot.checkedAt} · Expires {snapshot.expiresAt}
        <br />
        {snapshot.rulesVersion} · Material SHA-256 {snapshot.snapshotHash}
      </p>
      <fieldset disabled={busy} className='space-y-2'>
        <label className='block'>
          Independent report SHA-256
          <input
            className='block w-full rounded border p-2'
            name='report'
            required
            pattern='[0-9a-f]{64}'
            autoComplete='off'
          />
        </label>
        <select name='outcome' aria-label='Review outcome' required defaultValue='' className='rounded border p-2'>
          <option value='' disabled>
            Choose the signed outcome
          </option>
          <option value='needs_changes'>Request corrections</option>
          <option value='passed'>Review passed</option>
        </select>
        {guidance.map(({ code, locale, label }) => (
          <label className='block' key={code + locale}>
            <input type='checkbox' name='guidance' value={code + locale} /> {label}
          </label>
        ))}
        <label className='block'>
          <input type='checkbox' required name='confirmed' /> I am the original independent reviewer. I verified this
          snapshot and approve the selected guidance for its owner.
        </label>
        <button className='rounded bg-slate-900 px-3 py-2 text-white' type='submit'>
          Return result in app only
        </button>
      </fieldset>
      <p role='status'>{message}</p>
    </form>
  );
}
