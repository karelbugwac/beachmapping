import { NextResponse } from 'next/server';
import { createAdminClient, createServerSupabaseClient } from '@/lib/supabase/server';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { resolveEffectiveAccountStatus } from '@/lib/server/accountstatus';

const VERIFICATION_BUCKET = 'owner-verification';
const SIGNED_URL_TTL_SECONDS = 60;

function resolveDocumentBucket(path: string, legacyBucket: string) {
  // New verification uploads use {ownerId}/{applicationId}/{type}.{ext};
  // anything shallower belongs to the legacy per-purpose buckets.
  return path.split('/').filter(Boolean).length >= 3 ? VERIFICATION_BUCKET : legacyBucket;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeRoles(['admin']);
    if (!auth.authorized) {
      return NextResponse.json({ error: auth.message }, { status: auth.status });
    }
    const resolvedParams = await params;
    const adminSupabase = createAdminClient();

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      resolvedParams.id
    );

    if (!isUuid) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (adminSupabase.from('ownerapplications') as any)
      .select('*')
      .eq('id', resolvedParams.id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: 'Application not found' }, { status: 404 });
    }

    const [{ data: applicantProfile, error: applicantProfileError }, applicantAuthResult] = data.applicantuserid
      ? await Promise.all([
          auth.adminClient.from('profiles')
            .select('accountstatus, suspendeduntil, statusreason, statusreasontype, statuschangedat, profileimageurl')
            .eq('id', data.applicantuserid)
            .maybeSingle(),
          auth.adminClient.auth.admin.getUserById(data.applicantuserid),
        ])
      : [{ data: null, error: null }, { data: null }];
    if (applicantProfileError) {
      console.error('Unable to load applicant account status:', applicantProfileError);
      return NextResponse.json({ error: 'Unable to load the applicant account status.' }, { status: 500 });
    }
    const effectiveApplicant = data.applicantuserid
      ? resolveEffectiveAccountStatus(applicantProfile as any, applicantAuthResult?.data?.user)
      : null;

    const sessionClient = await createServerSupabaseClient();

    const signDocument = async (path: string | null | undefined, legacyBucket: string) => {
      const empty = { thumbnail_url: null, full_url: null, file_type: null };
      if (!path) return empty;
      const fileName = path.split('?')[0];
      const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
      const fileType = ['jpg', 'jpeg', 'png', 'webp'].includes(extension)
        ? 'image'
        : extension === 'pdf' ? 'pdf' : 'unknown';
      const bucket = resolveDocumentBucket(path, legacyBucket);

      // Signed URLs are minted through the admin's authenticated session so the
      // storage RLS policies stay the real access control. Legacy buckets keep
      // the service-role fallback because their policies predate user reads.
      let signed = await sessionClient.storage.from(bucket).createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
      if (signed.error && bucket !== VERIFICATION_BUCKET) {
        signed = await adminSupabase.storage.from(bucket).createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
      }
      if (signed.error || !signed.data?.signedUrl) {
        console.error('Unable to sign owner application document:', signed.error?.message || 'missing signed URL');
        return empty;
      }
      return {
        thumbnail_url: fileType === 'image' ? signed.data.signedUrl : null,
        full_url: signed.data.signedUrl,
        file_type: fileType,
      };
    };

    let documents;
    try {
      const liveCapturePath = data.livenesssnapshotpath || data.liveselfiepath;
      const [permit, ownership, validId, liveCapture] = await Promise.all([
        signDocument(data.businesspermitpath, 'owner-application-documents'),
        signDocument(data.proofofownershippath, 'owner-application-documents'),
        signDocument(data.valididpath, 'owner-application-documents'),
        signDocument(liveCapturePath, 'owner-verification-snapshots'),
      ]);
      documents = { permit, ownership, valid_id: validId, live_capture: liveCapture };
    } catch {
      return NextResponse.json(
        { error: 'Unable to load application documents.' },
        { status: 500, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
      );
    }
    const storagePathFields = new Set([
      'businesspermitpath',
      'proofofownershippath',
      'valididpath',
      'ownership_proof_path',
      'liveselfiepath',
      'livenesssnapshotpath',
    ]);
    const applicationData = Object.fromEntries(
      Object.entries(data).filter(([field]) => !storagePathFields.has(field))
    );

    return NextResponse.json(
      {
        application: {
          ...applicationData,
          applicant_profile_image_url: applicantProfile?.profileimageurl || null,
          documents,
          accountstatus: effectiveApplicant ? effectiveApplicant.accountstatus : null,
          account_status_reason: effectiveApplicant?.statusreason || null,
          business_permit_url: documents.permit.full_url,
          proof_of_ownership_url: documents.ownership.full_url,
          valid_id_url: documents.valid_id.full_url,
          liveness_snapshot_url: documents.live_capture.full_url,
          live_selfie_url: documents.live_capture.full_url,
        },
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (error: unknown) {
    console.error('Unable to load admin application details:', error);
    return NextResponse.json(
      { error: 'Could not load application details.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  }
}
