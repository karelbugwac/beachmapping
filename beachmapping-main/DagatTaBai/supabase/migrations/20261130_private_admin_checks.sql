BEGIN;

DO $$
DECLARE
  policy_record RECORD;
  policy_roles TEXT;
  using_expression TEXT;
  check_expression TEXT;
BEGIN
  FOR policy_record IN
    SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
    FROM pg_policies
    WHERE COALESCE(qual, '') ~* '(^|[^.[:alnum:]_])("public"\.|public\.)?"?is_admin"?\s*\('
       OR COALESCE(with_check, '') ~* '(^|[^.[:alnum:]_])("public"\.|public\.)?"?is_admin"?\s*\('
  LOOP
    SELECT string_agg(
      CASE
        WHEN role_name = 'public' THEN 'PUBLIC'
        ELSE quote_ident(role_name::TEXT)
      END,
      ', '
    )
    INTO policy_roles
    FROM unnest(policy_record.roles) AS policy_role(role_name);

    using_expression := CASE
      WHEN policy_record.qual IS NULL THEN ''
      ELSE format(
        ' USING (%s)',
        regexp_replace(
          regexp_replace(
            policy_record.qual,
            '("public"\.|public\.)"?is_admin"?\s*\(\s*\)',
            'private.is_admin()',
            'gi'
          ),
          '(^|[^.[:alnum:]_])"?is_admin"?\s*\(\s*\)',
          '\1private.is_admin()',
          'gi'
        )
      )
    END;

    check_expression := CASE
      WHEN policy_record.with_check IS NULL THEN ''
      ELSE format(
        ' WITH CHECK (%s)',
        regexp_replace(
          regexp_replace(
            policy_record.with_check,
            '("public"\.|public\.)"?is_admin"?\s*\(\s*\)',
            'private.is_admin()',
            'gi'
          ),
          '(^|[^.[:alnum:]_])"?is_admin"?\s*\(\s*\)',
          '\1private.is_admin()',
          'gi'
        )
      )
    END;

    EXECUTE format(
      'DROP POLICY %I ON %I.%I',
      policy_record.policyname,
      policy_record.schemaname,
      policy_record.tablename
    );
    EXECUTE format(
      'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s%s%s',
      policy_record.policyname,
      policy_record.schemaname,
      policy_record.tablename,
      policy_record.permissive,
      policy_record.cmd,
      COALESCE(policy_roles, 'PUBLIC'),
      using_expression,
      check_expression
    );
  END LOOP;
END;
$$;

DO $$
DECLARE
  function_record RECORD;
  function_definition TEXT;
BEGIN
  FOR function_record IN
    SELECT p.oid
    FROM pg_proc AS p
    WHERE p.prokind = 'f'
      AND p.prosrc ~* 'public[.]is_admin[(]'
  LOOP
    function_definition := pg_get_functiondef(function_record.oid);
    function_definition := regexp_replace(
      function_definition,
      'public[.]is_admin[(][)]',
      'private.is_admin()',
      'g'
    );
    EXECUTE function_definition;
  END LOOP;
END;
$$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE COALESCE(qual, '') ~* '(^|[^.[:alnum:]_])("public"\.|public\.)?"?is_admin"?\s*\('
       OR COALESCE(with_check, '') ~* '(^|[^.[:alnum:]_])("public"\.|public\.)?"?is_admin"?\s*\('
  ) THEN
    RAISE EXCEPTION 'An active RLS policy still references public.is_admin()';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_proc AS p
    WHERE p.prokind = 'f'
      AND p.prosrc ~* 'public[.]is_admin[(]'
  ) THEN
    RAISE EXCEPTION 'An active database function still references public.is_admin()';
  END IF;
END;
$$;

COMMIT;
