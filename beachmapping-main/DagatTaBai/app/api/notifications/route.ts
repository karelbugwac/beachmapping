import { NextRequest, NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/db/auth';
import { createServerSupabaseClient, createAdminClient } from '@/lib/supabase/server';
import { getSignedOutNotificationIds } from '@/lib/server/device-revocation';

export const dynamic = 'force-dynamic';

interface NotificationRow {
  id: string;
  type: 'new_device_login' | 'new_location_login' | 'tour_status' | 'account_status' | 'accountstatus' | 'pin_reset';
  createdat: string;
  readat: string | null;
  response: 'confirmed' | 'unrecognized' | null;
  title?: string | null;
  message?: string | null;
  actionurl?: string | null;
  device?: { deviceid?: string | null; browser: string | null; platform: string | null } | null;
  deviceid?: string | null;
  device_signed_out?: boolean;
  browser?: string;
  platform?: string;
  location?: string | null;
  previous_location?: string | null;
}

export async function GET() {
  const user = await getCurrentSession();
  if (!user) return NextResponse.json({ error: 'Sign in to view notifications.' }, { status: 401 });

  let authUser: { app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> } | null = null;
  try {
    const admin = createAdminClient();
    const { data: authUserData } = await admin.auth.admin.getUserById(user.id);
    authUser = authUserData?.user ?? null;
  } catch (err) {
    console.error('Could not load auth user notification metadata:', err);
  }

  const signedOutNotificationIds = getSignedOutNotificationIds(authUser);

  let dbNotifications: NotificationRow[] = [];

  try {
    const supabase = await createServerSupabaseClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.from('usernotifications') as any)
      .select('id, type, title, message, actionurl, createdat, readat, response, device:logindevices!user_notifications_login_device_id_fkey(deviceid, browser, platform)')
      .eq('userid', user.id)
      .order('createdat', { ascending: false })
      .limit(100);

    if (!error && Array.isArray(data)) {
      dbNotifications = data.map((notification: NotificationRow) => ({
        id: notification.id,
        type: notification.type || 'new_device_login',
        title: notification.title,
        message: notification.message,
        actionurl: notification.actionurl,
        createdat: notification.createdat,
        readat: notification.readat,
        response: notification.response,
        deviceid: notification.device?.deviceid || null,
        device_signed_out: signedOutNotificationIds.has(notification.id),
        browser: notification.device?.browser || 'Browser',
        platform: notification.device?.platform || 'Unknown device',
      }));
    }
  } catch (err) {
    console.error('Could not load DB notifications:', err);
  }

  let locationNotifications: NotificationRow[] = [];
  try {
    if (Array.isArray(authUser?.user_metadata?.location_notifications)) {
      locationNotifications = authUser.user_metadata.location_notifications.map((item: NotificationRow & Record<string, any>) => ({
        id: item.id,
        type: 'new_location_login',
        createdat: item.createdat ?? item.created_at,
        readat: item.readat ?? item.read_at,
        response: item.response === 'confirmed' || item.response === 'unrecognized' ? item.response : null,
        deviceid: item.deviceid || null,
        device_signed_out: Boolean(item.device_signed_out || signedOutNotificationIds.has(item.id)),
        browser: item.browser || 'Browser',
        platform: item.platform || 'Unknown device',
        location: item.location,
        previous_location: item.previous_location,
      }));
    }
  } catch (err) {
    console.error('Could not load location notifications:', err);
  }

  const combined = [...dbNotifications, ...locationNotifications].sort(
    (a, b) => new Date(b.createdat).getTime() - new Date(a.createdat).getTime()
  );

  return NextResponse.json({
    notifications: combined,
    unreadCount: combined.filter((notification) => !notification.readat).length,
  }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentSession();
  if (!user) return NextResponse.json({ error: 'Sign in to manage notifications.' }, { status: 401 });

  const body: unknown = await request.json().catch(() => null);
  const action = typeof body === 'object' && body !== null && 'action' in body
    ? (body as { action: unknown }).action
    : 'read';

  const now = new Date().toISOString();

  if (action === 'read') {
    try {
      const supabase = await createServerSupabaseClient();
      await (supabase.from('usernotifications') as any)
        .update({ readat: now })
        .eq('userid', user.id)
        .is('readat', null);
    } catch (err) {
      console.warn('Mark all DB notifications as read failed:', err);
    }

    try {
      const admin = createAdminClient();
      const { data: authUserData } = await admin.auth.admin.getUserById(user.id);
      const metadata = authUserData?.user?.user_metadata || {};
      const locationNotifications: any[] = Array.isArray(metadata.location_notifications)
        ? [...metadata.location_notifications]
        : [];

      const updatedNotifications = locationNotifications.map((item) => ({
        ...item,
        readat: item.readat || now,
      }));

      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...metadata,
          location_notifications: updatedNotifications,
        },
      });
    } catch (err) {
      console.error('Mark all location notifications as read failed:', err);
    }
  } else if (action === 'unread') {
    try {
      const supabase = await createServerSupabaseClient();
      await (supabase.from('usernotifications') as any)
        .update({ readat: null })
        .eq('userid', user.id);
    } catch (err) {
      console.warn('Mark all DB notifications as unread failed:', err);
    }

    try {
      const admin = createAdminClient();
      const { data: authUserData } = await admin.auth.admin.getUserById(user.id);
      const metadata = authUserData?.user?.user_metadata || {};
      const locationNotifications: any[] = Array.isArray(metadata.location_notifications)
        ? [...metadata.location_notifications]
        : [];

      const updatedNotifications = locationNotifications.map((item) => ({
        ...item,
        readat: null,
      }));

      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...metadata,
          location_notifications: updatedNotifications,
        },
      });
    } catch (err) {
      console.error('Mark all location notifications as unread failed:', err);
    }
  }

  return NextResponse.json({ success: true });
}
