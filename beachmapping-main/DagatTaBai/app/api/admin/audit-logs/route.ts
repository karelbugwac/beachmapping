import { NextRequest, NextResponse } from 'next/server';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { noStoreHeaders } from '@/lib/server/adminrequest';
import { validateAdminSearch } from '@/lib/validation/safe-text';

const pageSizes = [25, 50, 100] as const;
const sortValues = ['newest', 'oldest'] as const;

function isValidDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

export async function GET(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['admin']);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.message }, { status: auth.status, headers: noStoreHeaders() });
    }

    const params = request.nextUrl.searchParams;
    const pageRaw = params.get('page') || '1';
    const pageSizeRaw = params.get('pageSize') || '25';
    const sort = params.get('sort') || 'newest';
    const action = params.get('action') || 'all';
    const role = params.get('role') || 'all';
    const searchValidation = validateAdminSearch(params.get('q') || '');
    const start = params.get('start');
    const end = params.get('end');

    if (!/^[1-9]\d{0,4}$/.test(pageRaw) ||
      !pageSizes.includes(Number(pageSizeRaw) as (typeof pageSizes)[number]) ||
      !sortValues.includes(sort as (typeof sortValues)[number])) {
      return NextResponse.json({ error: 'Invalid audit log page or sort options.' }, { status: 400, headers: noStoreHeaders() });
    }
    if (!searchValidation.ok) {
      return NextResponse.json({ error: searchValidation.error }, { status: 400, headers: noStoreHeaders() });
    }
    if ((start && !isValidDate(start)) || (end && !isValidDate(end)) ||
      (start && end && Date.parse(start) >= Date.parse(end))) {
      return NextResponse.json({ error: 'Choose a valid date range.' }, { status: 400, headers: noStoreHeaders() });
    }
    if (action !== 'all' && !/^[a-z][a-z0-9_]{1,63}$/.test(action)) {
      return NextResponse.json({ error: 'Choose a valid activity type.' }, { status: 400, headers: noStoreHeaders() });
    }
    if (role !== 'all' && !['admin', 'user', 'beach_owner', 'beach_manager', 'beach_owner_applicant'].includes(role)) {
      return NextResponse.json({ error: 'Choose a valid account role.' }, { status: 400, headers: noStoreHeaders() });
    }

    const page = Number(pageRaw);
    const pageSize = Number(pageSizeRaw);
    const startIndex = (page - 1) * pageSize;
    let query = auth.adminClient
      .from('systemlogs')
      .select('id, actorname, actorrole, targetname, targetrole, action, description, module, result, createdat', { count: 'exact' });
    if (start) query = query.gte('createdat', start);
    if (end) query = query.lt('createdat', end);
    if (action !== 'all') query = query.eq('action', action);
    if (role !== 'all') query = query.eq('actorrole', role);
    if (searchValidation.value) {
      const pattern = `%${searchValidation.value}%`;
      query = query.or(`actorname.ilike.${pattern},targetname.ilike.${pattern}`);
    }
    query = query
      .order('createdat', { ascending: sort === 'oldest' })
      .order('id', { ascending: sort === 'oldest' })
      .range(startIndex, startIndex + pageSize - 1);
    const { data, count, error } = await query;
    if (error) throw error;

    const logs = (data || []).map((row) => ({
      id: row.id,
      actor_name: row.actorname,
      actor_role: row.actorrole,
      target_name: row.targetname,
      target_role: row.targetrole,
      action: row.action,
      description: row.description,
      module: row.module,
      result: row.result,
      created_at: row.createdat,
    }));

    return NextResponse.json({
      logs,
      total: count || 0,
      page,
      pageSize,
    }, { headers: noStoreHeaders() });
  } catch (error: unknown) {
    console.error('Failed to load system audit logs:', error instanceof Error ? error.message : 'unknown error');
    return NextResponse.json({ error: 'Could not load audit logs.' }, { status: 500, headers: noStoreHeaders() });
  }
}
