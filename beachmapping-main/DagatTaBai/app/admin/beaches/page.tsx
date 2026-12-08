'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Image from 'next/image';
import {
  Ban,
  Clock,
  Compass,
  Sparkles,
  Loader2,
  MapPin,
  Palmtree,
  RotateCcw,
  Star,
  X,
  EyeOff,
  LogOut,
  Upload,
  Search,
  RefreshCw,
  MessageSquare,
  Trash2,
  AlertTriangle,
  MoreHorizontal,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';
import type { BeachRecord } from '@/lib/db/beaches';

type AdminBeachRecord = BeachRecord & {
  is_deleted?: boolean;
  deletedat?: string | null;
  purgeafter?: string | null;
  deletedby?: string | null;
  deleted_by_name?: string | null;
  deletereason?: string | null;
  deletesource?: 'admin' | 'owner_request' | null;
  days_until_purge?: number | null;
  deletionrequeststatus?: 'pending' | null;
  deletionrequestedat?: string | null;
  deletionscheduledfor?: string | null;
  deletionrequestreason?: string | null;
  days_until_scheduled_deletion?: number | null;
};

function formatShortDate(value: string | null | undefined) {
  if (!value) return 'Unknown date';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? 'Unknown date'
    : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
import { showToast } from '@/components/ui/feedback-toasts';
import { prepareImageForUpload } from '@/lib/utils/image-compression';
import { formatImageSize } from '@/lib/utils/image-upload-config';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { VirtualTourModal, extractTourEmbedUrl } from '@/components/vtmodal';
import { LocationPickerModal } from '@/components/map/locationpicker';
import { filterAdminSearchInput, SAFE_TEXT_MESSAGES } from '@/lib/validation/safe-text';
import { SUSPENSION_REASON_TYPES } from '@/lib/validation/admin-messages';
import type { TourRequestWithBeach } from '@/lib/services/tourrequests';
import type { CoordinateRequestWithBeach } from '@/lib/services/coordinates';
import { notifyRealtimeSync, useRealtimeSync } from '@/lib/realtime-sync';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';

type BeachReviewItem = {
  id: string;
  beachid?: string | null;
  userid?: string | null;
  review_type?: 'beach' | 'platform';
  user_name: string;
  beachname: string;
  rating: number;
  comment: string;
  createdat: string;
  updatedat?: string;
};

type BeachReviewReport = {
  id: string;
  reviewid?: string | null;
  beachid?: string | null;
  reason: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdat: string;
  reporter: string;
  beach: string;
  review: {
    id: string;
    rating: number;
    comment: string;
    createdat: string;
    reviewer: string;
  } | null;
};

function StarRating({ rating }: { rating: number }) {
  const safeRating = Math.max(1, Math.min(5, Math.round(Number(rating) || 0)));
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${safeRating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => {
        const filled = index < safeRating;
        return (
          <Star
            key={index}
            className={`h-3.5 w-3.5 ${
              filled
                ? 'fill-[var(--color-gold)] text-[var(--color-gold)]'
                : 'fill-transparent text-[var(--color-border)]'
            }`}
          />
        );
      })}
    </div>
  );
}

