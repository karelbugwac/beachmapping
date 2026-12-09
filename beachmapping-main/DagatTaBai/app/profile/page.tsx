'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  User,
  Mail,
  Palette,
  Star,
  MessageSquare,
  Loader2,
  LogOut,
  MapPin,
  Camera,
  Trash2,
  Sun,
  Moon,
  Check,
  Trash,
  X,
  AlertCircle,
  Clock,
  FileText,
  Shield,
  MessageCircle,
  Leaf,
} from 'lucide-react';
import { useTheme } from '@/components/themeprovider';
import { showToast } from '@/components/ui/feedback-toasts';
import { signOutAndClearClientState } from '@/lib/client/logout';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { createClient } from '@/lib/supabase/client';
import { formatImageSize } from '@/lib/utils/image-upload-config';
import { prepareImageForUpload } from '@/lib/utils/image-compression';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';
import { validateImageFile } from '@/lib/utils/image-validation';
import { filterFullNameInput, validateFullName } from '@/lib/validation/fullName';
import { notifyRealtimeSync, useRealtimeSync } from '@/lib/realtime-sync';

interface DeletionRequestState {
  status: 'pending';
  requestedAt: string;
  scheduledFor: string | null;
  daysRemaining: number | null;
  reason: string | null;
}

interface ProfileData {
  id: string;
  name: string;
  email: string;
  role: 'user' | 'beach_owner' | 'beach_manager' | 'admin';
  picture?: string | null;
  location?: string | null;
  createdat?: string;
}

interface UserReview {
  id: string;
  beachid: string;
  beachname?: string;
  beach_slug?: string;
  review_type?: 'beach' | 'platform';
  rating: number;
  comment: string;
  createdat: string;
}

const AVATAR_PREVIEW_SIZE = 192;

const profileCategories = [
  {
    id: 'personal',
    label: 'Account Settings',
    icon: User,
  },
  {
    id: 'appearance',
    label: 'Preferences',
    icon: Palette,
  },
  {
    id: 'reviews',
    label: 'My Reviews',
    icon: MessageSquare,
  },
  {
    id: 'rate',
    label: 'Rate Us',
    icon: Star,
  },
  {
    id: 'legal',
    label: 'Legal',
    icon: FileText,
  },
  {
    id: 'contact',
    label: 'Contact Us',
    icon: MessageCircle,
  },
] as const;

