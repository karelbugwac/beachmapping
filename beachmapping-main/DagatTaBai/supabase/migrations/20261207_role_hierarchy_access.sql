BEGIN;

CREATE OR REPLACE FUNCTION private.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE public.profiles.id = (SELECT auth.uid())
      AND public.profiles.role IN ('beach_owner', 'beach_manager')
  );
$$;

REVOKE ALL ON FUNCTION private.is_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_owner() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.owns_beach(p_beach_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, private, pg_temp
STABLE
AS $$
  SELECT private.is_admin()
    OR (
      private.is_owner()
      AND EXISTS (
        SELECT 1
        FROM public.beaches
        WHERE public.beaches.id = p_beach_id
          AND public.beaches.ownerid = (SELECT auth.uid())
      )
    );
$$;

CREATE OR REPLACE FUNCTION private.owns_beach(p_beach_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, private, pg_temp
STABLE
AS $$
  SELECT private.is_admin()
    OR (
      private.is_owner()
      AND EXISTS (
        SELECT 1
        FROM public.beaches
        WHERE public.beaches.id = p_beach_id
          AND public.beaches.ownerid = (SELECT auth.uid())
      )
    );
$$;

REVOKE ALL ON FUNCTION private.owns_beach(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.owns_beach(UUID) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.owns_beach(UUID) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Owners can view own coordinate requests"
  ON public.beach_coordinate_requests;
CREATE POLICY "Owners can view own coordinate requests"
ON public.beach_coordinate_requests
FOR SELECT
TO authenticated
USING (
  private.is_admin()
  OR (
    private.is_owner()
    AND owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "Admins can update coordinate requests"
  ON public.beach_coordinate_requests;
CREATE POLICY "Admins can update coordinate requests"
ON public.beach_coordinate_requests
FOR ALL
TO authenticated
USING (private.is_admin())
WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "Owners can view own tour requests"
  ON public.beach_tour_requests;
CREATE POLICY "Owners can view own tour requests"
ON public.beach_tour_requests
FOR SELECT
TO authenticated
USING (
  private.is_admin()
  OR (
    private.is_owner()
    AND owner_id = (SELECT auth.uid())
  )
);

DROP POLICY IF EXISTS "Admins can manage beach tours"
  ON public.beach_tour_requests;
CREATE POLICY "Admins can manage beach tours"
ON public.beach_tour_requests
FOR ALL
TO authenticated
USING (private.is_admin())
WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS "Beach owners manage their caretaker invitations"
  ON public.beach_caretaker_invitations;
CREATE POLICY "Beach owners manage their caretaker invitations"
ON public.beach_caretaker_invitations
FOR ALL
TO authenticated
USING (public.owns_beach(beach_id))
WITH CHECK (
  public.owns_beach(beach_id)
  AND (invited_by = (SELECT auth.uid()) OR private.is_admin())
);

DROP POLICY IF EXISTS "Admins can view owner applications"
  ON public.owner_applications;
CREATE POLICY "Admins can view owner applications"
ON public.owner_applications
FOR SELECT
TO authenticated
USING (private.is_admin());

DROP POLICY IF EXISTS "Admins can view all login devices"
  ON public.login_devices;
CREATE POLICY "Admins can view all login devices"
ON public.login_devices
FOR SELECT
TO authenticated
USING (private.is_admin());

DROP POLICY IF EXISTS "Admins can view all notifications"
  ON public.user_notifications;
CREATE POLICY "Admins can view all notifications"
ON public.user_notifications
FOR SELECT
TO authenticated
USING (private.is_admin());

DROP POLICY IF EXISTS "Admins can update all notifications"
  ON public.user_notifications;
CREATE POLICY "Admins can update all notifications"
ON public.user_notifications
FOR UPDATE
TO authenticated
USING (private.is_admin())
WITH CHECK (private.is_admin());

COMMIT;
