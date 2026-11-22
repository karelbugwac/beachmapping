BEGIN;

CREATE TABLE IF NOT EXISTS public.system_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  actor_name TEXT,
  actor_role TEXT,
  target_id UUID,
  target_name TEXT,
  target_role TEXT,
  action TEXT NOT NULL,
  description TEXT NOT NULL,
  module TEXT NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('success', 'failure')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_table TEXT,
  source_event_id UUID,
  CHECK ((source_table IS NULL) = (source_event_id IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_system_audit_logs_created
  ON public.system_audit_logs (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_system_audit_logs_action_created
  ON public.system_audit_logs (action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_system_audit_logs_actor_role_created
  ON public.system_audit_logs (actor_role, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_system_audit_logs_source_event
  ON public.system_audit_logs (source_table, source_event_id)
  WHERE source_table IS NOT NULL AND source_event_id IS NOT NULL;

ALTER TABLE public.system_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.system_audit_logs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.system_audit_logs TO authenticated;
GRANT ALL ON public.system_audit_logs TO service_role;

DROP POLICY IF EXISTS "Admins can read system audit logs" ON public.system_audit_logs;
CREATE POLICY "Admins can read system audit logs"
  ON public.system_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.prevent_system_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'System audit logs are append-only'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS prevent_system_audit_log_mutation ON public.system_audit_logs;
CREATE TRIGGER prevent_system_audit_log_mutation
  BEFORE UPDATE OR DELETE ON public.system_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_system_audit_log_mutation();

INSERT INTO public.system_audit_logs (
  actor_id, actor_name, actor_role, target_id, target_name, target_role,
  action, description, module, result, created_at, source_table, source_event_id
)
SELECT
  log.admin_id,
  COALESCE(actor.full_name, actor.email, 'Administrator'),
  COALESCE(actor.role, 'admin'),
  log.target_user_id,
  COALESCE(target.full_name, target.email, 'Account'),
  target.role,
  CASE log.action
    WHEN 'reset_password' THEN 'password_reset_requested'
    WHEN 'reset_pin' THEN 'pin_reset_requested'
    WHEN 'status_change' THEN 'account_status_changed'
    ELSE 'account_details_updated'
  END,
  CASE log.action
    WHEN 'reset_password' THEN 'Administrator requested a password reset email.'
    WHEN 'reset_pin' THEN 'Administrator reset the owner PIN.'
    WHEN 'status_change' THEN 'Administrator changed account status from '
      || COALESCE(log.from_status, 'unknown') || ' to ' || COALESCE(log.to_status, 'unknown') || '.'
    ELSE 'Administrator updated account details.'
  END,
  'user_management',
  'success',
  log.created_at,
  'admin_audit_log',
  log.id
FROM public.admin_audit_log AS log
LEFT JOIN public.profiles AS actor ON actor.id = log.admin_id
LEFT JOIN public.profiles AS target ON target.id = log.target_user_id
ON CONFLICT DO NOTHING;

INSERT INTO public.system_audit_logs (
  actor_id, actor_name, actor_role, target_id, target_name, target_role,
  action, description, module, result, created_at, source_table, source_event_id
)
SELECT
  history.changed_by,
  COALESCE(actor.full_name, actor.email, 'Applicant'),
  COALESCE(actor.role, 'user'),
  history.application_id,
  COALESCE(application.applicant_full_name, application.applicant_email, 'Owner application'),
  'beach_owner_applicant',
  'application_status_changed',
  'Application status changed from ' || COALESCE(history.from_status, 'created')
    || ' to ' || history.to_status || '.',
  'owner_applications',
  'success',
  history.created_at,
  'application_status_history',
  history.id
FROM public.application_status_history AS history
LEFT JOIN public.profiles AS actor ON actor.id = history.changed_by
LEFT JOIN public.owner_applications AS application ON application.id = history.application_id
ON CONFLICT DO NOTHING;

COMMIT;