const PLATFORM_RATING_LABELS: Record<number, string> = {
  1: 'Needs Improvement',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

export default function ProfilePage() {
  const router = useRouter();
  const { theme, setTheme } = useTheme();

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<ProfileData | null>(null);

  const [activeCategory, setActiveCategory] = useState<'personal' | 'appearance' | 'reviews' | 'rate' | 'legal' | 'contact' | null>(null);

  const [platformRating, setPlatformRating] = useState<number>(5);
  const [platformHoverRating, setPlatformHoverRating] = useState<number | null>(null);
  const [platformComment, setPlatformComment] = useState('');
  const [submittingPlatformRating, setSubmittingPlatformRating] = useState(false);

  const [name, setName] = useState('');
  const [nameInputError, setNameInputError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [profileSaveState, setProfileSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const savedProfileRef = useRef<{ name: string; location: string } | null>(null);
  const locationLookupStartedRef = useRef(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);
  const [avatarDraft, setAvatarDraft] = useState<string | null>(null);
  const [avatarDraftFile, setAvatarDraftFile] = useState<File | null>(null);
  const [avatarZoom, setAvatarZoom] = useState(1);
  const [avatarOffsetX, setAvatarOffsetX] = useState(0);
  const [avatarOffsetY, setAvatarOffsetY] = useState(0);
  const [avatarImageSize, setAvatarImageSize] = useState<{ width: number; height: number } | null>(null);
  const avatarPreviewImageRef = useRef<HTMLImageElement>(null);
  const avatarDragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);

  const [userLocation, setUserLocation] = useState('');

  const [reviews, setReviews] = useState<UserReview[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const showProfileSkeleton = useDelayedLoading(loading, 300);
  const showReviewsSkeleton = useDelayedLoading(reviewsLoading, 300);

  const [isSendingReset, setIsSendingReset] = useState(false);
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [deletionRequest, setDeletionRequest] = useState<DeletionRequestState | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);
  const [submittingDeletion, setSubmittingDeletion] = useState(false);
  const [cancellingDeletion, setCancellingDeletion] = useState(false);

  const handleSubmitDeletionRequest = async () => {
    if (!deleteAcknowledged || submittingDeletion) return;
    setSubmittingDeletion(true);
    try {
      const response = await fetch('/api/profile/deletion-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: deleteReason.trim() }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Could not submit your account deletion request.');
      }
      setDeletionRequest(result.deletionRequest || null);
      setDeleteModalOpen(false);
      setDeleteReason('');
      setDeleteAcknowledged(false);
      window.dispatchEvent(new Event('dtb_notifications_updated'));
      notifyRealtimeSync('users');
      showToast(
        result.message || 'Your account deletion request is now on process for 7 days.',
        'success'
      );
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : 'Could not submit your account deletion request.',
        'error'
      );
    } finally {
      setSubmittingDeletion(false);
    }
  };

  const handleCancelDeletionRequest = async () => {
    if (cancellingDeletion) return;
    const confirmed = await confirmAction({
      title: 'Cancel account deletion request',
      message: 'Your account will remain active and the pending 7-day deletion request will be removed.',
      confirmLabel: 'Keep my account',
    });
    if (!confirmed) return;

    setCancellingDeletion(true);
    try {
      const response = await fetch('/api/profile/deletion-request', {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || 'Could not cancel your account deletion request.');
      }
      setDeletionRequest(null);
      window.dispatchEvent(new Event('dtb_notifications_updated'));
      notifyRealtimeSync('users');
      showToast(result.message || 'Account deletion request cancelled.', 'success');
    } catch (error: unknown) {
      showToast(
        error instanceof Error ? error.message : 'Could not cancel your account deletion request.',
        'error'
      );
    } finally {
      setCancellingDeletion(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    async function loadUser() {
      try {
        const res = await fetch('/api/auth/session', { cache: 'no-store' });
        const data = await res.json();

        if (res.ok && data.user && isMounted) {
          const profileUser: ProfileData = {
            id: data.user.id,
            name: data.user.fullname || data.user.email?.split('@')[0] || 'User',
            email: data.user.email || '',
            role: data.user.role || 'user',
            picture: data.user.profileimageurl || null,
            location: data.user.location || '',
            createdat: data.user.createdat,
          };
          savedProfileRef.current = { name: profileUser.name, location: profileUser.location || '' };
          setUser(profileUser);
          setName(profileUser.name);
          setEmail(profileUser.email);
          setUserLocation(profileUser.location || '');
          setDeletionRequest(data.user.deletionRequest || null);
          return;
        }

        // Direct fallback to browser Supabase client
        const { createClient } = await import('@/lib/supabase/client');
        const supabase = createClient();
        const { data: sessionData } = await supabase.auth.getSession();
        const sbUser = sessionData?.session?.user;

        if (sbUser && isMounted) {
          const fallbackUser: ProfileData = {
            id: sbUser.id,
            name:
              sbUser.user_metadata?.full_name ||
              sbUser.user_metadata?.name ||
              sbUser.email?.split('@')[0] ||
              'User',
            email: sbUser.email || '',
            role: 'user',
            picture:
              sbUser.user_metadata?.profile_image_url ||
              sbUser.user_metadata?.avatar_url ||
              sbUser.user_metadata?.picture ||
              null,
            location: typeof sbUser.user_metadata?.location === 'string' ? sbUser.user_metadata.location : '',
            createdat: sbUser.created_at,
          };
          savedProfileRef.current = { name: fallbackUser.name, location: fallbackUser.location || '' };
          setUser(fallbackUser);
          setName(fallbackUser.name);
          setEmail(fallbackUser.email);
          setUserLocation(fallbackUser.location || '');
          return;
        }

        const { data: sbData } = await supabase.auth.getUser();
        if (sbData.user && isMounted) {
          const fallbackUser: ProfileData = {
            id: sbData.user.id,
            name:
              sbData.user.user_metadata?.full_name ||
              sbData.user.user_metadata?.name ||
              sbData.user.email?.split('@')[0] ||
              'User',
            email: sbData.user.email || '',
            role: 'user',
            picture:
              sbData.user.user_metadata?.profile_image_url ||
              sbData.user.user_metadata?.avatar_url ||
              sbData.user.user_metadata?.picture ||
              null,
            location: typeof sbData.user.user_metadata?.location === 'string' ? sbData.user.user_metadata.location : '',
            createdat: sbData.user.created_at,
          };
          savedProfileRef.current = { name: fallbackUser.name, location: fallbackUser.location || '' };
          setUser(fallbackUser);
          setName(fallbackUser.name);
          setEmail(fallbackUser.email);
          setUserLocation(fallbackUser.location || '');
          return;
        }

        if (isMounted) {
          router.push('/login?redirect=/profile');
        }
      } catch (err) {
        console.error('Failed to load profile:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadUser();

    return () => {
      isMounted = false;
    };
  }, [router]);

  const syncDeletionRequestStatus = React.useCallback(async () => {
    try {
      const response = await fetch('/api/profile/deletion-request', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      setDeletionRequest(data?.deletionRequest || null);
    } catch {
      // Non-blocking background sync
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    fetch('/api/profile/deletion-request', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Object.prototype.hasOwnProperty.call(data, 'deletionRequest')) {
          setDeletionRequest(data.deletionRequest || null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  useRealtimeSync(
    () => {
      void syncDeletionRequestStatus();
    },
    { enabled: Boolean(user?.id), debounceMs: 500 }
  );

  useEffect(() => {
    if (
      !user ||
      user.location ||
      userLocation.trim() ||
      locationLookupStartedRef.current ||
      !navigator.geolocation
    ) {
      return;
    }

    let isMounted = true;
    locationLookupStartedRef.current = true;
    setIsFetchingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${coords.latitude}&lon=${coords.longitude}&format=json`
          );
          if (!response.ok) throw new Error(`Location lookup failed (${response.status}).`);
          const result = await response.json();
          const address = result.address || {};
          const town =
            address.town ||
            address.municipality ||
            address.city ||
            address.village ||
            address.county;
          const region = address.state || address.region;
          const detectedLocation = [town, region].filter(Boolean).join(', ');
          if (isMounted && detectedLocation) setUserLocation(detectedLocation);
        } catch (error: unknown) {
          console.error('Could not detect profile location:', error);
        } finally {
          if (isMounted) setIsFetchingLocation(false);
        }
      },
      () => {
        if (isMounted) setIsFetchingLocation(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );

    return () => {
      isMounted = false;
    };
  }, [user, userLocation]);

  useEffect(() => {
    if (!user || !savedProfileRef.current) return;

    const nameValidation = validateFullName(name);
    if (!nameValidation.ok || nameInputError) return;

    const pendingProfile = { name: nameValidation.value, location: userLocation.trim() };
    if (
      (pendingProfile.name === savedProfileRef.current.name &&
        pendingProfile.location === savedProfileRef.current.location)
    ) {
      return;
    }

    const timer = window.setTimeout(async () => {
      setProfileSaveState('saving');
      try {
        const response = await fetch('/api/auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullname: pendingProfile.name,
            location: pendingProfile.location,
          }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.user) {
          throw new Error(data?.error || `Could not save your profile (HTTP ${response.status}).`);
        }

        savedProfileRef.current = pendingProfile;
        setUser((previous) =>
          previous
            ? { ...previous, name: data.user.fullname, location: data.user.location || '' }
            : null
        );
        window.dispatchEvent(
          new CustomEvent('dtb_user_updated', {
            detail: { fullname: data.user.fullname },
          })
        );
        notifyRealtimeSync('users');
        setProfileSaveState('saved');
      } catch (error: unknown) {
        setProfileSaveState('error');
        showToast(error instanceof Error ? error.message : 'Could not save your profile.', 'error');
      }
    }, 650);

    return () => window.clearTimeout(timer);
  }, [name, nameInputError, user, userLocation]);

  const fetchUserReviews = (silent = false) => {
    if (!user?.id) return;
    if (!silent) setReviewsLoading(true);
    fetch(`/api/profile/reviews?userId=${encodeURIComponent(user.id)}`, { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load your reviews.');
        return result;
      })
      .then((result: unknown) => {
        if (Array.isArray(result)) setReviews(result as UserReview[]);
      })
      .catch((error: unknown) => {
        if (!silent) {
          setReviews([]);
          showToast(error instanceof Error ? error.message : 'Could not load your reviews.', 'error');
        }
      })
      .finally(() => {
        if (!silent) setReviewsLoading(false);
      });
  };

  useEffect(() => {
    if (activeCategory !== 'reviews' || !user?.id) return;
    fetchUserReviews(false);
  }, [activeCategory, user?.id]);

  useRealtimeSync(() => {
    if (activeCategory === 'reviews' && user?.id) {
      fetchUserReviews(true);
    }
  });

  const handleDeleteReview = async (reviewId: string) => {
    if (!await confirmAction({ title: 'Delete Review', message: 'Are you sure you want to delete this review?' })) return;
    try {
      const response = await fetch(`/api/profile/reviews?id=${encodeURIComponent(reviewId)}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Failed to delete review.');
      }
      setReviews((previous) => previous.filter((review) => review.id !== reviewId));
      notifyRealtimeSync('reviews');
      showToast('Review deleted.', 'destructive');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to delete review.', 'error');
    }
  };

  // Select a photo first; it is only applied after the user confirms the crop.
  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      await validateImageFile(file, 'profile');
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') resolve(reader.result);
          else reject(new Error('Could not read the selected image.'));
        };
        reader.onerror = () => reject(reader.error || new Error('Could not read the selected image.'));
        reader.readAsDataURL(file);
      });
      setAvatarDraft(base64Data);
      setAvatarDraftFile(file);
      setAvatarImageSize(null);
      setAvatarZoom(1);
      setAvatarOffsetX(0);
      setAvatarOffsetY(0);
      setAvatarEditorOpen(true);
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Could not read the selected photo.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleApplyAvatar = async () => {
    if (!avatarDraft || !avatarDraftFile || !user) return;
    setAvatarUploading(true);
    try {
      const prepared = await prepareImageForUpload(
        avatarDraftFile,
        'profile',
        {
          zoom: avatarZoom,
          offsetX: avatarOffsetX,
          offsetY: avatarOffsetY,
        }
      );
      const supabase = createClient();
      const extension = prepared.file.type === 'image/webp' ? 'webp' : 'jpg';
      const storagePath = `${user.id}/avatar.${extension}`;
      const { error: uploadError } = await supabase.storage.from('avatars').upload(
        storagePath,
        prepared.file,
        {
          cacheControl: '3600',
          contentType: prepared.file.type,
          upsert: true,
        }
      );
      if (uploadError) throw uploadError;

      const profileImageUrl = `${supabase.storage.from('avatars').getPublicUrl(storagePath).data.publicUrl}?v=${Date.now()}`;
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileimageurl: profileImageUrl }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (user.picture !== profileImageUrl) {
          const { error: cleanupError } = await supabase.storage.from('avatars').remove([storagePath]);
          if (cleanupError) {
            console.error('Failed to clean up an avatar after profile update failed:', cleanupError);
          }
        }
        throw new Error(data?.error || `Could not save your photo (HTTP ${res.status}).`);
      }
      if (!data?.user) throw new Error('The server did not confirm the photo update.');

      setUser((prev) => (prev ? { ...prev, picture: data.user.profileimageurl } : null));
      const oldAvatarPaths = ['webp', 'jpg']
        .map((suffix) => `${user.id}/avatar.${suffix}`)
        .filter((path) => path !== storagePath);
      const { error: cleanupError } = await supabase.storage.from('avatars').remove(oldAvatarPaths);
      if (cleanupError) {
        console.error('Failed to remove a replaced avatar file:', cleanupError);
        showToast('Profile photo updated, but the previous file could not be removed.', 'error');
      } else {
        showToast(
          `Profile photo updated (${formatImageSize(prepared.originalSize)} → ${formatImageSize(prepared.compressedSize)}).`,
          'success'
        );
      }
      window.dispatchEvent(
        new CustomEvent('dtb_user_updated', {
          detail: { profileimageurl: data.user.profileimageurl },
        })
      );
      setAvatarEditorOpen(false);
      setAvatarDraft(null);
      setAvatarDraftFile(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not update your photo.', 'error');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.picture) return;
    setAvatarUploading(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileimageurl: null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || `Could not remove your photo (HTTP ${res.status}).`);
      }
      if (!data?.user) throw new Error('The server did not confirm the photo removal.');

      setUser((prev) => (prev ? { ...prev, picture: null } : null));
      const supabase = createClient();
      const { error: storageError } = await supabase.storage
        .from('avatars')
        .remove([`${user.id}/avatar.webp`, `${user.id}/avatar.jpg`]);
      if (storageError) {
        throw new Error(`Profile photo was cleared, but its storage file could not be removed: ${storageError.message}`);
      }
      window.dispatchEvent(
        new CustomEvent('dtb_user_updated', {
          detail: { profileimageurl: null },
        })
      );
      setAvatarEditorOpen(false);
      setAvatarDraft(null);
      setAvatarDraftFile(null);
      showToast('Profile photo removed.', 'destructive');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to remove picture', 'error');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSendPasswordResetEmail = async () => {
    if (!user?.email) {
      showToast('No email address associated with this account.', 'error');
      return;
    }

    setIsSendingReset(true);
    try {
      const { createClient } = await import('@/lib/supabase/client');
      const supabase = createClient();
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${origin}/reset-password`,
      });

      if (error) throw error;

      showToast('Password reset link sent to your email! Please check your inbox.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Could not send password reset email.', 'error');
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleSubmitPlatformRating = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmittingPlatformRating(true);
    try {
      const response = await fetch('/api/platform-feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating: platformRating, comment: platformComment }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || 'Could not submit your rating.');
      }
      setPlatformComment('');
      setPlatformRating(5);
      notifyRealtimeSync('feedback');
      showToast('Thank you for rating Dagat Ta Bai!', 'success');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Could not submit your rating.', 'error');
    } finally {
      setSubmittingPlatformRating(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    const confirmed = await confirmAction({
      title: 'Log out',
      message: 'Are you sure you want to log out of your account on this device?',
      confirmLabel: 'Log out',
      cancelLabel: 'Cancel',
      danger: true,
    });
    if (!confirmed) return;

    setSigningOut(true);
    try {
      await signOutAndClearClientState(user?.id);
    } catch (error: unknown) {
      console.error('Sign-out cleanup did not complete:', error);
    } finally {
      window.location.replace('/login');
    }
  };

  if (loading) {
    if (!showProfileSkeleton) {
      return <div className="min-h-[70vh] bg-[var(--color-bg)]" aria-hidden="true" />;
    }
    return (
      <div className="min-h-[calc(100dvh-var(--navbar-height))] bg-[var(--color-bg)] px-4 py-10 sm:px-6 lg:px-8" aria-busy="true" aria-label="Loading profile">
        <div className="mx-auto max-w-2xl space-y-8 pt-4">
          <div className="flex flex-col items-center gap-3">
            <div className="skeleton h-24 w-24 sm:h-28 sm:w-28 !rounded-full" />
            <div className="skeleton h-6 w-48" />
            <div className="skeleton h-4 w-56" />
          </div>
          <div className="space-y-3.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="ui-card container-box flex items-center gap-4">
                <div className="skeleton h-11 w-11 shrink-0 !rounded-2xl" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-4 w-40" />
                  <div className="skeleton h-3.5 w-64 max-w-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="min-h-[calc(100dvh-var(--navbar-height))] bg-[var(--color-bg)] text-[var(--color-text)]">
      <div className="mx-auto w-full min-w-0 max-w-4xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleAvatarFileChange}
          accept="image/png, image/jpeg, image/webp"
          className="hidden"
        />

        {!activeCategory && (
          <div className="text-center space-y-3 pt-4">
            <div className="relative inline-block group">
              <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-[var(--color-surface)] border-4 border-[var(--color-border)] shadow-md flex items-center justify-center text-4xl font-bold text-[var(--color-title)] mx-auto">
                <span>{user.name.charAt(0).toUpperCase()}</span>
                {user.picture && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={user.picture}
                    src={user.picture}
                    alt=""
                    width={112}
                    height={112}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    style={{ aspectRatio: '1 / 1' }}
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setAvatarDraft(null);
                  setAvatarEditorOpen(true);
                }}
                disabled={avatarUploading}
                aria-label="Manage profile photo"
                className="absolute bottom-0 right-0 inline-flex h-10 w-10 items-center justify-center bg-[var(--color-surface)] hover:bg-[var(--color-bg)] text-[var(--color-title)] border border-[var(--color-border)] rounded-full shadow-md transition-transform group-hover:scale-105 cursor-pointer"
              >
                {avatarUploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Camera className="w-4 h-4" />
                )}
              </button>
            </div>

            <div>
              <h1 className="ui-section-title">
                {user.name}
              </h1>
              <p className="break-all text-[length:var(--font-card-body)] text-[var(--color-text-secondary)] mt-0.5">
                {user.email}
              </p>
            </div>
          </div>
        )}

        {deletionRequest && (
          <div
            role="status"
            className="mx-auto max-w-full sm:max-w-2xl rounded-2xl border border-amber-300/80 bg-amber-50/90 dark:border-amber-700/60 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <Clock className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
                  Account deletion request is on process
                </p>
                <p className="mt-0.5 text-xs text-amber-900/85 dark:text-amber-200/90">
                  {deletionRequest.daysRemaining !== null
                    ? `${deletionRequest.daysRemaining} ${deletionRequest.daysRemaining === 1 ? 'day' : 'days'} remaining`
                    : '7-day processing period'}
                  {deletionRequest.scheduledFor
                    ? ` · Scheduled for ${new Date(deletionRequest.scheduledFor).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
                    : ''}
                  . You can cancel anytime before then.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={cancellingDeletion}
              onClick={() => void handleCancelDeletionRequest()}
              className="btn-secondary shrink-0 !min-h-10 text-xs disabled:opacity-50"
            >
              {cancellingDeletion ? 'Cancelling...' : 'Cancel Request'}
            </button>
          </div>
        )}

        {activeCategory ? (
          <div className="mx-auto max-w-full sm:max-w-2xl flex items-center gap-3 pt-2 pb-3 border-b border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              aria-label="Back to profile settings"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-bg)] text-[var(--color-title)] transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h2 className="ui-card-title">
              {profileCategories.find((category) => category.id === activeCategory)?.label}
            </h2>
          </div>
        ) : (
          <nav aria-label="Profile settings" className="mx-auto max-w-full sm:max-w-2xl space-y-3 pt-3">
            {profileCategories.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveCategory(id)}
                className="ui-card group flex w-full min-h-14 items-center justify-between gap-3 sm:gap-4 px-4 py-3.5 sm:px-5 sm:py-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--field-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
              >
                <span className="flex min-w-0 items-center gap-3.5">
                  <Icon className="h-5 w-5 shrink-0 text-[var(--color-title)]" aria-hidden="true" />
                  <span className="block truncate ui-card-title">
                    {label}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-text-secondary)] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[var(--color-title)]" />
              </button>
            ))}
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="ui-card group flex w-full min-h-14 items-center justify-between gap-3 sm:gap-4 px-4 py-3.5 sm:px-5 sm:py-4 text-left border-[var(--color-danger-border)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--color-danger-bg)] hover:border-[var(--color-danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-danger)] disabled:cursor-wait disabled:opacity-60 cursor-pointer"
            >
              <span className="flex min-w-0 items-center gap-3.5">
                {signingOut ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[var(--color-danger)]" aria-hidden="true" />
                ) : (
                  <LogOut className="h-5 w-5 shrink-0 text-[var(--color-danger)]" aria-hidden="true" />
                )}
                <span className="block truncate ui-card-title !text-[var(--color-danger)]">
                  {signingOut ? 'Logging out...' : 'Log Out'}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--color-danger)] opacity-75 transition-transform duration-200 group-hover:translate-x-1 group-hover:opacity-100" />
            </button>
          </nav>
        )}

        <div className="pt-2 pb-12 mx-auto max-w-full sm:max-w-2xl">
          {activeCategory === 'personal' && (
            <div id="personal-settings" role="tabpanel" aria-labelledby="personal-tab" className="space-y-8">
              <div className="border-b border-[var(--color-border)] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="ui-card-title">
                    Basic Info
                  </h2>
                  <p className="ui-card-body text-[var(--color-text-secondary)] mt-0.5">
                    Manage your personal details and public profile display on Dagat Ta Bai.
                  </p>
                </div>

                <div aria-live="polite" className="text-[length:var(--font-label)] font-medium shrink-0">
                  {profileSaveState === 'saving' && (
                    <span className="inline-flex items-center gap-1.5 text-[var(--color-title)] bg-[var(--color-surface)] border border-[var(--color-border)] px-3 py-1 rounded-full">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Saving...
                    </span>
                  )}
                  {profileSaveState === 'saved' && (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1 rounded-full">
                      <Check className="w-3.5 h-3.5" />
                      Changes saved
                    </span>
                  )}
                  {profileSaveState === 'error' && (
                    <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3 py-1 rounded-full">
                      Could not save
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profile-overview-full-name" className="ui-label block mb-1.5">
                      Display Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[var(--field-placeholder)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="profile-overview-full-name"
                        type="text"
                        required
                        maxLength={80}
                        autoComplete="name"
                        inputMode="text"
                        value={name}
                        onChange={(e) => {
                          const rawValue = e.target.value;
                          const validation = validateFullName(rawValue);
                          setName(filterFullNameInput(rawValue));
                          setNameInputError(validation.error);
                          setProfileSaveState('idle');
                        }}
                        onBlur={() => {
                          const validation = validateFullName(name);
                          if (!nameInputError) setNameInputError(validation.error);
                          if (validation.ok && !nameInputError) setName(validation.value);
                        }}
                        aria-invalid={Boolean(nameInputError || !validateFullName(name).ok)}
                        aria-describedby={
                          nameInputError || !validateFullName(name).ok
                            ? 'profile-overview-name-error'
                            : undefined
                        }
                        className={`ui-field !pl-10 ${
                          nameInputError || !validateFullName(name).ok
                            ? '!border-rose-600'
                            : ''
                        }`}
                        placeholder="Your display name"
                      />
                    </div>
                    {(nameInputError || validateFullName(name).error) && (
                      <p
                        id="profile-overview-name-error"
                        role="alert"
                        className="mt-1 flex items-center gap-1 ui-error text-rose-700 dark:text-rose-400"
                      >
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {nameInputError || validateFullName(name).error}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="profile-overview-location" className="ui-label block mb-1.5">
                      Location
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-[var(--field-placeholder)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="profile-overview-location"
                        type="text"
                        maxLength={160}
                        value={userLocation}
                        onChange={(e) => {
                          setUserLocation(e.target.value);
                          setProfileSaveState('idle');
                        }}
                        className="ui-field !pl-10"
                        placeholder={isFetchingLocation ? 'Detecting your location...' : 'Your town or city'}
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="ui-label block mb-1.5">
                    Email Address
                  </label>
                  <div className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-[length:var(--font-card-body)] text-[var(--color-text-secondary)]">
                    <Mail className="h-4 w-4 shrink-0 text-[var(--field-placeholder)]" />
                    <span className="min-w-0 break-all">{email}</span>
                  </div>
                  <p className="text-[length:var(--font-label)] text-[var(--color-text-secondary)] mt-1 pl-1">
                    Email is linked to your authentication provider.
                  </p>
                </div>
              </div>

              {(user.role === 'beach_owner' || user.role === 'beach_manager') && (
                <section className="border-t border-[var(--color-border)] pt-6" aria-label="Account status">
                  <h3 className="ui-card-title">Account Status</h3>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 ui-surface px-4 py-3">
                    <span className="text-[length:var(--font-card-body)] font-medium text-[var(--color-text)]">
                      {user.role === 'beach_owner' ? 'Beach Owner' : 'Beach Manager'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[length:var(--font-card-body)] font-medium text-emerald-700 dark:text-emerald-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      Active &amp; Verified
                    </span>
                  </div>
                </section>
              )}

              <section className="border-t border-[var(--color-border)] pt-6 space-y-3" aria-label="Account security">
                <div>
                  <h3 className="ui-card-title">Account Password</h3>
                  <p className="mt-0.5 ui-card-body text-[var(--color-text-secondary)]">
                    We&apos;ll email you a secure link to choose a new password.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSendPasswordResetEmail}
                  disabled={isSendingReset}
                  className="btn-primary rounded-full w-full sm:w-auto gap-2"
                >
                  {isSendingReset && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Reset Password</span>
                </button>
              </section>

              <section className="border-t border-[var(--color-border)] pt-6 space-y-3" aria-label="Account deletion">
                <div>
                  <h3 className="ui-card-title text-rose-700 dark:text-rose-400">
                    Danger Zone
                  </h3>
                  <p className="mt-0.5 ui-card-body text-[var(--color-text-secondary)]">
                    Request deletion of your Dagat Ta Bai account. Requests are processed over 7 days so you can cancel if you change your mind.
                  </p>
                </div>

                {deletionRequest ? (
                  <div className="rounded-2xl border border-amber-300/80 bg-amber-50/80 dark:border-amber-700/60 dark:bg-amber-950/30 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/60 bg-white/80 dark:bg-neutral-900/60 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        On Process (7-day window)
                      </span>
                      {deletionRequest.daysRemaining !== null && (
                        <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                          {deletionRequest.daysRemaining} {deletionRequest.daysRemaining === 1 ? 'day' : 'days'} left
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
                      Your deletion request was submitted on{' '}
                      <strong>
                        {new Date(deletionRequest.requestedAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </strong>
                      {deletionRequest.scheduledFor && (
                        <>
                          {' '}and is scheduled for{' '}
                          <strong>
                            {new Date(deletionRequest.scheduledFor).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </strong>
                        </>
                      )}
                      . Your request is visible in Admin User Management while being processed.
                    </p>
                    {deletionRequest.reason && (
                      <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
                        Reason: {deletionRequest.reason}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={cancellingDeletion}
                      onClick={() => void handleCancelDeletionRequest()}
                      className="btn-secondary rounded-full w-full sm:w-auto gap-2 disabled:opacity-50"
                    >
                      {cancellingDeletion && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span>{cancellingDeletion ? 'Cancelling...' : 'Cancel Deletion Request'}</span>
                    </button>
                  </div>
                ) : user.role !== 'admin' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteReason('');
                      setDeleteAcknowledged(false);
                      setDeleteModalOpen(true);
                    }}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-rose-700 hover:bg-rose-800 px-5 py-2.5 text-[length:var(--font-button)] font-medium text-white shadow-2xs transition-colors sm:w-auto cursor-pointer"
                  >
                    Request Account Deletion
                  </button>
                ) : null}
              </section>
            </div>
          )}

          {activeCategory === 'appearance' && (
            <div id="appearance-settings" role="tabpanel" aria-labelledby="appearance-tab" className="space-y-6">
              <div className="border-b border-[var(--color-border)] pb-4">
                <h3 className="ui-card-title">Theme Mode</h3>
                <p className="ui-card-body text-[var(--color-text-secondary)] mt-0.5">
                  Choose the visual appearance that feels comfortable for your coastal exploration.
                </p>
              </div>

              <fieldset className="space-y-3">
                <legend className="sr-only">Theme mode</legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    aria-pressed={theme === 'light'}
                    onClick={() => setTheme('light')}
                    className={`flex min-h-11 items-center justify-between p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                      theme === 'light'
                        ? 'border-[var(--field-focus)] bg-[var(--color-surface)] ring-2 ring-[var(--field-focus)]/20 shadow-sm'
                        : 'border-[var(--color-border)] hover:border-[var(--field-focus)]/60 bg-[var(--color-surface)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Sun className="h-5 w-5 shrink-0 text-[var(--color-title)]" aria-hidden="true" />
                      <div className="text-left">
                        <span className="block text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">Light Mode</span>
                        <span className="block text-[length:var(--font-label)] text-[var(--color-text-secondary)]">Crisp coastal daylight</span>
                      </div>
                    </div>
                    {theme === 'light' && (
                      <span className="h-6 w-6 rounded-full bg-[var(--field-focus)] text-white flex items-center justify-center shrink-0">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    aria-pressed={theme === 'dark'}
                    onClick={() => setTheme('dark')}
                    className={`flex min-h-11 items-center justify-between p-4 rounded-2xl border-2 transition-all cursor-pointer ${
                      theme === 'dark'
                        ? 'border-[var(--field-focus)] bg-[var(--color-surface)] ring-2 ring-[var(--field-focus)]/20 shadow-sm'
                        : 'border-[var(--color-border)] hover:border-[var(--field-focus)]/60 bg-[var(--color-surface)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <Moon className="h-5 w-5 shrink-0 text-[var(--color-title)]" aria-hidden="true" />
                      <div className="text-left">
                        <span className="block text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">Dark Mode</span>
                        <span className="block text-[length:var(--font-label)] text-[var(--color-text-secondary)]">Neutral charcoal night view</span>
                      </div>
                    </div>
                    {theme === 'dark' && (
                      <span className="h-6 w-6 rounded-full bg-[var(--field-focus)] text-[#1a1a1a] flex items-center justify-center shrink-0">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                </div>
              </fieldset>
            </div>
          )}

          {activeCategory === 'reviews' && (
            <section id="reviews-settings" className="space-y-5">
              <div className="border-b border-[var(--color-border)] pb-4">
                <h3 className="ui-card-title">My Reviews &amp; Feedback</h3>
                <p className="ui-card-body text-[var(--color-text-secondary)] mt-0.5">
                  Reviews and community feedback submitted under your account.
                </p>
              </div>

              {reviewsLoading ? (
                showReviewsSkeleton ? (
                  <div className="space-y-3 py-2" aria-busy="true" aria-label="Loading reviews">
                    {[0, 1, 2].map((idx) => (
                      <div key={idx} className="ui-card container-box space-y-2.5">
                        <div className="skeleton h-4 w-44" />
                        <div className="skeleton h-3.5 w-28" />
                        <div className="skeleton h-4 w-full" />
                      </div>
                    ))}
                  </div>
                ) : null
              ) : reviews.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                  <MessageSquare className="h-7 w-7 text-[var(--color-title)] opacity-70" aria-hidden="true" />
                  <h4 className="ui-card-title">No reviews yet</h4>
                  <p className="ui-card-body text-[var(--color-text-secondary)] max-w-sm">
                    You haven&apos;t shared any beach reviews or platform feedback yet. Explore beaches and share your experience!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {reviews.map((review) => (
                    <article
                      key={review.id}
                      className="ui-card flex items-start justify-between gap-4 p-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4 className="text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">
                            {review.beachname || 'Beach Resort'}
                          </h4>
                          {review.review_type === 'platform' && (
                            <span className="px-2.5 py-0.5 rounded-full text-[length:var(--font-label)] font-medium bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)]">
                              Platform Feedback
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                          {Array.from({ length: 5 }, (_, index) => (
                            <Star
                              key={index}
                              className={`h-3.5 w-3.5 ${
                                index < review.rating
                                  ? 'fill-[var(--color-gold)] text-[var(--color-gold)]'
                                  : 'text-[var(--color-border)]'
                              }`}
                            />
                          ))}
                          <time className="ml-2 text-[length:var(--font-label)] text-[var(--color-text-secondary)]" dateTime={review.createdat}>
                            {new Date(review.createdat).toLocaleDateString()}
                          </time>
                        </div>
                        <p className="ui-card-body text-[var(--color-text)] pt-1">
                          {review.comment}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteReview(review.id)}
                        aria-label={`Delete review for ${review.beachname || 'beach'}`}
                        className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash className="h-4 w-4" />
                      </button>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeCategory === 'rate' && (
            <section id="rate-us-settings" className="space-y-5">
              <div className="border-b border-[var(--color-border)] pb-4">
                <h3 className="ui-card-title">Rate Dagat Ta Bai</h3>
                <p className="ui-card-body text-[var(--color-text-secondary)] mt-0.5">
                  Share your experience using the Dagat Ta Bai platform.
                </p>
              </div>

              <form onSubmit={handleSubmitPlatformRating} className="ui-card p-4 sm:p-6 space-y-5">
                <fieldset>
                  <div className="flex flex-wrap items-center gap-3 mb-2">
                    <legend className="ui-label">Your rating</legend>
                    <span className="text-[length:var(--font-label)] font-semibold text-[var(--color-title)]">
                      {platformHoverRating ?? platformRating}{' '}
                      {(platformHoverRating ?? platformRating) === 1 ? 'Star' : 'Stars'} &bull;{' '}
                      {PLATFORM_RATING_LABELS[platformHoverRating ?? platformRating]}
                    </span>
                  </div>

                  <div
                    className="flex items-center gap-1.5"
                    role="radiogroup"
                    aria-label="Platform rating"
                    onMouseLeave={() => setPlatformHoverRating(null)}
                  >
                    {[1, 2, 3, 4, 5].map((value) => {
                      const activeRating = platformHoverRating ?? platformRating;
                      const isLit = value <= activeRating;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={platformRating === value}
                          aria-label={`${value} stars`}
                          onClick={() => setPlatformRating(value)}
                          onMouseEnter={() => setPlatformHoverRating(value)}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer"
                        >
                          <Star
                            className={`h-7 w-7 transition-colors duration-150 ${
                              isLit
                                ? 'fill-[var(--color-gold)] text-[var(--color-gold)]'
                                : 'text-[var(--color-border)]'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <label className="block space-y-2">
                  <span className="ui-label block">Your feedback</span>
                  <textarea
                    required
                    minLength={5}
                    maxLength={2000}
                    rows={4}
                    value={platformComment}
                    onChange={(event) => setPlatformComment(event.target.value)}
                    placeholder="Tell us what you liked or what we can improve on Dagat Ta Bai..."
                    className="ui-field rounded-2xl resize-none"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submittingPlatformRating}
                  className="btn-primary rounded-full w-full sm:w-auto"
                >
                  {submittingPlatformRating ? 'Submitting...' : 'Submit rating'}
                </button>
              </form>
            </section>
          )}

          {activeCategory === 'legal' && (
            <section id="legal-settings" className="space-y-4">
              <div className="space-y-3">
                <Link
                  href="/terms"
                  className="ui-card flex min-h-14 items-center justify-between p-4 hover:border-[var(--field-focus)] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <FileText className="h-5 w-5 shrink-0 text-[var(--color-title)]" aria-hidden="true" />
                    <h4 className="text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">Terms of Use</h4>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--color-text-secondary)]" />
                </Link>

                <Link
                  href="/privacy"
                  className="ui-card flex min-h-14 items-center justify-between p-4 hover:border-[var(--field-focus)] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <Shield className="h-5 w-5 shrink-0 text-[var(--color-title)]" aria-hidden="true" />
                    <h4 className="text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">Privacy Policy</h4>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--color-text-secondary)]" />
                </Link>

                <Link
                  href="/environmental-policy"
                  className="ui-card flex min-h-14 items-center justify-between p-4 hover:border-[var(--field-focus)] transition-colors"
                >
                  <div className="flex items-center gap-3.5">
                    <Leaf className="h-5 w-5 shrink-0 text-[var(--color-title)]" aria-hidden="true" />
                    <h4 className="text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">Environmental Policy</h4>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--color-text-secondary)]" />
                </Link>
              </div>
            </section>
          )}

          {activeCategory === 'contact' && (
            <section id="contact-settings" className="space-y-5">
              <div className="space-y-4">
                <div className="ui-card p-4">
                  <div className="flex items-center gap-3 mb-3">
                    <Mail className="h-5 w-5 shrink-0 text-[var(--color-title)]" aria-hidden="true" />
                    <div>
                      <h4 className="text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">Email Support</h4>
                      <p className="text-[length:var(--font-label)] text-[var(--color-text-secondary)] mt-0.5">
                        support@dagattabai.com
                      </p>
                    </div>
                  </div>
                  <p className="ui-card-body text-[var(--color-text)]">
                    For general inquiries, technical support, or feedback, feel free to reach out to us via email. We typically respond within 24-48 hours.
                  </p>
                </div>

                <Link
                  href="/contact"
                  className="btn-primary rounded-full w-full gap-2"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>Send us a message</span>
                </Link>
              </div>
            </section>
          )}
        </div>
      </div>

      {avatarEditorOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !avatarUploading) {
              setAvatarEditorOpen(false);
              setAvatarDraft(null);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-editor-title"
            className="ui-modal w-full max-w-md space-y-5 p-5 shadow-2xl"
          >
            <header className="flex items-start justify-between gap-4">
              <div>
                <h2 id="avatar-editor-title" className="ui-card-title">
                  Profile photo
                </h2>
                <p className="mt-1 ui-card-body text-[var(--color-text-secondary)]">
                  Adjust the framing, then apply your changes.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close photo editor"
                disabled={avatarUploading}
                onClick={() => {
                  setAvatarEditorOpen(false);
                  setAvatarDraft(null);
                }}
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)] disabled:opacity-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div
              className={`relative mx-auto flex h-48 w-48 items-center justify-center overflow-hidden rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-5xl font-bold text-[var(--color-title)] ${
                avatarDraft ? 'cursor-grab touch-none active:cursor-grabbing' : ''
              }`}
              role={avatarDraft ? 'group' : undefined}
              aria-label={avatarDraft ? 'Photo framing. Drag the image to reposition it.' : undefined}
              tabIndex={avatarDraft ? 0 : undefined}
              onPointerDown={(event) => {
                if (!avatarDraft) return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                avatarDragRef.current = {
                  pointerId: event.pointerId,
                  x: event.clientX,
                  y: event.clientY,
                };
              }}
              onPointerMove={(event) => {
                const drag = avatarDragRef.current;
                const image = avatarPreviewImageRef.current;
                if (!avatarDraft || !drag || drag.pointerId !== event.pointerId || !image?.naturalWidth) return;

                const deltaX = event.clientX - drag.x;
                const deltaY = event.clientY - drag.y;
                drag.x = event.clientX;
                drag.y = event.clientY;

                const shortestSide = Math.min(image.naturalWidth, image.naturalHeight);
                const maxOffsetX = Math.max(
                  0,
                  (AVATAR_PREVIEW_SIZE * (image.naturalWidth / shortestSide) * avatarZoom - AVATAR_PREVIEW_SIZE) / 2
                );
                const maxOffsetY = Math.max(
                  0,
                  (AVATAR_PREVIEW_SIZE * (image.naturalHeight / shortestSide) * avatarZoom - AVATAR_PREVIEW_SIZE) / 2
                );
                if (maxOffsetX > 0) {
                  setAvatarOffsetX((offset) => Math.max(-1, Math.min(1, offset - deltaX / maxOffsetX)));
                }
                if (maxOffsetY > 0) {
                  setAvatarOffsetY((offset) => Math.max(-1, Math.min(1, offset - deltaY / maxOffsetY)));
                }
              }}
              onPointerUp={(event) => {
                if (avatarDragRef.current?.pointerId === event.pointerId) avatarDragRef.current = null;
              }}
              onPointerCancel={() => {
                avatarDragRef.current = null;
              }}
              onKeyDown={(event) => {
                const step = event.shiftKey ? 0.1 : 0.03;
                if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                  event.preventDefault();
                  const direction = event.key === 'ArrowLeft' ? -1 : 1;
                  setAvatarOffsetX((offset) => Math.max(-1, Math.min(1, offset + direction * step)));
                } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                  event.preventDefault();
                  const direction = event.key === 'ArrowUp' ? -1 : 1;
                  setAvatarOffsetY((offset) => Math.max(-1, Math.min(1, offset + direction * step)));
                }
              }}
            >
              {avatarDraft || user.picture ? (
                <>
                  <span>{user.name.charAt(0).toUpperCase()}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    ref={avatarPreviewImageRef}
                    key={avatarDraft || user.picture}
                    src={avatarDraft || user.picture || ''}
                    alt="Profile photo preview"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onLoad={(event) => {
                      if (avatarDraft) {
                        setAvatarImageSize({
                          width: event.currentTarget.naturalWidth,
                          height: event.currentTarget.naturalHeight,
                        });
                      }
                    }}
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                    className={
                      avatarDraft && avatarImageSize
                        ? 'absolute left-1/2 top-1/2 max-w-none'
                        : 'absolute inset-0 h-full w-full object-cover'
                    }
                    style={
                      avatarDraft && avatarImageSize
                        ? {
                            width: `${AVATAR_PREVIEW_SIZE * (avatarImageSize.width / Math.min(avatarImageSize.width, avatarImageSize.height)) * avatarZoom}px`,
                            height: `${AVATAR_PREVIEW_SIZE * (avatarImageSize.height / Math.min(avatarImageSize.width, avatarImageSize.height)) * avatarZoom}px`,
                            transform: `translate(calc(-50% - ${avatarOffsetX * Math.max(0, (AVATAR_PREVIEW_SIZE * (avatarImageSize.width / Math.min(avatarImageSize.width, avatarImageSize.height)) * avatarZoom - AVATAR_PREVIEW_SIZE) / 2)}px), calc(-50% - ${avatarOffsetY * Math.max(0, (AVATAR_PREVIEW_SIZE * (avatarImageSize.height / Math.min(avatarImageSize.width, avatarImageSize.height)) * avatarZoom - AVATAR_PREVIEW_SIZE) / 2)}px))`,
                          }
                        : undefined
                    }
                  />
                </>
              ) : (
                user.name.charAt(0).toUpperCase()
              )}
            </div>

            <div className="space-y-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarUploading}
                className="btn-secondary rounded-full w-full"
              >
                {avatarDraft || user.picture ? 'Choose a different photo' : 'Choose a photo'}
              </button>

              {avatarDraft && (
                <div className="space-y-3">
                  <p className="text-center text-[length:var(--font-label)] text-[var(--color-text-secondary)]">
                    Drag the photo to reposition it. Use the arrow keys when the preview is focused.
                  </p>
                  <label className="ui-label block">
                    Zoom
                    <input
                      type="range"
                      min="1"
                      max="3"
                      step="0.01"
                      value={avatarZoom}
                      onChange={(event) => {
                        setAvatarZoom(Number(event.target.value));
                        setAvatarOffsetX((offset) => Math.max(-1, Math.min(1, offset)));
                        setAvatarOffsetY((offset) => Math.max(-1, Math.min(1, offset)));
                      }}
                      className="mt-2 block w-full accent-[var(--field-focus)]"
                    />
                  </label>
                </div>
              )}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-4">
              {user.picture ? (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={avatarUploading}
                  aria-busy={avatarUploading}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 py-2 text-[length:var(--font-button)] font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 disabled:opacity-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  Remove photo
                </button>
              ) : (
                <span />
              )}
              {avatarDraft ? (
                <button
                  type="button"
                  onClick={handleApplyAvatar}
                  disabled={avatarUploading}
                  aria-busy={avatarUploading}
                  className="btn-primary rounded-full gap-2"
                >
                  {avatarUploading && <Loader2 className="h-4 w-4 animate-spin" />}
                  {avatarUploading ? 'Applying...' : 'Apply photo'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAvatarEditorOpen(false)}
                  disabled={avatarUploading}
                  className="btn-primary rounded-full"
                >
                  Done
                </button>
              )}
            </footer>
          </section>
        </div>
      )}

      {deleteModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submittingDeletion) {
              setDeleteModalOpen(false);
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="request-delete-account-title"
            className="ui-modal w-full max-w-md space-y-4 p-5 sm:p-6 shadow-2xl"
          >
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 id="request-delete-account-title" className="ui-modal-title text-rose-700 dark:text-rose-400">
                  Request Account Deletion
                </h2>
                <p className="mt-1 ui-modal-body">
                  Your request will be processed for <strong>7 days</strong> and logged in Admin User Management. You&apos;ll receive a notification confirming it is on process, and you can cancel anytime within those 7 days.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close deletion request dialog"
                disabled={submittingDeletion}
                onClick={() => setDeleteModalOpen(false)}
                className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)] disabled:opacity-50 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="space-y-1.5">
              <label htmlFor="profile-delete-reason" className="ui-label">
                Reason (optional)
              </label>
              <textarea
                id="profile-delete-reason"
                rows={3}
                maxLength={300}
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder="Let us know why you want to delete your account..."
                className="ui-field resize-y"
              />
              <p className="text-right ui-feedback text-[var(--color-text-secondary)]">
                {deleteReason.length}/300
              </p>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer ui-card-body select-none">
              <input
                type="checkbox"
                checked={deleteAcknowledged}
                onChange={(e) => setDeleteAcknowledged(e.target.checked)}
                className="mt-1 rounded accent-rose-700"
              />
              <span>
                I understand that my account deletion request will be processed for 7 days and then deactivated into a 30-day recovery period before permanent deletion.
              </span>
            </label>

            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] pt-4">
              <button
                type="button"
                disabled={submittingDeletion}
                onClick={() => setDeleteModalOpen(false)}
                className="btn-secondary rounded-full"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!deleteAcknowledged || submittingDeletion}
                onClick={() => void handleSubmitDeletionRequest()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-rose-700 hover:bg-rose-800 px-5 py-2.5 text-[length:var(--font-button)] font-medium text-white disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submittingDeletion && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submittingDeletion ? 'Submitting...' : 'Submit Deletion Request'}</span>
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
