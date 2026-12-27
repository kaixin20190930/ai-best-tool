import { getNoindexMetadata } from '@/lib/seo/indexing';
import SubmissionPolicyNotice from '@/components/submission/SubmissionPolicyNotice';
import { Link } from '@/app/navigation';

export const metadata = {
  title: 'Pricing | AI Best Tool',
  description: 'Submission materials and existing order policy. New paid listing and placement sales are paused.',
  ...getNoindexMetadata(),
};

export default function Page({ params: { locale } }: { params: { locale: string } }) {
  const zh = locale === 'cn' || locale === 'tw';
  return (
    <main className='mx-auto max-w-3xl space-y-6 px-4 py-12'>
      <h1 className='text-3xl font-bold'>
        {locale === 'tw' ? '產品收錄與更正' : zh ? '产品收录与更正' : 'List or update your product'}
      </h1>
      <SubmissionPolicyNotice locale={locale} entry />

      <Link href='/contact'>{locale === 'tw' ? '聯絡站長' : zh ? '联系站长' : 'Contact owner'}</Link>
    </main>
  );
}
