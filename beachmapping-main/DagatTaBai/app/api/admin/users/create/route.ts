import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { validateAdminMutationRequest, noStoreHeaders } from '@/lib/server/adminrequest';
import { validateFullName } from '@/lib/validation/fullName';
import { hashPin } from '@/lib/services/pin';
import { sendAdminCreatedOwnerAccessEmail } from '@/lib/services/adminAccountEmails';
import { writeSystemAuditEvent } from '@/lib/server/system-audit';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const roles = ['user', 'beach_owner'] as const;
type NewAccountRole = (typeof roles)[number];

export async function POST(request: NextRequest) {
  const originError = validateAdminMutationRequest(request);
  if (originError) return originError;

  let createdUserId: string | null = null;
  let role: NewAccountRole | null = null;
  let name = '';
  let email = '';
  const auth = await authorizeRoles(['admin']);
  if (!auth.authorized) {
    return NextResponse.json({ error: auth.message }, { status: auth.status, headers: noStoreHeaders() });
  }

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ error: 'Enter valid account details.' }, { status: 400, headers: noStoreHeaders() });
    }
    const values = body as Record<string, unknown>;
    const nameResult = validateFullName(values.name);
    if (!nameResult.ok) {
      return NextResponse.json({ error: nameResult.error }, { status: 400, headers: noStoreHeaders() });
    }
    if (typeof values.email !== 'string' || values.email.trim().length > 254 || !emailPattern.test(values.email.trim())) {
      return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400, headers: noStoreHeaders() });
    }
    if (typeof values.role !== 'string' || !roles.includes(values.role as NewAccountRole)) {
      return NextResponse.json({ error: 'Choose User or Beach Owner as the account type.' }, { status: 400, headers: noStoreHeaders() });
    }
    role = values.role as NewAccountRole;
    name = nameResult.value;
    email = values.email.trim().toLowerCase();

    const { data: existingProfile, error: existingProfileError } = await auth.adminClient
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    if (existingProfileError) throw existingProfileError;
    if (existingProfile) {
      return NextResponse.json({ error: 'An account already uses this email address.' }, { status: 409, headers: noStoreHeaders() });
    }

    let initialPin: string | null = null;
    if (role === 'user') {
      const configuredSiteUrl = process.env.SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
      if (!configuredSiteUrl) {
        return NextResponse.json({ error: 'Account invitation is not configured. Please contact the system administrator.' }, { status: 503, headers: noStoreHeaders() });
      }
      const { data, error } = await auth.adminClient.auth.admin.inviteUserByEmail(email, {
        data: { full_name: name, name, role: 'user' },
        redirectTo: new URL('/reset-password', configuredSiteUrl).toString(),
      });
      if (error || !data.user) {
        if (error?.code === 'user_already_exists' || error?.message.toLowerCase().includes('already')) {
          return NextResponse.json({ error: 'An account already uses this email address.' }, { status: 409, headers: noStoreHeaders() });
        }
        throw error || new Error('The invitation could not be sent.');
      }
      createdUserId = data.user.id;
    } else {
      initialPin = crypto.randomInt(100000, 1000000).toString();
      const { data, error } = await auth.adminClient.auth.admin.createUser({
        email,
        password: initialPin,
        email_confirm: true,
        user_metadata: { full_name: name, name, role: 'beach_owner' },
      });
      if (error || !data.user) {
        if (error?.code === 'user_already_exists' || error?.message.toLowerCase().includes('already')) {
          return NextResponse.json({ error: 'An account already uses this email address.' }, { status: 409, headers: noStoreHeaders() });
        }
        throw error || new Error('The account could not be created.');
      }
      createdUserId = data.user.id;
    }

    const profileValues = {
      id: createdUserId,
      email,
      full_name: name,
      role,
      ...(role === 'beach_owner'
        ? { pin: hashPin(initialPin!), pin_reset_required: true }
        : {}),
      updated_at: new Date().toISOString(),
    };
    const { error: profileError } = await auth.adminClient
      .from('profiles')
      .upsert(profileValues, { onConflict: 'id' });
    if (profileError) throw profileError;

    const actorProfile = await auth.adminClient.from('profiles')
      .select('full_name, email')
      .eq('id', auth.user.id)
      .maybeSingle();
    if (actorProfile.error) throw actorProfile.error;

    if (role === 'beach_owner' && initialPin) {
      await sendAdminCreatedOwnerAccessEmail(name, email, initialPin);
    }

    await writeSystemAuditEvent(auth.adminClient, {
      actorId: auth.user.id,
      actorName: actorProfile.data?.full_name || actorProfile.data?.email || auth.user.email || 'Administrator',
      actorRole: 'admin',
      targetId: createdUserId,
      targetName: name,
      targetRole: role,
      action: 'account_created',
      description: role === 'user'
        ? 'Administrator created a User account and sent an account invitation.'
        : 'Administrator created a Beach Owner account and sent a temporary PIN to the owner.',
      module: 'user_management',
      result: 'success',
    });

    return NextResponse.json({
      success: true,
      message: role === 'user'
        ? 'Account created. An invitation email was sent.'
        : 'Beach Owner account created. Setup instructions were sent by email.',
    }, { status: 201, headers: noStoreHeaders() });
  } catch (error: unknown) {
    if (createdUserId) {
      const { error: deleteError } = await auth.adminClient.auth.admin.deleteUser(createdUserId);
      if (deleteError) {
        console.error('Unable to roll back an incomplete admin-created account:', deleteError.code || 'unknown');
      }
    }
    if (role) {
      try {
        await writeSystemAuditEvent(auth.adminClient, {
          actorId: auth.user.id,
          actorName: auth.user.email || 'Administrator',
          actorRole: 'admin',
          targetName: name || null,
          targetRole: role,
          action: 'account_creation_failed',
          description: `Administrator account creation failed for role ${role}.`,
          module: 'user_management',
          result: 'failure',
        });
      } catch {
        console.error('Unable to record failed admin account creation.');
      }
    }
    console.error('Admin account creation failed:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({
      error: error instanceof Error && error.message === 'The activity could not be recorded.'
        ? 'The account could not be fully recorded. Please retry or contact support.'
        : 'The account could not be created. Check the email configuration and try again.',
    }, { status: 500, headers: noStoreHeaders() });
  }
}
