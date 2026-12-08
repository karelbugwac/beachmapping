/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { processScheduledAccountDeletions } from '@/lib/server/account-deletion';

export const dynamic = 'force-dynamic';

const BASE_SELECT = 'id, fullname, email, role, accountstatus';
const EXTENDED_SELECT =
  `${BASE_SELECT}, deletedat, purgeafter, deletedby, deletereason, deletesource, deletionrequestedat, deletionscheduledfor, deletionrequestreason, deletionrequeststatus`;

/**
 * Scheduled Cron Job to process:
 * 1. User account deletion requests past their 7-day processing window -> moves to 30-day Deleted Accounts archive.
 * 2. Soft-deleted accounts past their 30-day retention window -> permanently purges them.
 */
export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      if (process.env.NODE_ENV === 'production') {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
    }

    const adminClient = createAdminClient();

    const loadProfiles = async () => {
      const extended = await (adminClient.from('profiles') as any).select(EXTENDED_SELECT);
      if (!extended.error) return extended;
      if (extended.error.code === '42703' || extended.error.code === 'PGRST204') {
        return (adminClient.from('profiles') as any).select(BASE_SELECT);
      }
      return extended;
    };

    const [{ data: profiles, error: profilesError }, { data: authUsersData, error: authError }] =
      await Promise.all([
        loadProfiles(),
        adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);

    if (profilesError) throw profilesError;
    if (authError) throw authError;

    const authUserById = new Map<string, any>();
    for (const user of authUsersData?.users || []) {
      authUserById.set(user.id, user);
    }

    const { transitionedToDeleted, permanentlyPurged } = await processScheduledAccountDeletions(
      adminClient,
      (profiles || []) as Array<Record<string, any>>,
      authUserById
    );

    return NextResponse.json({
      message: 'Scheduled account deletions processed.',
      transitionedToDeleted,
      permanentlyPurged,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Cron execution failed';
    console.error('Cron process-deletions error:', msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
