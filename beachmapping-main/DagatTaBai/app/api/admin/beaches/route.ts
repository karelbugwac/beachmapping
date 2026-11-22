
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { authorizeRoles } from '@/lib/supabase/authorization';
import { invalidateBeachesCache } from '@/lib/db/beaches';
import {
  getTourRequestForBeach,
  approveTourRequest,
} from '@/lib/services/tourrequests';
import {
  getCoordinateRequestForBeach,
  approveCoordinateRequest,
} from '@/lib/services/coordinates';
import { tryWriteSystemAuditEvent } from '@/lib/server/system-audit';

export async function GET() {
  try {
    const auth = await authorizeRoles(['admin']);

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.message },
        { status: auth.status }
      );
    }

    const { data, error } = await (auth.adminClient.from('beaches') as any)
      .select('*')
      .order('name', { ascending: true });

    if (error) throw error;

    return NextResponse.json(data || [], {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : 'Failed to load beach listings.';

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['admin']);

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.message },
        { status: auth.status }
      );
    }

    const body = await request.json();

    const {
      id,
      name,
      description,
      status,
      virtualtoururl,
      latitude,
      longitude,
      location,
      contactphone,
      contactemail,
      coverimageurl,
      profileimageurl,
      openinghours,
      entrancefee,
      cottagefee,
      rules,
      images,
    } = body;

    if (typeof id !== 'string') {
      return NextResponse.json(
        { error: 'A beach ID is required.' },
        { status: 400 }
      );
    }

    const updates: Record<string, any> = {
      updatedat: new Date().toISOString(),
    };

    if (name !== undefined) {
      updates.name = String(name).trim();
    }

    if (description !== undefined) {
      updates.description = String(description).trim();
    }

    if (status !== undefined) {
      if (!['active', 'suspended'].includes(status)) {
        return NextResponse.json(
          {
            error: 'Invalid status. Expected "active" or "suspended".',
          },
          { status: 400 }
        );
      }

      updates.status = status;
    }

    if (virtualtoururl !== undefined) {
      updates.virtualtoururl = virtualtoururl
        ? String(virtualtoururl).trim()
        : null;
    }

    if (latitude !== undefined) {
      const parsedLat = parseFloat(String(latitude));

      if (
        !Number.isFinite(parsedLat) ||
        parsedLat < -90 ||
        parsedLat > 90
      ) {
        return NextResponse.json(
          { error: 'Latitude must be between -90 and 90.' },
          { status: 400 }
        );
      }

      updates.latitude = parsedLat;
    }

    if (longitude !== undefined) {
      const parsedLng = parseFloat(String(longitude));

      if (
        !Number.isFinite(parsedLng) ||
        parsedLng < -180 ||
        parsedLng > 180
      ) {
        return NextResponse.json(
          { error: 'Longitude must be between -180 and 180.' },
          { status: 400 }
        );
      }

      updates.longitude = parsedLng;
    }

    if (location !== undefined && typeof location === 'string') {
      updates.location = location.trim();
    }

    if (contactphone !== undefined) {
      updates.contactphone = contactphone
        ? String(contactphone).trim()
        : null;
    }

    if (contactemail !== undefined) {
      updates.contactemail = contactemail
        ? String(contactemail).trim()
        : null;
    }

    if (coverimageurl !== undefined) {
      updates.coverimageurl = coverimageurl
        ? String(coverimageurl).trim()
        : null;
    }

    if (profileimageurl !== undefined) {
      updates.profileimageurl = profileimageurl
        ? String(profileimageurl).trim()
        : null;
    }

    if (openinghours !== undefined) {
      updates.openinghours = openinghours;
    }

    if (entrancefee !== undefined) {
      updates.entrancefee = entrancefee;
    }

    if (cottagefee !== undefined) {
      updates.cottagefee = cottagefee;
    }

    if (rules !== undefined) {
      updates.rules = rules;
    }

    if (images !== undefined) {
      updates.images = images;
    }

    if (Object.keys(updates).length <= 1) {
      return NextResponse.json(
        { error: 'No valid fields provided to update.' },
        { status: 400 }
      );
    }

    const { data, error } = await (auth.adminClient.from('beaches') as any)
      .update(updates)
      .eq('id', id)
      .select('*')
      .maybeSingle();

    if (error) throw error;

    if (!data) {
      return NextResponse.json(
        { error: 'Beach listing not found.' },
        { status: 404 }
      );
    }

    // Synchronize pending tour and coordinate requests
    // when an administrator directly updates beach information.
    try {
      if (virtualtoururl !== undefined && updates.virtualtoururl) {
        const pendingTour = await getTourRequestForBeach(id);

        if (pendingTour && pendingTour.status === 'review') {
          await approveTourRequest({
            beachId: id,
            reviewerId: auth.user.id,
            overrideTourUrl: updates.virtualtoururl,
          });
        }
      }

      if (latitude !== undefined && longitude !== undefined) {
        const pendingCoord = await getCoordinateRequestForBeach(id);

        if (pendingCoord && pendingCoord.status === 'pending') {
          await approveCoordinateRequest({
            beachId: id,
            reviewerId: auth.user.id,
          });

          // Re-apply the administrator's exact coordinates
          // in case they differ from the submitted request.
          await (auth.adminClient.from('beaches') as any)
            .update({
              latitude: updates.latitude,
              longitude: updates.longitude,
              ...(updates.location
                ? { location: updates.location }
                : {}),
            })
            .eq('id', id);
        }
      }
    } catch (syncError) {
      console.error(
        'Failed to synchronize beach requests:',
        syncError
      );
    }

    // Record the successful beach update in the system audit logs.
    await tryWriteSystemAuditEvent(auth.adminClient, {
      actorId: auth.user.id,
      actorName: auth.user.email || 'Administrator',
      actorRole: 'admin',
      targetId: id,
      targetName: data.name,
      targetRole: 'beach_listing',
      action: 'beach_listing_updated',
      description: 'Administrator updated a beach listing.',
      module: 'beach_management',
      result: 'success',
    });

    invalidateBeachesCache();

    return NextResponse.json({
      success: true,
      beach: data,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : 'Failed to update beach listing.';

    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const auth = await authorizeRoles(['admin']);

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.message },
        { status: auth.status }
      );
    }

    const body = await request.json().catch(() => ({}));
    const id = body?.id || request.nextUrl.searchParams.get('id');

    if (typeof id !== 'string' || !id.trim()) {
      return NextResponse.json(
        { error: 'A beach ID is required.' },
        { status: 400 }
      );
    }

    const adminClient = auth.adminClient;

    // 1. Fetch beach details to identify the associated beach owner.
    const { data: beach, error: fetchError } =
      await (adminClient.from('beaches') as any)
        .select('id, name, ownerid, contactemail')
        .eq('id', id)
        .maybeSingle();

    if (fetchError) throw fetchError;

    if (!beach) {
      return NextResponse.json(
        { error: 'Beach listing not found.' },
        { status: 404 }
      );
    }

    let ownerId: string | null = beach.ownerid || null;

    // 2. Find the owner through the registered contact email if needed.
    if (!ownerId && beach.contactemail) {
      const { data: ownerProfile } =
        await (adminClient.from('profiles') as any)
          .select('id, role')
          .ilike('email', beach.contactemail.trim())
          .maybeSingle();

      if (
        ownerProfile?.id &&
        (
          ownerProfile.role === 'beach_owner' ||
          ownerProfile.role === 'beach_manager'
        )
      ) {
        ownerId = ownerProfile.id;
      }
    }

    // 3. Fallback: find the owner through the owner application.
    if (!ownerId && beach.name) {
      const { data: appMatch } =
        await (adminClient.from('ownerapplications') as any)
          .select('applicantuserid, applicantemail')
          .ilike('beachname', beach.name.trim())
          .maybeSingle();

      if (appMatch?.applicantuserid) {
        ownerId = appMatch.applicantuserid;
      } else if (appMatch?.applicantemail) {
        const { data: ownerProfile } =
          await (adminClient.from('profiles') as any)
            .select('id, role')
            .ilike('email', appMatch.applicantemail.trim())
            .maybeSingle();

        if (
          ownerProfile?.id &&
          (
            ownerProfile.role === 'beach_owner' ||
            ownerProfile.role === 'beach_manager'
          )
        ) {
          ownerId = ownerProfile.id;
        }
      }
    }

    // 4. Clean up child records referencing this beach
    // so foreign keys do not block the deletion.
    const childTables = [
      'reviewreports',
      'beachreviews',
      'beachactivities',
      'facilities',
      'externallinks',
      'cottages',
      'beachposts',
      'tourrequests',
      'coordinaterequests',
    ] as const;

    await Promise.allSettled(
      childTables.map((table) =>
        (adminClient.from(table) as any)
          .delete()
          .eq('beachid', id)
      )
    );

    // 5. Delete the beach record itself.
    const { error: deleteBeachError } =
      await (adminClient.from('beaches') as any)
        .delete()
        .eq('id', id);

    if (deleteBeachError) throw deleteBeachError;

    // 6. Delete the associated beach owner account and application.
    let ownerDeleted = false;

    if (ownerId && ownerId !== auth.user.id) {
      // Unlink other beaches and applications before deleting the user.
      await Promise.allSettled([
        (adminClient.from('beaches') as any)
          .update({ ownerid: null })
          .eq('ownerid', ownerId),

        (adminClient.from('ownerapplications') as any)
          .delete()
          .eq('applicantuserid', ownerId),
      ]);

      const { error: deleteAuthError } =
        await adminClient.auth.admin.deleteUser(ownerId);

      if (!deleteAuthError) {
        ownerDeleted = true;
      } else {
        console.error(
          'Failed to delete associated owner authentication account:',
          deleteAuthError
        );
      }

      await (adminClient.from('profiles') as any)
        .delete()
        .eq('id', ownerId);
    }

    // Remove any remaining applications associated with this beach.
    if (beach.name) {
      await (adminClient.from('ownerapplications') as any)
        .delete()
        .ilike('beachname', beach.name.trim());
    }

    invalidateBeachesCache();
    revalidatePath('/', 'layout');

    // Record the successful beach deletion in the system audit logs.
    await tryWriteSystemAuditEvent(adminClient, {
      actorId: auth.user.id,
      actorName: auth.user.email || 'Administrator',
      actorRole: 'admin',
      targetId: id,
      targetName: beach.name,
      targetRole: 'beach_listing',
      action: 'beach_listing_deleted',
      description: 'Administrator deleted a beach listing.',
      module: 'beach_management',
      result: 'success',
    });

    return NextResponse.json({
      success: true,
      ownerDeleted,
      message: ownerDeleted
        ? 'Beach listing and beach owner account deleted.'
        : 'Beach listing deleted.',
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : 'Failed to delete beach listing.';

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
