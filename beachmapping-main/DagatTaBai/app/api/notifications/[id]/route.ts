import { NextRequest, NextResponse } from 'next/server';
import { getCurrentSession } from '@/lib/db/auth';
import { createServerSupabaseClient, createAdminClient } from '@/lib/supabase/server';
import { tryWriteSystemAuditEvent } from '@/lib/server/system-audit';
import {
  DEVICE_COOKIE_NAME,
  extractSessionIdFromJwt,
  getSignedOutNotificationIds,
  revokeDeviceSession,
} from '@/lib/server/device-revocation';

interface RouteContext {
  params: Promise<{ id: string }>;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, context: RouteContext) {
  const user = await getCurrentSession();
  if (!user) return NextResponse.json({ error: 'Sign in to manage notifications.' }, { status: 401 });

  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: 'A valid notification ID is required.' }, { status: 400 });
  }

  const body: unknown = await request.json().catch(() => null);
  const action = typeof body === 'object' && body !== null && 'action' in body
    ? (body as { action: unknown }).action
    : null;
  if (action !== 'read' && action !== 'unread' && action !== 'confirmed' && action !== 'unrecognized' && action !== 'logout_device' && action !== 'delete') {
    return NextResponse.json({ error: 'Choose a valid notification action.' }, { status: 400 });
  }

  const rawBodyDeviceId = typeof body === 'object' && body !== null && 'currentDeviceId' in body
    ? (body as { currentDeviceId: unknown }).currentDeviceId
    : null;
  const cookieDeviceId = request.cookies.get(DEVICE_COOKIE_NAME)?.value || null;
  const currentDeviceId =
    typeof rawBodyDeviceId === 'string' && UUID_PATTERN.test(rawBodyDeviceId)
      ? rawBodyDeviceId
      : cookieDeviceId && UUID_PATTERN.test(cookieDeviceId)
        ? cookieDeviceId
        : null;

  const now = new Date().toISOString();
  const update = action === 'unread'
    ? { readat: null }
    : action === 'read' || action === 'logout_device'
      ? { readat: now }
      : { readat: now, response: action, respondedat: now };

  if (action === 'delete') {
    try {
      const supabase = await createServerSupabaseClient();
      const { error } = await (supabase.from('usernotifications') as any)
        .delete()
        .eq('id', id)
        .eq('userid', user.id);

      if (!error) {
        return NextResponse.json({ success: true });
      }
    } catch (err) {
      console.warn('DB notification delete bypassed:', err);
    }

    try {
      const admin = createAdminClient();
      const { data: authUserData } = await admin.auth.admin.getUserById(user.id);
      const metadata = authUserData?.user?.user_metadata || {};
      const locationNotifications: any[] = Array.isArray(metadata.location_notifications)
        ? [...metadata.location_notifications]
        : [];

      const filteredNotifications = locationNotifications.filter((item) => item.id !== id);

      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...metadata,
          location_notifications: filteredNotifications,
        },
      });

      return NextResponse.json({ success: true });
    } catch (err) {
      console.error('Location notification delete failed:', err);
    }

    return NextResponse.json({ error: 'Notification not found.' }, { status: 404 });
  }

  const supabase = await createServerSupabaseClient();
  const { data: sessionData } = await supabase.auth.getSession();
  const currentSessionId = extractSessionIdFromJwt(sessionData?.session?.access_token);

  let dbNotification: any = null;
  try {
    let query = (supabase.from('usernotifications') as any)
      .update(update)
      .eq('id', id)
      .eq('userid', user.id);
    if (action === 'confirmed' || action === 'unrecognized') {
      query = query.is('response', null).neq('type', 'tour_status');
    } else if (action === 'logout_device') {
      query = query.neq('type', 'tour_status');
    }

    const { data } = await query
      .select('id, type, title, message, actionurl, createdat, readat, response, device:logindevices!user_notifications_login_device_id_fkey(deviceid, browser, platform)')
      .maybeSingle();

    if (data) {
      dbNotification = {
        id: data.id,
        type: data.type,
        title: data.title,
        message: data.message,
        actionurl: data.actionurl,
        createdat: data.createdat,
        readat: data.readat,
        response: data.response,
        deviceid: data.device?.deviceid || null,
        browser: data.device?.browser || 'Browser',
        platform: data.device?.platform || 'Unknown device',
      };
    }
  } catch (err) {
    console.warn('DB notification update bypassed:', err);
  }

  if (dbNotification) {
    if (action === 'unrecognized') {
      await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${request.nextUrl.origin}/reset-password`,
      });
    }

    if (action === 'logout_device') {
      const admin = createAdminClient();
      const { revokedDeviceId, revokedSessionId } = await revokeDeviceSession(admin, user.id, {
        targetDeviceId: dbNotification.deviceid,
        notificationId: dbNotification.id,
      });

      const isCurrentDevice = Boolean(
        (currentDeviceId && revokedDeviceId && currentDeviceId === revokedDeviceId) ||
          (currentSessionId && revokedSessionId && currentSessionId === revokedSessionId) ||
          (!revokedDeviceId && !revokedSessionId)
      );

      if (isCurrentDevice) {
        await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      }

      const deviceLabel = `${dbNotification.browser} on ${dbNotification.platform}`;
      await tryWriteSystemAuditEvent(admin, {
        actorId: user.id,
        actorName: user.fullname || user.email,
        actorRole: user.role,
        action: 'device_signed_out',
        description: `User signed out device (${deviceLabel}).`,
        module: 'authentication',
        result: 'success',
      });

      return NextResponse.json({
        notification: { ...dbNotification, device_signed_out: true },
        loggedOutCurrentDevice: isCurrentDevice,
        revokedDeviceId,
        userId: user.id,
        deviceLabel,
      });
    }

    try {
      const admin = createAdminClient();
      const { data: authUserData } = await admin.auth.admin.getUserById(user.id);
      const signedOutIds = getSignedOutNotificationIds(authUserData?.user);
      dbNotification.device_signed_out = signedOutIds.has(dbNotification.id);
    } catch {
      dbNotification.device_signed_out = false;
    }

    return NextResponse.json({ notification: dbNotification });
  }

  try {
    const admin = createAdminClient();
    const { data: authUserData } = await admin.auth.admin.getUserById(user.id);
    const metadata = authUserData?.user?.user_metadata || {};
    const locationNotifications: any[] = Array.isArray(metadata.location_notifications)
      ? [...metadata.location_notifications]
      : [];

    const targetIdx = locationNotifications.findIndex((item) => item.id === id);
    if (targetIdx !== -1) {
      const existing = locationNotifications[targetIdx];
      const existingResponse =
        existing.response === 'confirmed' || existing.response === 'unrecognized'
          ? existing.response
          : null;
      const updatedItem = {
        ...existing,
        readat: action === 'unread' ? null : now,
        response:
          action === 'confirmed' || action === 'unrecognized'
            ? action
            : existingResponse,
        respondedat:
          action === 'confirmed' || action === 'unrecognized'
            ? now
            : (existing.respondedat ?? existing.responded_at ?? null),
        device_signed_out:
          action === 'logout_device' ? true : Boolean(existing.device_signed_out),
      };

      locationNotifications[targetIdx] = updatedItem;

      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...metadata,
          location_notifications: locationNotifications,
        },
      });

      if (action === 'unrecognized') {
        await supabase.auth.resetPasswordForEmail(user.email, {
          redirectTo: `${request.nextUrl.origin}/reset-password`,
        });
      }

      if (action === 'logout_device') {
        let targetDeviceId: string | null =
          typeof existing.deviceid === 'string' && UUID_PATTERN.test(existing.deviceid)
            ? existing.deviceid
            : null;
        if (!targetDeviceId && existing.browser && existing.platform) {
          try {
            const { data: matchedDevice } = await admin
              .from('logindevices')
              .select('deviceid')
              .eq('userid', user.id)
              .eq('browser', existing.browser)
              .eq('platform', existing.platform)
              .order('lastseenat', { ascending: false })
              .limit(1)
              .maybeSingle();
            if (matchedDevice?.deviceid) {
              targetDeviceId = matchedDevice.deviceid;
            }
          } catch {
            // Fallback handled below
          }
        }

        const { revokedDeviceId, revokedSessionId } = await revokeDeviceSession(admin, user.id, {
          targetDeviceId,
          targetSessionId: typeof existing.sessionid === 'string' ? existing.sessionid : null,
          notificationId: id,
        });

        const isCurrentDevice = Boolean(
          (currentDeviceId && revokedDeviceId && currentDeviceId === revokedDeviceId) ||
            (currentSessionId && revokedSessionId && currentSessionId === revokedSessionId) ||
            (!revokedDeviceId && !revokedSessionId)
        );

        if (isCurrentDevice) {
          await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
        }

        const deviceLabel = `${existing.browser || 'Browser'} on ${existing.platform || 'Unknown device'}`;
        await tryWriteSystemAuditEvent(admin, {
          actorId: user.id,
          actorName: user.fullname || user.email,
          actorRole: user.role,
          action: 'device_signed_out',
          description: `User signed out device (${deviceLabel}).`,
          module: 'authentication',
          result: 'success',
        });

        return NextResponse.json({
          notification: {
            ...updatedItem,
            createdat: updatedItem.createdat ?? updatedItem.created_at,
            browser: updatedItem.browser || 'Browser',
            platform: updatedItem.platform || 'Unknown device',
            deviceid: targetDeviceId,
            device_signed_out: true,
          },
          loggedOutCurrentDevice: isCurrentDevice,
          revokedDeviceId,
          userId: user.id,
          deviceLabel,
        });
      }

      const signedOutIds = getSignedOutNotificationIds(authUserData?.user);
      return NextResponse.json({
        notification: {
          ...updatedItem,
          createdat: updatedItem.createdat ?? updatedItem.created_at,
          browser: updatedItem.browser || 'Browser',
          platform: updatedItem.platform || 'Unknown device',
          deviceid: updatedItem.deviceid || null,
          device_signed_out: Boolean(updatedItem.device_signed_out || signedOutIds.has(id)),
        },
      });
    }
  } catch (err) {
    console.error('Location notification update failed:', err);
  }

  return NextResponse.json({ error: 'Notification was already handled or not found.' }, { status: 404 });
}
