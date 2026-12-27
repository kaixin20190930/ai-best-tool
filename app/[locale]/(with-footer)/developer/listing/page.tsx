import { parseToolEntryContext } from '@/lib/claims/toolEntry';
import { getNoindexMetadata } from '@/lib/seo/indexing';
import ClaimListingForm from '@/components/developer/ClaimListingForm';
import SubmissionPolicyNotice from '@/components/submission/SubmissionPolicyNotice';
import { Link } from '@/app/navigation';

export const metadata = {
  title: 'Claim Listing | AI Best Tool',
  description: 'Claim or correct an existing listing without a paid upgrade. Existing orders remain valid.',
  ...getNoindexMetadata(),
};

export default function Page({
  params: { locale },
  searchParams = {},
}: {
  params: { locale: string };
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const zh = locale === 'cn' || locale === 'tw';
  return (
    <main className='mx-auto max-w-3xl space-y-6 px-4 py-12'>
      <h1 className='text-3xl font-bold'>
        {locale === 'tw' ? '產品收錄與更正' : zh ? '产品收录与更正' : 'List or update your product'}
      </h1>
      <SubmissionPolicyNotice locale={locale} entry />

      <section id='claim-form'>
        <h2>{zh ? '认领与事实更正' : 'Claim or correct a listing'}</h2>
        <ClaimListingForm
          locale={locale}
          sourcePath={`${locale === 'en' ? '' : `/${locale}`}/developer/listing`}
          toolContext={parseToolEntryContext(searchParams, locale)}
          initialIntent='claim'
        />
      </section>
      <Link href='/contact'>{locale === 'tw' ? '聯絡站長' : zh ? '联系站长' : 'Contact owner'}</Link>
    </main>
  );
}
