import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { resolveEffectiveAccountStatus } from '@/lib/utils/account-status';

export const dynamic = 'force-dynamic';

export default async function SuspendedPage() {
  const supabase = await createServerSupabaseClient();
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) redirect('/login');

  const adminSupabase = createAdminClient();
  const [{ data }, { data: freshAuthData }] = await Promise.all([
    (adminSupabase.from('profiles') as any)
      .select('accountstatus, status, statusreason, suspensionreason, statusreasontype, suspendeduntil, suspensionendsat, statuschangedat, suspendedat')
      .eq('id', authData.user.id)
      .maybeSingle(),
    adminSupabase.auth.admin.getUserById(authData.user.id),
  ]);
  const effective = resolveEffectiveAccountStatus(data as any, freshAuthData?.user || authData.user);
  if (effective.accountstatus !== 'suspended') redirect('/');

  const endDate = effective.suspendeduntil
    ? `until ${new Date(effective.suspendeduntil).toLocaleDateString()}`
    : 'until further notice';

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] px-4 py-12">
      <section className="ui-modal w-full max-w-lg text-center">
        <h1 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)]">Your account has been disabled.</h1>
        {effective.statusreasontype && <p className="mt-3 ui-label text-[var(--color-title)]">{effective.statusreasontype}</p>}
        {effective.statusreason && (
          <p className="mt-4 whitespace-pre-wrap text-[length:var(--font-body)] leading-[1.6] text-[var(--color-text)]">
            {effective.statusreason}
          </p>
        )}
        <p className="mt-3 ui-card-body">
          This restriction is in effect {endDate}.
        </p>
        <Link
          href="/contact"
          className="btn-primary mt-6 rounded-full"
        >
          Contact us
        </Link>
      </section>
    </main>
  );
}
