import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { getCurrentSession } from '@/lib/db/auth';
import { maskReviewerName } from '@/lib/utils/mask-reviewer-name';

interface PlatformReviewRow {
  id: string;
  rating: number;
  comment: string;
  createdat: string;
  profiles: { fullname: string | null; profileimageurl: string | null; role: string | null } | null;
}

export async function GET() {
  try {
    const supabase = createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.from('platformreviews') as any)
      .select('id, rating, comment, createdat, userid, profiles:profiles!platform_reviews_user_id_fkey(id, fullname, profileimageurl, role)')
      .not('userid', 'is', null)
      .order('createdat', { ascending: false })
      .limit(100);
    if (error) throw error;

    const validReviews = ((data || []) as PlatformReviewRow[]).filter(
      (review) => review.profiles && review.profiles.fullname && review.profiles.fullname.trim() !== ''
    );

    return NextResponse.json(validReviews.map((review) => ({
      id: review.id,
      user_name: maskReviewerName(review.profiles?.fullname),
      profileimageurl: review.profiles?.profileimageurl || null,
      user_role: review.profiles?.role || 'user',
      rating: Number(review.rating),
      comment: review.comment,
      createdat: review.createdat,
    })), { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not load platform feedback.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentSession();
    if (!user) return NextResponse.json({ error: 'Sign in to leave platform feedback.' }, { status: 401 });

    const body = await request.json();
    const rating = Number(body.rating);
    const comment = typeof body.comment === 'string' ? body.comment.trim() : '';
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: 'Choose a rating from 1 to 5.' }, { status: 400 });
    }
    if (comment.length < 5 || comment.length > 2000) {
      return NextResponse.json({ error: 'Feedback must be 5 to 2,000 characters.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.from('platformreviews') as any)
      .insert({ userid: user.id, rating, comment })
      .select('id, rating, comment, createdat')
      .single();
    if (error) throw error;
    return NextResponse.json({
      ...data,
      user_name: maskReviewerName(user.fullname),
      profileimageurl: user.profileimageurl || null,
      user_role: user.role,
    }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not save platform feedback.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}