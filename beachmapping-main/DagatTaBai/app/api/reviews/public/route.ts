import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { maskReviewerName } from '@/lib/utils/mask-reviewer-name';

interface PlatformReviewRow {
  id: string;
  rating: number;
  comment: string;
  createdat: string;
  profiles: { fullname: string | null; profileimageurl: string | null; role: string | null } | null;
}

const MAX_REVIEWS = 100;

export async function GET() {
  try {
    const supabase = createAdminClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase.from('platformreviews') as any)
      .select('id, userid, rating, comment, createdat, profiles:profiles!platform_reviews_user_id_fkey(fullname, profileimageurl, role)')
      .not('userid', 'is', null)
      .order('createdat', { ascending: false })
      .limit(MAX_REVIEWS);

    if (error) throw error;

    const reviews = ((data || []) as PlatformReviewRow[])
      .filter((review) => review.profiles && review.profiles.fullname && review.profiles.fullname.trim() !== '')
      .map((review) => {
        const profile = review.profiles;
        return {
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
        };
      });

    return NextResponse.json(reviews, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not load reviews.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
