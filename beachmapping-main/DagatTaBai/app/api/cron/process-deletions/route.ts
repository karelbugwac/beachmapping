/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { processScheduledAccountDeletions } from '@/lib/server/account-deletion';
import {
  fetchOrphanBeachDeletionLogs,
  processScheduledBeachDeletions,
} from '@/lib/server/beach-deletion';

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

    const [
      { data: profiles, error: profilesError },
      { data: authUsersData, error: authError },
      { data: beachesData, error: beachesError },
    ] = await Promise.all([
      loadProfiles(),
      adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      (adminClient.from('beaches') as any).select('*'),
    ]);

    if (profilesError) throw profilesError;
    if (authError) throw authError;
    if (beachesError) throw beachesError;

    const authUserById = new Map<string, any>();
    for (const user of authUsersData?.users || []) {
      authUserById.set(user.id, user);
    }

    const beachesList = Array.isArray(beachesData) ? beachesData : [];
    const orphanBeachIds = beachesList.filter((b: any) => !b.ownerid).map((b: any) => b.id);
    const orphanLogs = await fetchOrphanBeachDeletionLogs(adminClient, orphanBeachIds);

    const [accountResults, beachResults] = await Promise.all([
      processScheduledAccountDeletions(
        adminClient,
        (profiles || []) as Array<Record<string, any>>,
        authUserById
      ),
      processScheduledBeachDeletions(
        adminClient,
        beachesList,
        authUserById,
        orphanLogs
      ),
    ]);

    return NextResponse.json({
      message: 'Scheduled account and beach deletions processed.',
      transitionedToDeleted: accountResults.transitionedToDeleted,
      permanentlyPurged: accountResults.permanentlyPurged,
      beachesTransitionedToDeleted: beachResults.transitionedToDeleted,
      beachesPermanentlyPurged: beachResults.permanentlyPurged,
      timestamp: new Date().toISOString(),
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Cron execution failed';
    console.error('Cron process-deletions error:', msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