function BeachCoverImage({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState(!src);

  return (
    <div className="relative h-[104px] w-full shrink-0 overflow-hidden bg-[var(--color-bg)]">
      {(!src || failed) && (
        <div className="absolute inset-0 flex items-center justify-center text-[var(--color-text-secondary)]">
          <Palmtree className="h-8 w-8" aria-hidden="true" />
        </div>
      )}
      {src && !failed && (
        <Image
          src={src}
          alt={name}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
          loading="lazy"
          className="object-cover"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

export default function AdminBeachesPage() {
  const [beaches, setBeaches] = useState<AdminBeachRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);
  const [tourRequests, setTourRequests] = useState<TourRequestWithBeach[]>([]);
  const [tourStatusFilter, setTourStatusFilter] = useState<'in_progress' | 'review' | 'approved'>('review');
  const [coordinateRequests, setCoordinateRequests] = useState<CoordinateRequestWithBeach[]>([]);
  const [reviews, setReviews] = useState<BeachReviewItem[]>([]);
  const [reports, setReports] = useState<BeachReviewReport[]>([]);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [deletingBeachId, setDeletingBeachId] = useState<string | null>(null);
  const [openBeachMenuId, setOpenBeachMenuId] = useState<string | null>(null);

  // Beach Deletion / Restoration / Request Modals
  const [deleteBeachTarget, setDeleteBeachTarget] = useState<AdminBeachRecord | null>(null);
  const [deleteBeachReason, setDeleteBeachReason] = useState('');
  const [restoreBeachTarget, setRestoreBeachTarget] = useState<AdminBeachRecord | null>(null);
  const [purgeBeachTarget, setPurgeBeachTarget] = useState<AdminBeachRecord | null>(null);
  const [purgeBeachConfirmText, setPurgeBeachConfirmText] = useState('');
  const [cancelBeachReqTarget, setCancelBeachReqTarget] = useState<AdminBeachRecord | null>(null);
  const [beachLifecycleSubmitting, setBeachLifecycleSubmitting] = useState(false);

  // Filter & Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState('');
  const [filterMode, setFilterMode] = useState<
    'all' | 'active' | 'suspended' | 'deletion_requests' | 'deleted'
  >('all');

  // Modals state
  const [previewTourUrl, setPreviewTourUrl] = useState<string | null>(null);
  const [previewTourBeachName, setPreviewTourBeachName] = useState<string>('');
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Admin Direct Coordinates Edit Modal (LocationPickerModal)
  const [selectedBeachForCoords, setSelectedBeachForCoords] = useState<BeachRecord | null>(null);

  // Preview Proposed Coordinates Modal (LocationPickerModal)
  const [previewCoordRequest, setPreviewCoordRequest] = useState<CoordinateRequestWithBeach | null>(null);

  // Reject Tour Request Modal
  const [rejectingRequest, setRejectingRequest] = useState<TourRequestWithBeach | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [isProcessingAction, setIsProcessingAction] = useState(false);
  const tourFetchedAtRef = useRef(0);

  // Reject Coordinate Request Modal
  const [rejectingCoordRequest, setRejectingCoordRequest] = useState<CoordinateRequestWithBeach | null>(null);
  const [coordRejectReason, setCoordRejectReason] = useState('');
  const [isProcessingCoordAction, setIsProcessingCoordAction] = useState(false);

  // Suspend Beach & Owner Account Modal
  const [suspendingBeach, setSuspendingBeach] = useState<BeachRecord | null>(null);
  const [suspendBeachReasonType, setSuspendBeachReasonType] = useState('Violation of community guidelines');
  const [suspendBeachReason, setSuspendBeachReason] = useState('');
  const [isSuspendingBeach, setIsSuspendingBeach] = useState(false);
  const [suspendReasonError, setSuspendReasonError] = useState(false);
  const [suspendApiError, setSuspendApiError] = useState('');
  const [suspendSuccess, setSuspendSuccess] = useState(false);
  const suspendDialogRef = useRef<HTMLDivElement>(null);
  const suspendReasonRef = useRef<HTMLTextAreaElement>(null);
  const suspendTriggerRef = useRef<HTMLElement | null>(null);
  const suspendRequestInFlightRef = useRef(false);

  // Beach Details & Management Modal State
  const [editingBeach, setEditingBeach] = useState<AdminBeachRecord | null>(null);
  const [editTab, setEditTab] = useState<'basic' | 'reviews' | 'tour' | 'coordinates' | 'rates' | 'photos' | 'posts' | 'dos'>('basic');
  const [resortPosts, setResortPosts] = useState<Array<{ id: string; caption: string; imageurl?: string; createdat: string }>>([]);
  const [newPostCaption, setNewPostCaption] = useState('');
  const [newPostImage, setNewPostImage] = useState('');
  const [resortRules, setResortRules] = useState<Array<{ id: string; type: 'do' | 'dont'; title: string; description: string; category: string }>>([]);
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleDesc, setNewRuleDesc] = useState('');
  const [newRuleType, setNewRuleType] = useState<'do' | 'dont'>('do');
  const [newRuleCategory, setNewRuleCategory] = useState('Safety');
  const [editForm, setEditForm] = useState({
    id: '',
    name: '',
    description: '',
    location: '',
    latitude: '',
    longitude: '',
    virtualtoururl: '',
    contactphone: '',
    contactemail: '',
    cover_image: '',
    profile_image: '',
    entrancefee: '',
    cottagefee: '',
    status: 'active',
  });
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const fetchBeaches = async () => {
    try {
      const res = await fetch('/api/admin/beaches', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load beach listings.');
      if (Array.isArray(data)) setBeaches(data);
    } catch (err: unknown) {
      console.error('Failed to load beach listings:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTourRequests = async () => {
    try {
      const res = await fetch('/api/admin/beaches/tour-requests', { cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data?.requests)) {
        setTourRequests(data.requests);
        tourFetchedAtRef.current = Date.now();
      }
    } catch (err: unknown) {
      console.error('Failed to load tour requests:', err);
    }
  };

  const fetchCoordinateRequests = async () => {
    try {
      const res = await fetch('/api/admin/beaches/coordinate-requests', { cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data?.requests)) {
        setCoordinateRequests(data.requests);
      }
    } catch (err: unknown) {
      console.error('Failed to load coordinate requests:', err);
    }
  };

  const fetchReviews = async () => {
    try {
      const res = await fetch('/api/admin/reviews', { cache: 'no-store' });
      const data = await res.json();
      if (Array.isArray(data?.reviews)) {
        setReviews(data.reviews.filter((r: BeachReviewItem) => r.review_type !== 'platform'));
      }
      if (Array.isArray(data?.reports)) {
        setReports(data.reports);
      }
    } catch (err: unknown) {
      console.error('Failed to load reviews:', err);
    }
  };

  const refreshAll = async () => {
    await Promise.all([
      fetchBeaches(),
      fetchTourRequests(),
      fetchCoordinateRequests(),
      fetchReviews(),
    ]);
  };

  useEffect(() => {
    if (!suspendingBeach) return;

    const dialog = suspendDialogRef.current;
    dialog?.querySelector<HTMLElement>('button:not(:disabled), textarea:not(:disabled)')?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!suspendRequestInFlightRef.current) setSuspendingBeach(null);
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not(:disabled), textarea:not(:disabled)'
      ));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      requestAnimationFrame(() => suspendTriggerRef.current?.focus());
    };
  }, [suspendingBeach]);

  useEffect(() => {
    void refreshAll();
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void Promise.all([fetchBeaches(), fetchCoordinateRequests(), fetchReviews()]);
      }
    }, 60000);

    const refreshToursIfStale = () => {
      if (Date.now() - tourFetchedAtRef.current >= 60_000) void fetchTourRequests();
    };
    window.addEventListener('focus', refreshToursIfStale);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', refreshToursIfStale);
    };
  }, []);

  useEffect(() => {
    if (!openBeachMenuId) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (suspendingBeach) return;
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-beach-menu]')) {
        setOpenBeachMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !suspendingBeach) setOpenBeachMenuId(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openBeachMenuId, suspendingBeach]);

  useRealtimeSync(() => {
    void refreshAll();
  });

  const filteredTourRequests = useMemo(
    () => tourRequests.filter((request) => request.status === tourStatusFilter),
    [tourRequests, tourStatusFilter]
  );

  const pendingTourRequests = useMemo(
    () => tourRequests.filter((r) => r.status === 'review'),
    [tourRequests]
  );

  const pendingCoordRequests = useMemo(
    () => coordinateRequests.filter((r) => r.status === 'pending'),
    [coordinateRequests]
  );

  const getBeachTourRequest = (beach: BeachRecord) => {
    return pendingTourRequests.find((r) => r.beachid === beach.id) || null;
  };

  const getBeachCoordRequest = (beach: BeachRecord) => {
    return pendingCoordRequests.find((r) => r.beachid === beach.id) || null;
  };

  const getBeachReviews = (beach: BeachRecord) => {
    return reviews.filter(
      (r) =>
        r.beachid === beach.id ||
        r.beachname?.trim().toLowerCase() === beach.name?.trim().toLowerCase()
    );
  };

  const getBeachReports = (beach: BeachRecord) => {
    return reports.filter(
      (rep) =>
        rep.beachid === beach.id ||
        rep.beach?.trim().toLowerCase() === beach.name?.trim().toLowerCase()
    );
  };

  const handleDeleteReview = async (review: BeachReviewItem) => {
    const confirmed = await confirmAction({
      title: 'Delete Review',
      message: `Delete this review by ${review.user_name}?`,
      confirmLabel: 'Delete',
    });
    if (!confirmed) return;

    setDeletingReviewId(review.id);
    try {
      const response = await fetch('/api/admin/reviews', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: review.id,
          type: review.review_type === 'platform' ? 'platform' : 'beach',
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to delete review.');
      setReviews((current) => current.filter((item) => item.id !== review.id));
      setReports((current) => current.filter((rep) => rep.reviewid !== review.id));
      notifyRealtimeSync('reviews');
      void fetchBeaches();
      showToast('Review deleted.', 'destructive');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete review.', 'error');
    } finally {
      setDeletingReviewId(null);
    }
  };

  const stats = useMemo(() => {
    const nonDeleted = beaches.filter((b) => !b.is_deleted);
    const total = nonDeleted.length;
    const active = nonDeleted.filter((b) => b.status === 'active').length;
    const suspended = nonDeleted.filter((b) => b.status !== 'active').length;
    const deletionRequests = nonDeleted.filter((b) => b.deletionrequeststatus === 'pending').length;
    const deleted = beaches.filter((b) => b.is_deleted).length;
    return { total, active, suspended, deletionRequests, deleted };
  }, [beaches]);

  const filteredBeaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = beaches.filter((beach) => {
      const matchesSearch =
        !q ||
        beach.name.toLowerCase().includes(q) ||
        (beach.location || '').toLowerCase().includes(q);
      const matchesFilter =
        filterMode === 'deleted'
          ? Boolean(beach.is_deleted)
          : filterMode === 'deletion_requests'
            ? !beach.is_deleted && beach.deletionrequeststatus === 'pending'
            : filterMode === 'all'
              ? !beach.is_deleted
              : filterMode === 'active'
                ? !beach.is_deleted && beach.status === 'active'
                : !beach.is_deleted && beach.status !== 'active';
      return matchesSearch && matchesFilter;
    });
    if (filterMode === 'deletion_requests') {
      return [...list].sort(
        (a, b) =>
          Date.parse(a.deletionscheduledfor || '') - Date.parse(b.deletionscheduledfor || '')
      );
    }
    if (filterMode === 'deleted') {
      return [...list].sort(
        (a, b) => Date.parse(b.deletedat || '') - Date.parse(a.deletedat || '')
      );
    }
    return list;
  }, [beaches, searchQuery, filterMode]);

  const toggleBeachStatus = async (beach: BeachRecord, customReason?: string, customReasonType?: string) => {
    const status = beach.status === 'active' ? 'suspended' : 'active';
    if (status === 'suspended' && customReason === undefined) {
      suspendTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setSuspendingBeach(beach);
      setSuspendBeachReasonType('Violation of community guidelines');
      setSuspendBeachReason('');
      setSuspendReasonError(false);
      setSuspendApiError('');
      setSuspendSuccess(false);
      return;
    }
    const isModalSuspension = status === 'suspended' && customReason !== undefined;
    if (isModalSuspension && suspendRequestInFlightRef.current) return;
    if (isModalSuspension) {
      suspendRequestInFlightRef.current = true;
      setSuspendApiError('');
    }
    try {
      setIsSuspendingBeach(true);
      const response = await fetch('/api/admin/beaches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: beach.id,
          status,
          suspensionreason: status === 'suspended' ? customReason : null,
          reasontype: status === 'suspended' ? customReasonType : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to update beach status.');
      setBeaches((current) =>
        current.map((item) => (item.id === beach.id ? { ...item, status: data.beach.status } : item))
      );
      if (editingBeach?.id === beach.id) {
        setEditingBeach((prev) => (prev ? { ...prev, status: data.beach.status } : null));
        setEditForm((prev) => ({ ...prev, status: data.beach.status }));
      }
      if (isModalSuspension) {
        setSuspendSuccess(true);
      } else {
        setSuspendingBeach(null);
        setSuspendBeachReason('');
      }
      if (status === 'active') {
        showToast(`"${beach.name}" and owner account activated.`, 'success');
      } else if (!isModalSuspension) {
        showToast(`"${beach.name}" and owner account suspended.`, 'error');
      }
      notifyRealtimeSync('all');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to update beach status.';
      if (isModalSuspension) {
        setSuspendApiError(`${message} Please try again.`);
      } else {
        showToast(message, 'error');
      }
    } finally {
      setIsSuspendingBeach(false);
      if (isModalSuspension) suspendRequestInFlightRef.current = false;
    }
  };

  const openDeleteBeachModal = (beach: AdminBeachRecord) => {
    setOpenBeachMenuId(null);
    setDeleteBeachTarget(beach);
    setDeleteBeachReason(beach.deletionrequestreason || '');
  };

  const submitSoftDeleteBeach = async () => {
    if (!deleteBeachTarget || beachLifecycleSubmitting) return;
    setBeachLifecycleSubmitting(true);
    setDeletingBeachId(deleteBeachTarget.id);
    try {
      const response = await fetch('/api/admin/beaches/deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'soft_delete',
          id: deleteBeachTarget.id,
          reason: deleteBeachReason.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to delete beach.');

      if (editingBeach?.id === deleteBeachTarget.id) {
        setEditingBeach(null);
      }
      setDeleteBeachTarget(null);
      setDeleteBeachReason('');
      await refreshAll();
      notifyRealtimeSync('all');
      showToast(
        data.message || `"${deleteBeachTarget.name}" moved to Deleted Beaches (30-day archive).`,
        'destructive'
      );
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to delete beach.', 'error');
    } finally {
      setBeachLifecycleSubmitting(false);
      setDeletingBeachId(null);
    }
  };

  const submitRestoreBeach = async () => {
    if (!restoreBeachTarget || beachLifecycleSubmitting) return;
    setBeachLifecycleSubmitting(true);
    try {
      const response = await fetch('/api/admin/beaches/deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'restore',
          id: restoreBeachTarget.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to restore beach.');

      if (editingBeach?.id === restoreBeachTarget.id) {
        setEditingBeach(null);
      }
      setRestoreBeachTarget(null);
      await refreshAll();
      notifyRealtimeSync('all');
      showToast(data.message || `"${restoreBeachTarget.name}" restored.`, 'success');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to restore beach.', 'error');
    } finally {
      setBeachLifecycleSubmitting(false);
    }
  };

  const submitPurgeBeach = async () => {
    if (
      !purgeBeachTarget ||
      beachLifecycleSubmitting ||
      purgeBeachConfirmText.trim().toUpperCase() !== 'DELETE'
    ) {
      return;
    }
    setBeachLifecycleSubmitting(true);
    setDeletingBeachId(purgeBeachTarget.id);
    try {
      const response = await fetch('/api/admin/beaches/deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'permanent_delete',
          id: purgeBeachTarget.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to permanently delete beach.');

      setBeaches((current) => current.filter((item) => item.id !== purgeBeachTarget.id));
      setTourRequests((current) => current.filter((req) => req.beachid !== purgeBeachTarget.id));
      setCoordinateRequests((current) => current.filter((req) => req.beachid !== purgeBeachTarget.id));
      if (editingBeach?.id === purgeBeachTarget.id) {
        setEditingBeach(null);
      }
      setPurgeBeachTarget(null);
      setPurgeBeachConfirmText('');
      notifyRealtimeSync('all');
      showToast(data.message || `"${purgeBeachTarget.name}" permanently deleted.`, 'destructive');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to permanently delete beach.', 'error');
    } finally {
      setBeachLifecycleSubmitting(false);
      setDeletingBeachId(null);
    }
  };

  const submitCancelBeachDeletionRequest = async () => {
    if (!cancelBeachReqTarget || beachLifecycleSubmitting) return;
    setBeachLifecycleSubmitting(true);
    try {
      const response = await fetch('/api/admin/beaches/deletion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'cancel_deletion_request',
          id: cancelBeachReqTarget.id,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to cancel deletion request.');

      setCancelBeachReqTarget(null);
      await refreshAll();
      notifyRealtimeSync('all');
      showToast(data.message || 'Beach deletion request cancelled and owner notified.', 'success');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to cancel deletion request.', 'error');
    } finally {
      setBeachLifecycleSubmitting(false);
    }
  };

  const handleApproveTour = async (req: TourRequestWithBeach, overrideUrl?: string) => {
    try {
      setIsProcessingAction(true);
      const res = await fetch('/api/admin/beaches/tour-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          beachid: req.beachid,
          request_id: req.id,
          virtualtoururl: overrideUrl?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to approve tour request.');

      if (data.tourUrl && data.tourUrl !== 'Recapture Request') {
        setBeaches((current) =>
          current.map((b) => (b.id === req.beachid ? { ...b, virtualtoururl: data.tourUrl } : b))
        );
        if (editingBeach?.id === req.beachid) {
          setEditingBeach((prev) => (prev ? { ...prev, virtualtoururl: data.tourUrl } : null));
          setEditForm((prev) => ({ ...prev, virtualtoururl: data.tourUrl }));
        }
      }
      if (data.request) {
        setTourRequests((current) => current.map((item) => (item.id === req.id ? data.request : item)));
      }

      showToast(`360° Tour for "${req.beach?.name || 'Beach'}" approved.`, 'success');
      notifyRealtimeSync('beaches');
      notifyRealtimeSync('requests');
      await Promise.all([fetchBeaches(), fetchTourRequests()]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to approve tour.', 'error');
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleRejectTour = async () => {
    if (!rejectingRequest) return;
    try {
      setIsProcessingAction(true);
      const res = await fetch('/api/admin/beaches/tour-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'request_changes',
          beachid: rejectingRequest.beachid,
          request_id: rejectingRequest.id,
          note: rejectReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reject tour request.');

      showToast('Changes requested for this 360° tour.', 'success');
      setRejectingRequest(null);
      setRejectReason('');
      if (data.request) {
        setTourRequests((current) => current.map((item) => (item.id === rejectingRequest.id ? data.request : item)));
      }
      notifyRealtimeSync('requests');
      await fetchTourRequests();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to reject tour request.', 'error');
    } finally {
      setIsProcessingAction(false);
    }
  };

  const handleApproveCoord = async (req: CoordinateRequestWithBeach) => {
    try {
      setIsProcessingCoordAction(true);
      const res = await fetch('/api/admin/beaches/coordinate-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          beachid: req.beachid,
          request_id: req.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to approve coordinate request.');

      setBeaches((current) =>
        current.map((b) =>
          b.id === req.beachid
            ? {
                ...b,
                latitude: req.requestedlatitude,
                longitude: req.requestedlongitude,
                location: req.requestedlocation || b.location,
              }
            : b
        )
      );
      if (editingBeach?.id === req.beachid) {
        setEditingBeach((prev) =>
          prev
            ? {
                ...prev,
                latitude: req.requestedlatitude,
                longitude: req.requestedlongitude,
                location: req.requestedlocation || prev.location,
              }
            : null
        );
        setEditForm((prev) => ({
          ...prev,
          latitude: String(req.requestedlatitude),
          longitude: String(req.requestedlongitude),
          location: req.requestedlocation || prev.location,
        }));
      }

      showToast(`Pin coordinates for "${req.beach?.name || 'Beach'}" approved.`, 'success');
      notifyRealtimeSync('beaches');
      notifyRealtimeSync('requests');
      await Promise.all([fetchBeaches(), fetchCoordinateRequests()]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to approve coordinate request.', 'error');
    } finally {
      setIsProcessingCoordAction(false);
    }
  };

  const handleRejectCoord = async () => {
    if (!rejectingCoordRequest) return;
    try {
      setIsProcessingCoordAction(true);
      const res = await fetch('/api/admin/beaches/coordinate-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'reject',
          beachid: rejectingCoordRequest.beachid,
          request_id: rejectingCoordRequest.id,
          rejectionreason: coordRejectReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reject coordinate request.');

      showToast('Coordinate request rejected.', 'error');
      setRejectingCoordRequest(null);
      setCoordRejectReason('');
      notifyRealtimeSync('requests');
      await fetchCoordinateRequests();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to reject coordinate request.', 'error');
    } finally {
      setIsProcessingCoordAction(false);
    }
  };

  const openEditModal = (
    beach: BeachRecord,
    initialTab: 'basic' | 'reviews' | 'tour' | 'coordinates' | 'rates' | 'photos' | 'posts' | 'dos' = 'basic'
  ) => {
    setEditingBeach(beach);
    setEditTab(initialTab);

    let cleanPhone = beach.contactphone || '';
    if (cleanPhone.startsWith('+63')) {
      cleanPhone = cleanPhone.replace('+63', '').trim();
    }

    const coverImg = beach.cover_image || (beach as any).coverimageurl || '';
    const profileImg = beach.profile_image || (beach as any).profileimageurl || '';

    setEditForm({
      id: beach.id,
      name: beach.name || '',
      description: beach.description || '',
      location: beach.location || '',
      latitude: beach.latitude == null ? '' : String(beach.latitude),
      longitude: beach.longitude == null ? '' : String(beach.longitude),
      virtualtoururl: beach.virtualtoururl || '',
      contactphone: cleanPhone,
      contactemail: beach.contactemail || '',
      cover_image: coverImg,
      profile_image: profileImg,
      entrancefee: beach.entrancefee ? String(beach.entrancefee) : '',
      cottagefee: beach.cottagefee ? String(beach.cottagefee) : '',
      status: beach.status || 'active',
    });
  };

  const handleSaveBeachInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBeach) return;

    if (!editForm.name.trim()) {
      showToast('Beach name is required.', 'error');
      return;
    }

    if (editForm.contactemail && !editForm.contactemail.includes('@')) {
      showToast('Valid contact email must include "@".', 'error');
      return;
    }

    const hasLatitude = editForm.latitude.trim() !== '';
    const hasLongitude = editForm.longitude.trim() !== '';
    const parsedLatitude = Number.parseFloat(editForm.latitude);
    const parsedLongitude = Number.parseFloat(editForm.longitude);
    if (
      hasLatitude !== hasLongitude ||
      (hasLatitude &&
        (!Number.isFinite(parsedLatitude) ||
          parsedLatitude < -90 ||
          parsedLatitude > 90 ||
          !Number.isFinite(parsedLongitude) ||
          parsedLongitude < -180 ||
          parsedLongitude > 180))
    ) {
      showToast('Enter both valid coordinates or leave both blank.', 'error');
      return;
    }

    setIsSavingEdit(true);
    try {
      const payload: Record<string, any> = {
        id: editForm.id,
        name: editForm.name.trim(),
        description: editForm.description.trim(),
        location: editForm.location.trim(),
        virtualtoururl: editForm.virtualtoururl.trim() || null,
        contactphone: editForm.contactphone.trim() ? `+63 ${editForm.contactphone.trim()}` : null,
        contactemail: editForm.contactemail.trim() || null,
        cover_image: editForm.cover_image.trim() || null,
        coverimageurl: editForm.cover_image.trim() || null,
        profile_image: editForm.profile_image.trim() || null,
        profileimageurl: editForm.profile_image.trim() || null,
        entrancefee: editForm.entrancefee ? String(editForm.entrancefee) : null,
        cottagefee: editForm.cottagefee ? String(editForm.cottagefee) : null,
      };
      if (hasLatitude && hasLongitude) {
        payload.latitude = parsedLatitude;
        payload.longitude = parsedLongitude;
      }

      const res = await fetch('/api/admin/beaches', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save beach information.');

      setBeaches((current) =>
        current.map((b) => (b.id === editingBeach.id ? { ...b, ...data.beach } : b))
      );

      showToast(`"${editForm.name}" updated.`, 'success');
      notifyRealtimeSync('beaches');
      setEditingBeach(null);
      void Promise.all([fetchTourRequests(), fetchCoordinateRequests()]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update beach.', 'error');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, targetField: 'cover_image' | 'profile_image') => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    try {
      const prepared = await prepareImageForUpload(file, 'resort');
      const uploadData = new FormData();
      uploadData.append('file', prepared.file);
      uploadData.append('category', targetField === 'cover_image' ? 'cover' : 'profile');

      const res = await fetch('/api/owner/beach/images', {
        method: 'POST',
        body: uploadData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');

      const url = data.photo_url || data.url;
      if (url) {
        setEditForm((prev) => ({ ...prev, [targetField]: url }));
        showToast(
          `Image uploaded (${formatImageSize(prepared.originalSize)} → ${formatImageSize(prepared.compressedSize)}).`,
          'success'
        );
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const editingBeachReviews = useMemo(
    () => (editingBeach ? getBeachReviews(editingBeach) : []),
    [editingBeach, reviews]
  );

  const editingBeachReports = useMemo(
    () => (editingBeach ? getBeachReports(editingBeach) : []),
    [editingBeach, reports]
  );

  const editingBeachTourReq = useMemo(
    () => (editingBeach ? getBeachTourRequest(editingBeach) : null),
    [editingBeach, pendingTourRequests]
  );

  const editingBeachCoordReq = useMemo(
    () => (editingBeach ? getBeachCoordRequest(editingBeach) : null),
    [editingBeach, pendingCoordRequests]
  );

  const closeSuspendModal = () => {
    if (suspendRequestInFlightRef.current) return;
    setSuspendingBeach(null);
    setSuspendBeachReason('');
    setSuspendReasonError(false);
    setSuspendApiError('');
    setSuspendSuccess(false);
  };

  const submitSuspendBeach = () => {
    if (!suspendingBeach || suspendRequestInFlightRef.current) return;
    if (!suspendBeachReason.trim()) {
      setSuspendReasonError(true);
      suspendReasonRef.current?.focus();
      return;
    }
    setSuspendReasonError(false);
    void toggleBeachStatus(suspendingBeach, suspendBeachReason.trim(), suspendBeachReasonType);
  };

  useEffect(() => {
    if (suspendSuccess) {
      suspendDialogRef.current?.querySelector<HTMLElement>('[data-suspend-done]')?.focus();
    }
  }, [suspendSuccess]);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
    {/* Header */}
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-[22px] font-medium leading-tight text-[var(--color-title)]">
          Manage beaches
        </h1>
        <p className="mt-1 text-sm font-normal text-[var(--color-text-secondary)]">
          Beaches, 360° tours, map pins, and reviews
        </p>
      </div>

      <button
        type="button"
        onClick={() => void refreshAll()}
        aria-label="Refresh"
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center self-start rounded-[10px] border border-[var(--color-title)] bg-[var(--color-surface)] text-[var(--color-title)] transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] sm:self-auto"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>

    {/* Filter chips */}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {([
        { mode: 'all', label: 'Total beaches', count: stats.total, countClass: 'text-[var(--color-title)]' },
        { mode: 'active', label: 'Active', count: stats.active, countClass: 'text-[var(--color-success)]' },
        { mode: 'suspended', label: 'Suspended', count: stats.suspended, countClass: 'text-[var(--color-danger)]' },
        {
          mode: 'deletion_requests',
          label: 'Deletion requests',
          count: stats.deletionRequests,
          countClass: stats.deletionRequests > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-[var(--color-title)]',
        },
        {
          mode: 'deleted',
          label: 'Deleted beaches',
          count: stats.deleted,
          countClass: stats.deleted > 0 ? 'text-rose-700 dark:text-rose-300' : 'text-[var(--color-title)]',
        },
      ] as const).map(({ mode, label, count, countClass }) => (
        <button
          key={mode}
          type="button"
          aria-pressed={filterMode === mode}
          onClick={() => setFilterMode(mode)}
          className={`min-w-0 rounded-xl border bg-[var(--color-surface)] px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] ${
            filterMode === mode
              ? 'border-[var(--color-title)] ring-1 ring-[var(--color-title)]'
              : 'border-[var(--color-border)] hover:border-[var(--color-title)]'
          }`}
        >
          <span className="block truncate text-xs font-normal text-[var(--color-text-secondary)]">{label}</span>
          <span className={`mt-0.5 block text-[22px] font-medium leading-7 tabular-nums ${countClass}`}>{count}</span>
        </button>
      ))}
    </div>

    {filterMode === 'deletion_requests' && (
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          Beach owner deletion requests are processed over <strong>7 days</strong> and the owner is notified while on process. You can process deletion early (moves beach and owner access to the 30-day Deleted Beaches archive) or cancel the request.
        </p>
      </div>
    )}

    {filterMode === 'deleted' && (
      <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-3 text-xs text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
        <Trash2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          Deleted beaches are stored here for <strong>30 days</strong> before automatic permanent removal. Restoring a beach also restores its linked beach owner account and makes the beach visible publicly again.
        </p>
      </div>
    )}

    {stats.deletionRequests > 0 && filterMode !== 'deletion_requests' && (
      <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
        <div className="flex items-center gap-2.5">
          <Clock className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          <span>
            <strong>
              {stats.deletionRequests} pending beach deletion {stats.deletionRequests === 1 ? 'request' : 'requests'}
            </strong>{' '}
            submitted by beach owners (7-day processing).
          </span>
        </div>
        <button
          type="button"
          onClick={() => setFilterMode('deletion_requests')}
          className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-amber-400 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-neutral-900 dark:text-amber-200 cursor-pointer"
        >
          Review deletion requests
        </button>
      </div>
    )}

    {/* Search */}
    <div className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--field-focus)]" aria-hidden="true" />
      <input
        type="search"
        value={searchQuery}
        maxLength={60}
        onChange={(e) => {
          const filtered = filterAdminSearchInput(e.target.value);
          setSearchQuery(filtered.value);
          setSearchError(filtered.rejected ? SAFE_TEXT_MESSAGES.invalid : '');
        }}
        placeholder="Search beach or location"
        aria-label="Search beach or location"
        className="ui-field h-11 min-h-11 w-full !rounded-xl !pl-10"
      />
      {searchError && <p role="alert" className="mt-1 px-2 ui-feedback-error">{searchError}</p>}
    </div>

      {/* Pending Requests Banners */}
      {(tourRequests.length > 0 || pendingCoordRequests.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {tourRequests.length > 0 && (
            <div className="ui-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[var(--color-title)]" />
                  <h2 className="ui-card-title text-sm">360° Virtual Tours</h2>
                </div>
                <div role="group" aria-label="Filter tours by status" className="flex flex-wrap gap-1.5">
                  {([
                    ['in_progress', 'In progress'],
                    ['review', 'Review'],
                    ['approved', 'Approved'],
                  ] as const).map(([status, label]) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setTourStatusFilter(status)}
                      aria-pressed={tourStatusFilter === status}
                      className={`min-h-9 rounded-full px-3 py-1 ui-feedback border cursor-pointer ${
                        tourStatusFilter === status
                          ? 'border-[var(--field-focus)] bg-[var(--color-bg)] text-[var(--color-title)] font-semibold'
                          : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTourRequests.length ? (
                <div className="space-y-2">
                {filteredTourRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-[var(--color-bg)] p-3 rounded-xl border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="ui-card-title text-sm">{req.beach?.name || 'Beach'}</p>
                      <p className="mt-0.5 ui-feedback text-[var(--color-text-secondary)]">
                        {req.status.replace('_', ' ')} · Updated {new Date(req.statusupdatedat).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {req.requestedtoururl && (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewTourUrl(req.requestedtoururl);
                            setPreviewTourBeachName(req.beach?.name || 'Beach');
                            setShowPreviewModal(true);
                          }}
                          className="btn-secondary min-h-9 px-3 py-1 text-xs"
                        >Preview</button>
                      )}
                      {req.status === 'review' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApproveTour(req)}
                            disabled={isProcessingAction}
                            className="btn-primary min-h-9 px-3 py-1 text-xs disabled:opacity-50"
                          >Approve</button>
                          <button
                            type="button"
                            onClick={() => { setRejectReason(''); setRejectingRequest(req); }}
                            disabled={isProcessingAction}
                            className="btn-secondary min-h-9 px-3 py-1 text-xs"
                          >Request changes</button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
                </div>
              ) : (
                <p className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 ui-card-body">
                  No tours in {tourStatusFilter.replace('_', ' ')}.
                </p>
              )}
            </div>
          )}

          {pendingCoordRequests.length > 0 && (
            <div className="ui-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[var(--color-title)]" />
                <h2 className="ui-card-title text-sm">
                  Pending Coordinate Requests ({pendingCoordRequests.length})
                </h2>
              </div>

              <div className="space-y-2">
                {pendingCoordRequests.map((req) => (
                  <div
                    key={req.id}
                    className="bg-[var(--color-bg)] p-3 rounded-xl border border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="ui-card-title text-sm truncate">
                        {req.beach?.name || 'Beach'}
                      </p>
                      <p className="ui-feedback font-mono text-[var(--color-text-secondary)]">
                        {req.requestedlatitude.toFixed(4)}, {req.requestedlongitude.toFixed(4)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewCoordRequest(req)}
                        className="btn-secondary min-h-9 px-3 py-1 text-xs"
                      >
                        Map
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApproveCoord(req)}
                        disabled={isProcessingCoordAction}
                        className="btn-primary min-h-9 px-3 py-1 text-xs"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingCoordRequest(req)}
                        disabled={isProcessingCoordAction}
                        className="inline-flex min-h-9 items-center justify-center rounded-xl px-3 py-1 text-xs font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Beaches Grid */}
      {loading ? (
        showSkeleton ? (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3" aria-busy="true" aria-label="Loading beaches">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="overflow-hidden rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)]">
                <div className="skeleton h-[104px] w-full !rounded-none" />
                <div className="space-y-3 p-3">
                  <div className="skeleton h-5 w-2/3" />
                  <div className="skeleton h-4 w-full" />
                  <div className="skeleton h-10 w-full !rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : null
      ) : filteredBeaches.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[14px] border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-12 text-center">
          <p className="text-sm font-normal text-[var(--color-text-secondary)]">
            {filterMode === 'deletion_requests'
              ? 'No pending beach deletion requests.'
              : filterMode === 'deleted'
                ? 'No deleted beaches in the 30-day recovery archive.'
                : 'No beaches found.'}
          </p>
          {(searchQuery || filterMode !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchError('');
                setFilterMode('all');
              }}
              className="min-h-10 rounded-lg px-3 text-sm font-medium text-[var(--color-title)] underline underline-offset-2 hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
          {filteredBeaches.map((beach) => {
            const hasTour = Boolean(beach.virtualtoururl);
            const isDeleted = Boolean(beach.is_deleted);
            const hasDeletionRequest = !isDeleted && beach.deletionrequeststatus === 'pending';
            const isActive = !isDeleted && beach.status === 'active';
            const coverImg = beach.cover_image || (beach as any).coverimageurl;
            const beachReviews = getBeachReviews(beach);
            const averageRating = Number(beach.averagerating);
            const hasRating = Number.isFinite(averageRating) && averageRating > 0;
            const beachTourReq = !isDeleted ? getBeachTourRequest(beach) : null;
            const beachCoordReq = !isDeleted ? getBeachCoordRequest(beach) : null;
            const hasPendingRequests = Boolean(beachTourReq || beachCoordReq);

            return (
              <div
                key={beach.id}
                className={`flex h-full min-w-0 flex-col overflow-hidden rounded-[14px] border bg-[var(--color-surface)] transition-colors ${
                  isDeleted
                    ? 'border-rose-300 dark:border-rose-900/70'
                    : hasDeletionRequest
                      ? 'border-amber-300 dark:border-amber-800/70'
                      : hasPendingRequests
                        ? 'border-[var(--field-focus)]'
                        : 'border-[var(--color-border)] hover:border-[var(--field-focus)]'
                }`}
              >
                <div className="flex min-h-0 flex-1 flex-col">
                  {/* Cover Image */}
                  <div className="relative">
                    <BeachCoverImage key={`${beach.id}-${coverImg || 'no-image'}`} src={coverImg} name={beach.name} />

                    {/* Top Badges */}
                    <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between gap-2">
                      {isDeleted ? (
                        <span className="rounded-full border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/80 dark:text-rose-200">
                          Deleted · {beach.days_until_purge ?? 0}d left
                        </span>
                      ) : (
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                            isActive
                              ? 'border-[var(--color-success-border)] bg-[var(--color-success-bg)] text-[var(--color-success)]'
                              : 'border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] text-[var(--color-danger)]'
                          }`}
                        >
                          {isActive ? 'Active' : 'Suspended'}
                        </span>
                      )}

                      <div className="flex items-center gap-1.5">
                        {hasTour && !isDeleted && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-navy)] px-2.5 py-1 text-[11px] font-medium text-white">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            <span>360°</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="flex flex-1 flex-col gap-3 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-medium text-[var(--color-title)]" title={beach.name}>
                          {beach.name}
                        </h3>
                        <div className="mt-1 flex min-w-0 items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                          <span className="truncate text-xs font-normal text-[var(--color-text-secondary)]" title={beach.location || 'Barangay Binongkalan'}>
                            {beach.location || 'Barangay Binongkalan'}
                          </span>
                        </div>
                      </div>

                      <div className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-xs font-medium text-[var(--color-title)]" aria-label={hasRating ? `Rating ${averageRating.toFixed(1)}` : 'New, no ratings'}>
                        {hasRating ? (
                          <>
                            <Star className="h-3.5 w-3.5 fill-[var(--color-gold)] text-[var(--color-gold)]" aria-hidden="true" />
                            <span>{averageRating.toFixed(1)}</span>
                          </>
                        ) : (
                          <span>New</span>
                        )}
                      </div>
                    </div>

                    {/* Deleted 30-day archive details */}
                    {isDeleted && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-semibold">
                            {beach.days_until_purge ?? 0} {(beach.days_until_purge ?? 0) === 1 ? 'day' : 'days'} left to restore
                          </span>
                          <span className="rounded-full border border-rose-300/70 bg-white/70 px-2 py-0.5 text-[10px] font-medium dark:bg-rose-950/60">
                            {beach.deletesource === 'owner_request' ? 'Owner request' : 'Admin deleted'}
                          </span>
                        </div>
                        {beach.deletereason && (
                          <p className="line-clamp-2 text-[11px] opacity-90" title={beach.deletereason}>
                            {beach.deletereason}
                          </p>
                        )}
                        <p className="text-[11px] opacity-80">
                          Deleted {formatShortDate(beach.deletedat)} · Purges {formatShortDate(beach.purgeafter)}
                        </p>
                      </div>
                    )}

                    {/* Pending 7-day beach deletion request box */}
                    {hasDeletionRequest && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100 space-y-2">
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300">
                            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            Deletion on process · {beach.days_until_scheduled_deletion ?? 7}d left
                          </span>
                          <p className="text-[11px] opacity-85">
                            Requested {formatShortDate(beach.deletionrequestedat)} · Scheduled {formatShortDate(beach.deletionscheduledfor)}
                          </p>
                          {beach.deletionrequestreason && (
                            <p className="line-clamp-2 text-[11px] opacity-90" title={beach.deletionrequestreason}>
                              Reason: {beach.deletionrequestreason}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDeleteBeachModal(beach)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-rose-800 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Delete now
                          </button>
                          <button
                            type="button"
                            onClick={() => setCancelBeachReqTarget(beach)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-700 dark:bg-neutral-900 dark:text-amber-200 cursor-pointer"
                          >
                            <Ban className="h-3 w-3" aria-hidden="true" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Per-Beach Owner Edit Requests (360° Tour & Pin Coordinates) */}
                    {hasPendingRequests && (
                      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2.5">
                        {beachTourReq && (
                          <div className="rounded-lg bg-[var(--color-surface)] p-2.5 border border-[var(--color-border)] space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <span className="inline-flex items-center gap-1 ui-label text-[var(--color-title)]">
                                  <Compass className="w-3.5 h-3.5 shrink-0" />
                                  {beachTourReq.requestedtoururl === 'Recapture Request'
                                    ? '360° Tour Recapture Request'
                                    : '360° Virtual Tour Request'}
                                </span>
                                {beachTourReq.requesternote && (
                                  <p className="mt-0.5 ui-card-body text-xs line-clamp-2">
                                    {beachTourReq.requesternote}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {beachTourReq.requestedtoururl &&
                              beachTourReq.requestedtoururl !== 'Recapture Request' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewTourUrl(beachTourReq.requestedtoururl);
                                    setPreviewTourBeachName(beach.name);
                                    setShowPreviewModal(true);
                                  }}
                                  className="btn-secondary min-h-9 px-2.5 py-1 text-xs"
                                >
                                  Preview
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(beach, 'tour')}
                                  className="btn-secondary min-h-9 px-2.5 py-1 text-xs"
                                >
                                  Set Tour URL
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleApproveTour(beachTourReq)}
                                disabled={isProcessingAction}
                                className="btn-primary min-h-9 px-2.5 py-1 text-xs disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingRequest(beachTourReq)}
                                disabled={isProcessingAction}
                                className="inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] disabled:opacity-50 cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        )}

                        {beachCoordReq && (
                          <div className="rounded-lg bg-[var(--color-surface)] p-2.5 border border-[var(--color-border)] space-y-2">
                            <div className="min-w-0">
                              <span className="inline-flex items-center gap-1 ui-label text-[var(--color-title)]">
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                Pin Coordinates Request
                              </span>
                              <p className="mt-0.5 ui-feedback font-mono text-[var(--color-text-secondary)]">
                                {Number(beachCoordReq.requestedlatitude).toFixed(5)},{' '}
                                {Number(beachCoordReq.requestedlongitude).toFixed(5)}
                              </p>
                              {beachCoordReq.requesternote && (
                                <p className="mt-0.5 ui-card-body text-xs line-clamp-2">
                                  {beachCoordReq.requesternote}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setPreviewCoordRequest(beachCoordReq)}
                                className="btn-secondary min-h-9 px-2.5 py-1 text-xs"
                              >
                                View Pin
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleApproveCoord(beachCoordReq)}
                                disabled={isProcessingCoordAction}
                                className="btn-primary min-h-9 px-2.5 py-1 text-xs disabled:opacity-50"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => setRejectingCoordRequest(beachCoordReq)}
                                disabled={isProcessingCoordAction}
                                className="inline-flex min-h-9 items-center justify-center rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] disabled:opacity-50 cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Clean Card Footer */}
                {isDeleted ? (
                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => setRestoreBeachTarget(beach)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-brand-teal-600/30 bg-brand-teal-50 px-3 text-xs font-semibold text-brand-teal-700 hover:bg-brand-teal-100 dark:bg-brand-teal-950/50 dark:text-brand-teal-300 dark:hover:bg-brand-teal-900/50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPurgeBeachTarget(beach);
                        setPurgeBeachConfirmText('');
                      }}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Purge</span>
                    </button>
                  </div>
                ) : (
                  <div className="mt-auto flex items-center gap-2 border-t border-[var(--color-border)] px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(beach, 'reviews')}
                      className="min-w-0 flex-1 truncate text-left text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors cursor-pointer"
                    >
                      {beachReviews.length} {beachReviews.length === 1 ? 'review' : 'reviews'}
                    </button>

                    <div className="relative flex shrink-0 items-center gap-2" data-beach-menu>
                      <button
                        type="button"
                        onClick={() => openEditModal(beach, 'basic')}
                        className="inline-flex h-10 min-w-16 items-center justify-center rounded-[10px] bg-[var(--color-navy)] px-3 text-sm font-medium text-white transition-colors hover:bg-[var(--color-brand-navy-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                      >
                        <span>View</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setOpenBeachMenuId(openBeachMenuId === beach.id ? null : beach.id)}
                        aria-label="More actions"
                        aria-expanded={openBeachMenuId === beach.id}
                        aria-haspopup="true"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] transition-colors hover:border-[var(--field-focus)] hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] cursor-pointer"
                      >
                        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                      </button>

                      {openBeachMenuId === beach.id && (
                        <div className="absolute bottom-full right-0 z-30 mb-2 w-48 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-[var(--shadow-soft)]">
                          <button
                            type="button"
                            onClick={() => {
                              setOpenBeachMenuId(null);
                              openEditModal(beach, 'reviews');
                            }}
                            className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-normal text-[var(--color-title)] transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--field-focus)] cursor-pointer"
                          >
                            <MessageSquare className="h-4 w-4" aria-hidden="true" />
                            <span>Manage reviews</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void toggleBeachStatus(beach);
                            }}
                            className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--field-focus)] cursor-pointer ${
                              isActive
                                ? 'text-[var(--color-title)] hover:bg-[var(--color-bg)]'
                                : 'text-[var(--color-success)] hover:bg-[var(--color-success-bg)]'
                            }`}
                          >
                            {isActive ? <ShieldAlert className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                            <span>{isActive ? 'Suspend' : 'Activate'}</span>
                          </button>

                          {hasDeletionRequest && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenBeachMenuId(null);
                                setCancelBeachReqTarget(beach);
                              }}
                              className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-normal text-amber-800 transition-colors hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40 cursor-pointer"
                            >
                              <Ban className="h-4 w-4" aria-hidden="true" />
                              <span>Cancel deletion</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={deletingBeachId === beach.id}
                            onClick={() => openDeleteBeachModal(beach)}
                            className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-normal text-[var(--color-danger)] transition-colors hover:bg-[var(--color-danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--field-focus)] disabled:opacity-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Beach details and management modal */}
      {editingBeach && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="ui-modal w-full max-w-3xl !p-0 overflow-hidden flex flex-col max-h-[90vh] shadow-2xl">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--color-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="ui-modal-title truncate">
                    {editingBeach.name}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-medium border uppercase ${
                      editingBeach.status === 'active'
                        ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success-border)]'
                        : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-[var(--color-danger-border)]'
                    }`}
                  >
                    {editingBeach.status === 'active' ? 'Active' : 'Suspended'}
                  </span>
                </div>
                <p className="ui-card-body truncate mt-0.5">
                  {editingBeach.location || 'Barangay Binongkalan'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                {editingBeach.virtualtoururl && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewTourUrl(editingBeach.virtualtoururl);
                      setPreviewTourBeachName(editingBeach.name);
                      setShowPreviewModal(true);
                    }}
                    className="btn-secondary min-h-9 px-3 py-1 text-xs"
                  >
                    View 360°
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleBeachStatus(editingBeach)}
                  className="btn-secondary min-h-9 px-3 py-1 text-xs"
                >
                  {editingBeach.status === 'active' ? 'Suspend' : 'Activate'}
                </button>

                <button
                  type="button"
                  onClick={() => openDeleteBeachModal(editingBeach)}
                  disabled={deletingBeachId === editingBeach.id}
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-1 text-xs font-medium text-[var(--color-danger)] disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>

                <button
                  type="button"
                  onClick={() => setEditingBeach(null)}
                  className="flex min-h-11 min-w-11 items-center justify-center text-[var(--color-text-secondary)] hover:text-[var(--color-title)] rounded-lg hover:bg-[var(--color-bg)] transition-colors cursor-pointer"
                  aria-label="Close dialog"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Tabs */}
            <div className="px-6 py-2.5 border-b border-[var(--color-border)] flex items-center gap-1.5 overflow-x-auto text-sm font-medium">
              {[
                { id: 'basic', label: 'Details' },
                { id: 'reviews', label: `Reviews (${editingBeachReviews.length})` },
                {
                  id: 'tour',
                  label: editingBeachTourReq ? '360° Tour (1 Request)' : '360° Tour',
                },
                {
                  id: 'coordinates',
                  label: editingBeachCoordReq ? 'Coordinates (1 Request)' : 'Coordinates',
                },
                { id: 'rates', label: 'Rates' },
                { id: 'photos', label: 'Photos' },
                { id: 'posts', label: 'Posts' },
                { id: 'dos', label: 'Rules' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEditTab(tab.id as any)}
                  className={`min-h-9 px-3.5 py-1.5 rounded-lg transition-all cursor-pointer whitespace-nowrap border ${
                    editTab === tab.id
                      ? 'border-[var(--field-focus)] bg-[var(--color-bg)] text-[var(--color-title)] font-semibold'
                      : 'border-transparent text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSaveBeachInfo} className="p-6 overflow-y-auto space-y-5 flex-1">
              {/* TAB: BASIC DETAILS */}
              {editTab === 'basic' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="ui-label">
                        Beach Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        placeholder="e.g. Catmon Beach Resort"
                        className="ui-field"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="ui-label">
                        Location *
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.location}
                        onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                        placeholder="Barangay Binongkalan, Catmon, Cebu"
                        className="ui-field"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="ui-label">
                        Phone Number
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-[var(--color-text-secondary)]">
                          +63
                        </span>
                        <input
                          type="text"
                          maxLength={10}
                          value={editForm.contactphone}
                          onChange={(e) =>
                            setEditForm({ ...editForm, contactphone: e.target.value.replace(/\D/g, '') })
                          }
                          placeholder="9123456789"
                          className="ui-field !pl-12"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="ui-label">
                        Contact Email
                      </label>
                      <input
                        type="email"
                        value={editForm.contactemail}
                        onChange={(e) => setEditForm({ ...editForm, contactemail: e.target.value })}
                        placeholder="contact@resort.ph"
                        className="ui-field"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="ui-label">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                      placeholder="Beach shoreline, atmosphere, and amenities..."
                      className="ui-field"
                    />
                  </div>
                </div>
              )}

              {/* TAB: REVIEWS */}
              {editTab === 'reviews' && (
                <div className="space-y-4">
                  {/* Summary Header */}
                  <div className="flex items-center justify-between rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] text-xs font-semibold">
                        <Star className="w-3.5 h-3.5 fill-[var(--color-gold)] text-[var(--color-gold)]" />
                        <span>
                          {editingBeach.averagerating
                            ? Number(editingBeach.averagerating).toFixed(1)
                            : 'New'}
                        </span>
                      </div>
                      <span className="ui-card-title text-sm">
                        {editingBeachReviews.length} {editingBeachReviews.length === 1 ? 'Review' : 'Reviews'}
                      </span>
                    </div>

                    {editingBeachReports.length > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-danger-bg)] border border-[var(--color-danger-border)] px-2.5 py-1 ui-feedback text-[var(--color-danger)]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {editingBeachReports.length} Flagged
                      </span>
                    )}
                  </div>

                  {/* Reviews List */}
                  {editingBeachReviews.length === 0 ? (
                    <div className="py-12 text-center rounded-xl border border-[var(--color-border)]">
                      <MessageSquare className="w-8 h-8 mx-auto text-[var(--color-text-secondary)] mb-2" />
                      <p className="ui-card-body">
                        No reviews for this beach yet.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {editingBeachReviews.map((review) => {
                        const report = editingBeachReports.find((r) => r.reviewid === review.id);
                        return (
                          <div
                            key={review.id}
                            className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] flex items-start justify-between gap-4"
                          >
                            <div className="space-y-1.5 min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="ui-label text-[var(--color-title)]">
                                  {review.user_name}
                                </span>
                                <StarRating rating={review.rating} />
                                <span className="ui-feedback text-[var(--color-text-secondary)]">
                                  {new Date(review.createdat).toLocaleDateString()}
                                </span>
                                {report && (
                                  <span className="rounded-full bg-[var(--color-danger-bg)] border border-[var(--color-danger-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-danger)]">
                                    Flagged: {report.reason}
                                  </span>
                                )}
                              </div>
                              <p className="ui-card-body">
                                {review.comment || 'No written comment.'}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleDeleteReview(review)}
                              disabled={deletingReviewId === review.id}
                              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-1.5 text-xs font-medium text-[var(--color-danger)] disabled:opacity-50 shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB: 360 VIRTUAL TOUR */}
              {editTab === 'tour' && (
                <div className="space-y-4">
                  {editingBeachTourReq && (
                    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span className="inline-flex items-center gap-1.5 ui-label text-[var(--color-title)]">
                            <Compass className="w-4 h-4" />
                            {editingBeachTourReq.requestedtoururl === 'Recapture Request'
                              ? 'Pending 360° Tour Recapture Request'
                              : 'Pending 360° Virtual Tour Update'}
                          </span>
                          {editingBeachTourReq.requesternote && (
                            <p className="ui-card-body">
                              Owner note: &ldquo;{editingBeachTourReq.requesternote}&rdquo;
                            </p>
                          )}
                          {editingBeachTourReq.requestedtoururl &&
                            editingBeachTourReq.requestedtoururl !== 'Recapture Request' && (
                              <p className="ui-feedback font-mono text-[var(--color-text-secondary)] break-all">
                                Requested URL: {editingBeachTourReq.requestedtoururl}
                              </p>
                            )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {editingBeachTourReq.requestedtoururl &&
                          editingBeachTourReq.requestedtoururl !== 'Recapture Request' && (
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewTourUrl(editingBeachTourReq.requestedtoururl);
                                setPreviewTourBeachName(editingBeach.name);
                                setShowPreviewModal(true);
                              }}
                              className="btn-secondary min-h-9 px-3 py-1 text-xs"
                            >
                              Preview Requested Tour
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => void handleApproveTour(editingBeachTourReq, editForm.virtualtoururl)}
                          disabled={isProcessingAction}
                          className="btn-primary min-h-9 px-3 py-1 text-xs disabled:opacity-50"
                        >
                          Approve Request
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingRequest(editingBeachTourReq)}
                          disabled={isProcessingAction}
                          className="inline-flex min-h-9 items-center rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-1 text-xs font-medium text-[var(--color-danger)] disabled:opacity-50 cursor-pointer"
                        >
                          Reject Request
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="ui-label">
                      360° Virtual Tour URL / Embed Link
                    </label>
                    <input
                      type="url"
                      value={editForm.virtualtoururl}
                      onChange={(e) => setEditForm({ ...editForm, virtualtoururl: e.target.value })}
                      placeholder="https://kuula.co/share/... or Street View embed URL"
                      className="ui-field"
                    />
                  </div>

                  {editForm.virtualtoururl && (
                    <div className="space-y-1.5">
                      <span className="ui-label text-[var(--color-text-secondary)]">Live Preview</span>
                      <div className="relative h-64 w-full rounded-xl overflow-hidden border border-[var(--color-border)] bg-black">
                        <iframe
                          src={extractTourEmbedUrl(editForm.virtualtoururl) || ''}
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; magnetometer; picture-in-picture; web-share; vr; xr-spatial-tracking"
                          allowFullScreen
                          title="Tour Preview"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB: COORDINATES */}
              {editTab === 'coordinates' && (
                <div className="space-y-4">
                  {editingBeachCoordReq && (
                    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 space-y-3">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 ui-label text-[var(--color-title)]">
                          <MapPin className="w-4 h-4" />
                          Pending Pin Coordinates Update
                        </span>
                        <p className="ui-card-body font-mono">
                          Proposed Pin: {Number(editingBeachCoordReq.requestedlatitude).toFixed(5)},{' '}
                          {Number(editingBeachCoordReq.requestedlongitude).toFixed(5)}
                        </p>
                        {editingBeachCoordReq.requestedlocation && (
                          <p className="ui-card-body">
                            Proposed Location: {editingBeachCoordReq.requestedlocation}
                          </p>
                        )}
                        {editingBeachCoordReq.requesternote && (
                          <p className="ui-card-body text-[var(--color-text-secondary)]">
                            Owner note: &ldquo;{editingBeachCoordReq.requesternote}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewCoordRequest(editingBeachCoordReq)}
                          className="btn-secondary min-h-9 px-3 py-1 text-xs"
                        >
                          View Proposed Pin on Map
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleApproveCoord(editingBeachCoordReq)}
                          disabled={isProcessingCoordAction}
                          className="btn-primary min-h-9 px-3 py-1 text-xs disabled:opacity-50"
                        >
                          Approve Request
                        </button>
                        <button
                          type="button"
                          onClick={() => setRejectingCoordRequest(editingBeachCoordReq)}
                          disabled={isProcessingCoordAction}
                          className="inline-flex min-h-9 items-center rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-1 text-xs font-medium text-[var(--color-danger)] disabled:opacity-50 cursor-pointer"
                        >
                          Reject Request
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="ui-label">
                        Latitude
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={editForm.latitude}
                        onChange={(e) => setEditForm({ ...editForm, latitude: e.target.value })}
                        className="ui-field"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="ui-label">
                        Longitude
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={editForm.longitude}
                        onChange={(e) => setEditForm({ ...editForm, longitude: e.target.value })}
                        className="ui-field"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBeachForCoords({
                        ...editingBeach,
                        latitude: Number.isFinite(Number.parseFloat(editForm.latitude))
                          ? Number.parseFloat(editForm.latitude)
                          : null,
                        longitude: Number.isFinite(Number.parseFloat(editForm.longitude))
                          ? Number.parseFloat(editForm.longitude)
                          : null,
                      });
                    }}
                    className="btn-secondary gap-2"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Pick on Map</span>
                  </button>
                </div>
              )}

              {/* TAB: RATES & FEES */}
              {editTab === 'rates' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="ui-label">
                      Entrance Fee
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-[var(--color-text-secondary)] text-sm">
                        ₱
                      </span>
                      <input
                        type="number"
                        step="any"
                        value={editForm.entrancefee}
                        onChange={(e) => setEditForm({ ...editForm, entrancefee: e.target.value })}
                        placeholder="50"
                        className="ui-field !pl-8"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="ui-label">
                      Cottage Fee
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-[var(--color-text-secondary)] text-sm">
                        ₱
                      </span>
                      <input
                        type="number"
                        step="any"
                        value={editForm.cottagefee}
                        onChange={(e) => setEditForm({ ...editForm, cottagefee: e.target.value })}
                        placeholder="500"
                        className="ui-field !pl-8"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB: PHOTOS */}
              {editTab === 'photos' && (
                <div className="space-y-3">
                  <label className="ui-label">
                    Cover Photo (PNG or JPG)
                  </label>
                  <div className="relative h-44 w-full rounded-xl overflow-hidden border border-[var(--color-border)] bg-[var(--color-bg)] flex items-center justify-center">
                    {editForm.cover_image ? (
                      <Image
                        src={editForm.cover_image}
                        alt="Cover photo"
                        fill
                        className="object-cover"
                      />
                    ) : (
                      <span className="ui-card-body">No cover image uploaded</span>
                    )}
                  </div>
                  <label className="btn-secondary gap-2 cursor-pointer">
                    {uploadingImage
                      ? <Loader2 className="w-4 h-4 animate-spin" />
                      : <Upload className="w-4 h-4" />}
                    <span>{uploadingImage ? 'Compressing and uploading...' : 'Upload Cover Image'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/jpg,image/webp"
                      onChange={(e) => handleImageUpload(e, 'cover_image')}
                      disabled={uploadingImage}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {/* TAB: POSTS */}
              {editTab === 'posts' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] space-y-3">
                    <label className="ui-label">
                      New Post
                    </label>
                    <textarea
                      rows={2}
                      value={newPostCaption}
                      onChange={(e) => setNewPostCaption(e.target.value)}
                      placeholder="Write announcement or update..."
                      className="ui-field"
                    />
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                      <input
                        type="url"
                        value={newPostImage}
                        onChange={(e) => setNewPostImage(e.target.value)}
                        placeholder="Optional photo URL"
                        className="ui-field flex-1"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newPostCaption.trim()) {
                            showToast('Enter a post caption.', 'error');
                            return;
                          }
                          setResortPosts((prev) => [
                            {
                              id: `post-${Date.now()}`,
                              caption: newPostCaption.trim(),
                              imageurl: newPostImage.trim() || undefined,
                              createdat: 'Just now',
                            },
                            ...prev,
                          ]);
                          setNewPostCaption('');
                          setNewPostImage('');
                          showToast('Post published.', 'success');
                        }}
                        className="btn-secondary"
                      >
                        Publish
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {resortPosts.map((post) => (
                      <div
                        key={post.id}
                        className="p-3.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="ui-label text-[var(--color-title)]">{editForm.name || 'Resort'}</span>
                          <span className="ui-feedback text-[var(--color-text-secondary)]">{post.createdat}</span>
                        </div>
                        <p className="ui-card-body">
                          {post.caption}
                        </p>
                        {post.imageurl && (
                          <div className="relative h-36 w-full rounded-lg overflow-hidden bg-black">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={post.imageurl} alt="Post" className="w-full h-full object-cover" />
                          </div>
                        )}
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={async () => {
                              if (!await confirmAction({ title: 'Delete Post', message: 'Delete this post?' })) return;
                              setResortPosts((prev) => prev.filter((p) => p.id !== post.id));
                              showToast('Post deleted.', 'destructive');
                            }}
                            className="min-h-9 px-2 text-xs font-medium text-[var(--color-danger)] hover:underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB: RULES */}
              {editTab === 'dos' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select
                        value={newRuleType}
                        onChange={(e) => setNewRuleType(e.target.value as any)}
                        className="ui-field"
                      >
                        <option value="do">DO (Required)</option>
                        <option value="dont">DON&apos;T (Prohibited)</option>
                      </select>
                      <select
                        value={newRuleCategory}
                        onChange={(e) => setNewRuleCategory(e.target.value)}
                        className="ui-field"
                      >
                        <option value="Safety">Safety</option>
                        <option value="Environment">Environment</option>
                        <option value="Etiquette">Etiquette</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      value={newRuleTitle}
                      onChange={(e) => setNewRuleTitle(e.target.value)}
                      placeholder="Rule title..."
                      className="ui-field"
                    />
                    <textarea
                      rows={2}
                      value={newRuleDesc}
                      onChange={(e) => setNewRuleDesc(e.target.value)}
                      placeholder="Short description..."
                      className="ui-field"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (!newRuleTitle.trim()) {
                            showToast('Enter a rule title.', 'error');
                            return;
                          }
                          setResortRules((prev) => [
                            ...prev,
                            {
                              id: `rule-${Date.now()}`,
                              type: newRuleType,
                              category: newRuleCategory,
                              title: newRuleTitle.trim(),
                              description: newRuleDesc.trim(),
                            },
                          ]);
                          setNewRuleTitle('');
                          setNewRuleDesc('');
                          showToast('Rule added.', 'success');
                        }}
                        className="btn-secondary"
                      >
                        Add Rule
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {resortRules.map((rule) => (
                      <div
                        key={rule.id}
                        className="p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-medium border uppercase ${
                                rule.type === 'do'
                                  ? 'bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success-border)]'
                                  : 'bg-[var(--color-danger-bg)] text-[var(--color-danger)] border-[var(--color-danger-border)]'
                              }`}
                            >
                              {rule.type.toUpperCase()}
                            </span>
                            <span className="ui-feedback text-[var(--color-text-secondary)]">{rule.category}</span>
                            <h6 className="ui-label text-[var(--color-title)]">{rule.title}</h6>
                          </div>
                          {rule.description && (
                            <p className="ui-card-body">
                              {rule.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!await confirmAction({ title: 'Delete Rule', message: 'Delete this rule?' })) return;
                            setResortRules((prev) => prev.filter((r) => r.id !== rule.id));
                            showToast('Rule deleted.', 'destructive');
                          }}
                          className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] transition cursor-pointer"
                          title="Remove rule"
                          aria-label="Remove rule"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Modal Footer */}
              <div className="pt-4 border-t border-[var(--color-border)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBeach(null)}
                  className="btn-secondary"
                >
                  Close
                </button>
                {editTab !== 'reviews' && (
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="btn-primary"
                  >
                    {isSavingEdit ? 'Saving...' : 'Save Changes'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Request tour changes modal */}
      {rejectingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="ui-modal w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4">
            <h3 className="ui-modal-title">
              Request changes
            </h3>
            <p className="ui-modal-body">
              Explain what needs to change in the tour for &ldquo;{rejectingRequest.beach?.name}&rdquo;:
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              required
              aria-label="Required changes note"
              placeholder="Describe the requested changes..."
              className="ui-field"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingRequest(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectTour}
                disabled={isProcessingAction || !rejectReason.trim()}
                className="btn-primary disabled:opacity-50"
              >
                Request changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Coordinate Request Modal */}
      {rejectingCoordRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="ui-modal w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4">
            <h3 className="ui-modal-title">
              Reject Coordinates
            </h3>
            <p className="ui-modal-body">
              Reason for rejecting &ldquo;{rejectingCoordRequest.beach?.name}&rdquo;:
            </p>
            <textarea
              rows={3}
              value={coordRejectReason}
              onChange={(e) => setCoordRejectReason(e.target.value)}
              placeholder="Reason..."
              className="ui-field"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingCoordRequest(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRejectCoord}
                disabled={isProcessingCoordAction}
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-4 py-2.5 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 cursor-pointer"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Suspend Beach & Owner Account Modal */}
      {suspendingBeach && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div
            ref={suspendDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="suspend-beach-title"
            className="flex max-h-[92dvh] w-full max-w-[520px] flex-col overflow-hidden rounded-t-2xl bg-[var(--color-surface)] text-[var(--color-text)] shadow-[var(--shadow-soft)] sm:rounded-2xl"
          >
            {!suspendSuccess ? (
              <>
                <header className="flex shrink-0 items-start gap-3 border-b border-[var(--color-border)] px-5 py-4">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-danger-bg)] text-[var(--color-danger)]">
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <h2 id="suspend-beach-title" className="truncate text-[17px] font-medium text-[var(--color-title)]" title={`Suspend ${suspendingBeach.name}`}>
                      Suspend {suspendingBeach.name}
                    </h2>
                    <p className="mt-0.5 text-sm font-normal text-[var(--color-text-secondary)]">
                      This affects the beach and its owner.
                    </p>
                  </div>
                </header>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4">
                  <section aria-label="Suspension impact" className="space-y-2 rounded-[10px] border border-[var(--color-border)] bg-[var(--color-bg)] p-3">
                    <p className="flex items-center gap-2 text-[13px] font-normal text-[var(--color-text)]">
                      <EyeOff className="h-4 w-4 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                      Hidden from the user side
                    </p>
                    <p className="flex items-center gap-2 text-[13px] font-normal text-[var(--color-text)]">
                      <LogOut className="h-4 w-4 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                      Owner is signed out right away
                    </p>
                    <p className="flex items-center gap-2 text-[13px] font-normal text-[var(--color-text)]">
                      <MessageSquare className="h-4 w-4 shrink-0 text-[var(--field-focus)]" aria-hidden="true" />
                      Owner sees your reason when they try to log in
                    </p>
                  </section>

                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium text-[var(--color-title)]">Category</legend>
                    <div className="space-y-2">
                      {SUSPENSION_REASON_TYPES.map((category) => {
                        const selected = suspendBeachReasonType === category;
                        return (
                          <button
                            key={category}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setSuspendBeachReasonType(category)}
                            className={`flex min-h-11 w-full items-center gap-3 rounded-[10px] border px-3 text-left text-sm font-normal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] ${
                              selected
                                ? 'border-[var(--color-title)] bg-brand-navy-50 text-[var(--color-title)]'
                                : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-bg)]'
                            }`}
                          >
                            <span className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-[var(--color-title)]' : 'border-[var(--color-text-secondary)]'}`}>
                              {selected && <span className="h-2 w-2 rounded-full bg-[var(--color-title)]" />}
                            </span>
                            {category}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <section>
                    <div className="flex items-baseline gap-1">
                      <label htmlFor="suspend-beach-reason" className="text-sm font-medium text-[var(--color-title)]">
                        Reason for the owner
                      </label>
                      <span className="text-sm font-medium text-[var(--color-danger)]" aria-hidden="true">*</span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[
                        {
                          label: 'Guideline violation',
                          category: SUSPENSION_REASON_TYPES[0],
                          reason: 'The listing does not comply with our community guidelines.',
                        },
                        {
                          label: 'Misleading information',
                          category: SUSPENSION_REASON_TYPES[1],
                          reason: 'The beach listing contains inaccurate or misleading information.',
                        },
                        {
                          label: 'Spam or abuse',
                          category: SUSPENSION_REASON_TYPES[2],
                          reason: 'The account has engaged in spam or abusive activity.',
                        },
                      ].map((template) => (
                        <button
                          key={template.label}
                          type="button"
                          onClick={() => {
                            setSuspendBeachReasonType(template.category);
                            setSuspendBeachReason(template.reason);
                            setSuspendReasonError(false);
                            setSuspendApiError('');
                          }}
                          className="min-h-11 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-xs font-normal text-[var(--color-title)] transition-colors hover:border-[var(--field-focus)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
                        >
                          {template.label}
                        </button>
                      ))}
                    </div>
                    <textarea
                      id="suspend-beach-reason"
                      ref={suspendReasonRef}
                      rows={4}
                      maxLength={500}
                      value={suspendBeachReason}
                      aria-invalid={suspendReasonError}
                      aria-describedby="suspend-reason-help suspend-reason-count"
                      onChange={(event) => {
                        setSuspendBeachReason(event.target.value);
                        setSuspendReasonError(false);
                        setSuspendApiError('');
                      }}
                      placeholder="Explain why this beach and owner account are being suspended"
                      className={`mt-2 min-h-28 w-full resize-y rounded-[10px] border bg-[var(--field-bg)] px-3 py-2.5 text-sm font-normal text-[var(--field-text)] placeholder:text-[var(--field-placeholder)] focus:outline-none focus:ring-2 focus:ring-[var(--field-focus)] ${
                        suspendReasonError ? 'border-[var(--color-danger)]' : 'border-[var(--field-border)]'
                      }`}
                    />
                    <div className="mt-1 flex min-h-5 items-start justify-between gap-3">
                      <p id="suspend-reason-help" role={suspendReasonError ? 'alert' : undefined} className={`text-xs font-normal ${suspendReasonError ? 'text-[var(--color-danger)]' : 'text-[var(--color-text-secondary)]'}`}>
                        {suspendReasonError ? 'Enter a reason. The owner will see it.' : ''}
                      </p>
                      <span id="suspend-reason-count" className="shrink-0 text-xs font-normal tabular-nums text-[var(--color-text-secondary)]">
                        {suspendBeachReason.length} / 500
                      </span>
                    </div>
                  </section>

                  {suspendApiError && (
                    <p role="alert" className="rounded-[10px] border border-[var(--color-danger-border)] bg-[var(--color-danger-bg)] px-3 py-2.5 text-sm font-normal text-[var(--color-danger)]">
                      {suspendApiError}
                    </p>
                  )}
                </div>

                <footer className="flex shrink-0 gap-2 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3">
                  <button
                    type="button"
                    onClick={closeSuspendModal}
                    disabled={isSuspendingBeach}
                    className="inline-flex h-12 shrink-0 items-center justify-center rounded-[10px] border border-[var(--color-title)] bg-[var(--color-surface)] px-5 text-sm font-medium text-[var(--color-title)] transition-colors hover:bg-[var(--color-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={submitSuspendBeach}
                    aria-busy={isSuspendingBeach}
                    className="inline-flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-[10px] bg-[var(--color-danger)] px-4 text-sm font-medium text-[var(--color-surface)] transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
                  >
                    {isSuspendingBeach && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{isSuspendingBeach ? 'Suspending...' : 'Suspend beach and owner'}</span>
                  </button>
                </footer>
              </>
            ) : (
              <>
                <div className="flex min-h-64 flex-1 flex-col items-center justify-center px-6 py-10 text-center">
                  <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-success-bg)] text-[var(--color-success)]">
                    <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
                  </span>
                  <h2 id="suspend-beach-title" className="mt-4 text-lg font-medium text-[var(--color-title)]">
                    {suspendingBeach.name} suspended
                  </h2>
                  <p className="mt-1 text-sm font-normal text-[var(--color-text-secondary)]">
                    The owner has been signed out.
                  </p>
                </div>
                <footer className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-bg)] px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3">
                  <button
                    type="button"
                    data-suspend-done
                    onClick={closeSuspendModal}
                    className="inline-flex h-12 w-full items-center justify-center rounded-[10px] bg-[var(--color-title)] px-4 text-sm font-medium text-[var(--color-surface)] transition-colors hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--field-focus)]"
                  >
                    Done
                  </button>
                </footer>
              </>
            )}
          </div>
        </div>
      )}

      {/* 360 Virtual Tour Fullscreen Modal */}
      <VirtualTourModal
        isOpen={showPreviewModal}
        onClose={() => setShowPreviewModal(false)}
        tourUrl={previewTourUrl}
        beachName={previewTourBeachName}
      />

      {/* Map Location Picker Modal */}
      {selectedBeachForCoords && (
        <LocationPickerModal
          isOpen={true}
          onClose={() => setSelectedBeachForCoords(null)}
          beachName={selectedBeachForCoords.name}
          location={selectedBeachForCoords.location || 'Barangay Binongkalan'}
          latitude={selectedBeachForCoords.latitude}
          longitude={selectedBeachForCoords.longitude}
          onSave={async (coords) => {
            try {
              const latNum = parseFloat(coords.latitude);
              const lngNum = parseFloat(coords.longitude);
              const res = await fetch('/api/admin/beaches', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  id: selectedBeachForCoords.id,
                  latitude: latNum,
                  longitude: lngNum,
                  location: coords.location,
                }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Failed to update coordinates.');

              setBeaches((current) =>
                current.map((b) =>
                  b.id === selectedBeachForCoords.id
                    ? { ...b, latitude: latNum, longitude: lngNum, location: coords.location }
                    : b
                )
              );
              if (editingBeach?.id === selectedBeachForCoords.id) {
                setEditForm((prev) => ({
                  ...prev,
                  latitude: String(latNum),
                  longitude: String(lngNum),
                  location: coords.location,
                }));
              }

              showToast(`Pin updated to ${latNum.toFixed(5)}, ${lngNum.toFixed(5)}.`, 'success');
              notifyRealtimeSync('beaches');
              setSelectedBeachForCoords(null);
            } catch (err: unknown) {
              showToast(err instanceof Error ? err.message : 'Failed to update pin.', 'error');
            }
          }}
        />
      )}

      {/* Soft-Delete Beach Modal (30-day archive) */}
      {deleteBeachTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !beachLifecycleSubmitting) {
              setDeleteBeachTarget(null);
              setDeleteBeachReason('');
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-delete-beach-title"
            className="ui-modal w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 id="admin-delete-beach-title" className="ui-modal-title">
                  {deleteBeachTarget.deletionrequeststatus === 'pending'
                    ? `Process deletion for "${deleteBeachTarget.name}"?`
                    : `Delete "${deleteBeachTarget.name}"?`}
                </h3>
                <p className="mt-1 ui-card-body text-xs">
                  {deleteBeachTarget.location || 'Barangay Binongkalan'}
                </p>
              </div>
            </div>
            <p className="ui-modal-body">
              This beach will be hidden immediately from public pages and the map (and its linked beach owner account deactivated), then stored in <strong>Deleted Beaches</strong> for <strong>30 days</strong> so you can restore it anytime before permanent removal.
            </p>
            <label className="block ui-label">
              Reason (optional)
              <textarea
                rows={3}
                maxLength={500}
                value={deleteBeachReason}
                onChange={(e) => setDeleteBeachReason(e.target.value)}
                placeholder="Add an optional note or reason for deleting this beach..."
                className="mt-1.5 ui-field min-h-[76px] resize-y font-normal"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={beachLifecycleSubmitting}
                onClick={() => {
                  setDeleteBeachTarget(null);
                  setDeleteBeachReason('');
                }}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={beachLifecycleSubmitting}
                onClick={() => void submitSoftDeleteBeach()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
              >
                {beachLifecycleSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete (30-day archive)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restore Beach Modal */}
      {restoreBeachTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !beachLifecycleSubmitting) {
              setRestoreBeachTarget(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-restore-beach-title"
            className="ui-modal w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-teal-50 text-brand-teal-700 dark:bg-brand-teal-950/60 dark:text-brand-teal-300">
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 id="admin-restore-beach-title" className="ui-modal-title">
                  Restore &ldquo;{restoreBeachTarget.name}&rdquo;?
                </h3>
                <p className="mt-1 ui-card-body text-xs">
                  {restoreBeachTarget.days_until_purge ?? 0} days left in 30-day recovery window
                </p>
              </div>
            </div>
            <p className="ui-modal-body">
              This will restore the beach listing back to <strong>Active</strong> on public pages and the map, restore its linked beach owner account, and notify the owner.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={beachLifecycleSubmitting}
                onClick={() => setRestoreBeachTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={beachLifecycleSubmitting}
                onClick={() => void submitRestoreBeach()}
                className="btn-primary gap-2 disabled:opacity-50"
              >
                {beachLifecycleSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Restore beach
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Permanently Delete Beach Modal */}
      {purgeBeachTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !beachLifecycleSubmitting) {
              setPurgeBeachTarget(null);
              setPurgeBeachConfirmText('');
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-purge-beach-title"
            className="ui-modal w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 id="admin-purge-beach-title" className="ui-modal-title">
                  Permanently delete &ldquo;{purgeBeachTarget.name}&rdquo;?
                </h3>
                <p className="mt-1 ui-card-body text-xs">
                  This action cannot be undone.
                </p>
              </div>
            </div>
            <p className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
              Permanently deletes this beach listing, its cottages, facilities, photos, reviews, tour/coordinate requests, and linked owner account (if no other beaches remain).
            </p>
            <label className="block ui-label">
              Type <span className="font-mono font-bold text-rose-700 dark:text-rose-300">DELETE</span> to confirm
              <input
                type="text"
                value={purgeBeachConfirmText}
                onChange={(e) => setPurgeBeachConfirmText(e.target.value)}
                placeholder="DELETE"
                className="mt-1.5 ui-field font-mono font-normal"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={beachLifecycleSubmitting}
                onClick={() => {
                  setPurgeBeachTarget(null);
                  setPurgeBeachConfirmText('');
                }}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  beachLifecycleSubmitting ||
                  purgeBeachConfirmText.trim().toUpperCase() !== 'DELETE'
                }
                onClick={() => void submitPurgeBeach()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
              >
                {beachLifecycleSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Beach Deletion Request Modal */}
      {cancelBeachReqTarget && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !beachLifecycleSubmitting) {
              setCancelBeachReqTarget(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-cancel-beach-req-title"
            className="ui-modal w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4"
          >
            <h3 id="admin-cancel-beach-req-title" className="ui-modal-title">
              Cancel deletion request for &ldquo;{cancelBeachReqTarget.name}&rdquo;?
            </h3>
            <p className="ui-modal-body">
              This will cancel the owner&apos;s pending 7-day deletion request, keep the beach listing active, and notify the beach owner.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={beachLifecycleSubmitting}
                onClick={() => setCancelBeachReqTarget(null)}
                className="btn-secondary"
              >
                Close
              </button>
              <button
                type="button"
                disabled={beachLifecycleSubmitting}
                onClick={() => void submitCancelBeachDeletionRequest()}
                className="btn-primary gap-2 disabled:opacity-50"
              >
                {beachLifecycleSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Cancel deletion request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Map Inspector for Proposed Coordinates */}
      {previewCoordRequest && (
        <LocationPickerModal
          isOpen={true}
          onClose={() => setPreviewCoordRequest(null)}
          beachName={`Proposed: ${previewCoordRequest.beach?.name || 'Beach'}`}
          location={previewCoordRequest.requestedlocation || 'Barangay Binongkalan'}
          latitude={previewCoordRequest.requestedlatitude}
          longitude={previewCoordRequest.requestedlongitude}
          onSave={async () => {
            await handleApproveCoord(previewCoordRequest);
            setPreviewCoordRequest(null);
          }}
        />
      )}
    </div>
  );
}
