import type { createAdminClient } from '@/lib/supabase/server';

type AdminClient = ReturnType<typeof createAdminClient>;

export interface SystemAuditEvent {
  actorId?: string | null;
  actorName?: string | null;
  actorRole?: string | null;
  targetId?: string | null;
  targetName?: string | null;
  targetRole?: string | null;
  action: string;
  description: string;
  module: string;
  result: 'success' | 'failure';
  createdAt?: string;
}

export async function writeSystemAuditEvent(client: AdminClient, event: SystemAuditEvent) {
  const { error } = await client.from('systemlogs').insert({
    actorid: event.actorId ?? null,
    actorname: event.actorName ?? null,
    actorrole: event.actorRole ?? null,
    targetid: event.targetId ?? null,
    targetname: event.targetName ?? null,
    targetrole: event.targetRole ?? null,
    action: event.action,
    description: event.description,
    module: event.module,
    result: event.result,
    ...(event.createdAt ? { createdat: event.createdAt } : {}),
  });
  if (error) {
    console.error('Unable to write system audit event:', error.code || error.message || 'unknown');
    throw new Error('The activity could not be recorded.');
  }
}

export async function tryWriteSystemAuditEvent(client: AdminClient, event: SystemAuditEvent) {
  try {
    await writeSystemAuditEvent(client, event);
    return true;
  } catch {
    return false;
  }
}
