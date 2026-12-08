/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { isAdministratorAccount, noStoreHeaders } from '@/lib/server/adminrequest';
import { resolveEffectiveAccountStatus } from '@/lib/utils/account-status';
import { resolveAccountDeletionState } from '@/lib/utils/account-deletion';

const BASE_ACCOUNT_SELECT =
  'id, fullname, email, role, accountstatus, statusreason, statusreasontype, suspendeduntil, statuschangedby, statuschangedat';
const EXTENDED_ACCOUNT_SELECT =
  `${BASE_ACCOUNT_SELECT}, deletedat, purgeafter, deletedby, deletereason, deletesource, deletionrequestedat, deletionscheduledfor, deletionrequestreason, deletionrequeststatus`;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['admin']);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.message }, { status: auth.status, headers: noStoreHeaders() });
    }
    const { id } = await params;

    const loadProfile = async () => {
      const extended = await (auth.adminClient.from('profiles') as any)
        .select(EXTENDED_ACCOUNT_SELECT)
        .eq('id', id)
        .maybeSingle();
      if (!extended.error) return extended;
      if (extended.error.code === '42703' || extended.error.code === 'PGRST204') {
        return (auth.adminClient.from('profiles') as any)
          .select(BASE_ACCOUNT_SELECT)
          .eq('id', id)
          .maybeSingle();
      }
      return extended;
    };

    const [{ data: account, error }, { data: authUserData }, { data: ownedBeaches }] = await Promise.all([
      loadProfile(),
      auth.adminClient.auth.admin.getUserById(id),
      (auth.adminClient.from('beaches') as any).select('name').eq('ownerid', id),
    ]);
    if (error) throw error;
    if (!account || isAdministratorAccount(account)) {
      return NextResponse.json({ error: "You don't have permission to do that." }, { status: 403, headers: noStoreHeaders() });
    }

    const effective = resolveEffectiveAccountStatus(account, authUserData?.user);
    const deletion = resolveAccountDeletionState(account, authUserData?.user);
    const mergedAccount = {
      ...account,
      name: account.fullname || 'User',
      accountstatus: effective.accountstatus,
      statusreason: effective.statusreason,
      statusreasontype: effective.statusreasontype,
      suspendeduntil: effective.suspendeduntil,
      statuschangedby: effective.statuschangedby,
      statuschangedat: effective.statuschangedat,
      beach_names: Array.isArray(ownedBeaches) ? ownedBeaches.map((b: any) => b.name).filter(Boolean) : [],
      deletedat: deletion.deletedAt,
      purgeafter: deletion.purgeAfter,
      deletedby: deletion.deletedBy,
      deleted_by_name: deletion.deletedByName,
      deletereason: deletion.deleteReason,
      deletesource: deletion.deleteSource,
      days_until_purge: deletion.daysUntilPurge,
      deletionrequeststatus: deletion.hasPendingDeletionRequest ? 'pending' : null,
      deletionrequestedat: deletion.deletionRequestedAt,
      deletionscheduledfor: deletion.deletionScheduledFor,
      deletionrequestreason: deletion.deletionRequestReason,
      days_until_scheduled_deletion: deletion.daysUntilScheduledDeletion,
    };

    const [{ data: history, error: historyError }, changedByResult] = await Promise.all([
      (auth.adminClient.from('adminlog') as any)
        .select('id, action, fromstatus, tostatus, reason, reasontype, createdat, adminid')
        .eq('targetuserid', id)
        .order('createdat', { ascending: false })
        .limit(50),
      mergedAccount.statuschangedby
        ? (auth.adminClient.from('profiles') as any).select('fullname, email').eq('id', mergedAccount.statuschangedby).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (historyError) throw historyError;
    if (changedByResult.error) throw changedByResult.error;
    return NextResponse.json({
      account: mergedAccount,
      changedby: changedByResult.data,
      history: history || [],
    }, { headers: noStoreHeaders() });
  } catch (error: unknown) {
    console.error('Failed to load account details:', error);
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500, headers: noStoreHeaders() });
  }
}
