import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { maskReviewerName } from '@/lib/utils/mask-reviewer-name';

const MAX_REVIEWS = 100;

export async function GET() {
  try {
    const supabase = createAdminClient();

    const [beachReviewsRes, platformReviewsRes] = await Promise.all([
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase.from('beachreviews') as any)
        .select('id, beachid, userid, rating, comment, createdat, profiles:userid(fullname, profileimageurl, role), beaches:beachid(name, slug)')
        .order('createdat', { ascending: false })
        .limit(MAX_REVIEWS),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase.from('platformreviews') as any)
        .select('id, userid, rating, comment, createdat, profiles:profiles!platform_reviews_user_id_fkey(fullname, profileimageurl, role)')
        .not('userid', 'is', null)
        .order('createdat', { ascending: false })
        .limit(MAX_REVIEWS),
    ]);

    if (beachReviewsRes.error) throw beachReviewsRes.error;
    if (platformReviewsRes.error) throw platformReviewsRes.error;

    const reviews: Record<string, unknown>[] = [];

    for (const review of beachReviewsRes.data || []) {
      const profile = review.profiles;
      reviews.push({
        id: `beach:${review.id}`,
        review_type: 'beach',
        beachid: review.beachid,
        beachname: review.beaches?.name || 'Beach',
        beach_slug: review.beaches?.slug || null,
        user_name: maskReviewerName(profile?.fullname),
        profileimageurl: profile?.profileimageurl || null,
        user_role: profile?.role || 'user',
        rating: Number(review.rating) || 5,
        comment: review.comment || '',
        createdat: review.createdat,
      });
    }

    for (const review of platformReviewsRes.data || []) {
      const profile = review.profiles;
      reviews.push({
        id: `platform:${review.id}`,
        review_type: 'platform',
        beachid: null,
        beachname: 'Dagat Ta Bai',
        beach_slug: null,
        user_name: maskReviewerName(profile?.fullname),
        profileimageurl: profile?.profileimageurl || null,
        user_role: profile?.role || 'user',
        rating: Number(review.rating) || 5,
        comment: review.comment || '',
        createdat: review.createdat,
      });
    }

    reviews.sort(
      (left, right) => Date.parse(String(right.createdat)) - Date.parse(String(left.createdat))
    );

    return NextResponse.json(reviews.slice(0, MAX_REVIEWS), {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not load reviews.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
