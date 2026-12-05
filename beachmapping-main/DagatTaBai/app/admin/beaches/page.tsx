'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import Image from 'next/image';
import {
  Compass,
  Eye,
  Sparkles,
  Loader2,
  MapPin,
  Palmtree,
  Star,
  X,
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
import { showToast } from '@/components/ui/feedback-toasts';
import { prepareImageForUpload } from '@/lib/utils/image-compression';
import { formatImageSize } from '@/lib/utils/image-upload-config';
import { CoastalEmptyState } from '@/components/ui/coastal-empty-state';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { VirtualTourModal, extractTourEmbedUrl } from '@/components/vtmodal';
import { LocationPickerModal } from '@/components/map/locationpicker';
import { filterAdminSearchInput, SAFE_TEXT_MESSAGES } from '@/lib/validation/safe-text';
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

export default function AdminBeachesPage() {
  const [beaches, setBeaches] = useState<BeachRecord[]>([]);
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

  // Filter & Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchError, setSearchError] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'requests' | 'flagged' | 'suspended'>('all');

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

  // Beach Details & Management Modal State
  const [editingBeach, setEditingBeach] = useState<BeachRecord | null>(null);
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
      const target = event.target as HTMLElement | null;
      if (!target?.closest('[data-beach-menu]')) {
        setOpenBeachMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenBeachMenuId(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openBeachMenuId]);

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
    const total = beaches.length;
    const active = beaches.filter((b) => b.status === 'active').length;
    const flagged = reports.length;
    const suspended = beaches.filter((b) => b.status !== 'active').length;
    return { total, active, flagged, suspended };
  }, [beaches, reports]);

  const filteredBeaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return beaches.filter((beach) => {
      const matchesSearch =
        !q ||
        beach.name.toLowerCase().includes(q) ||
        (beach.location || '').toLowerCase().includes(q);
      const matchesFilter =
        filterMode === 'all'
          ? true
          : filterMode === 'active'
          ? beach.status === 'active'
          : filterMode === 'requests'
          ? Boolean(getBeachTourRequest(beach) || getBeachCoordRequest(beach))
          : filterMode === 'flagged'
          ? getBeachReports(beach).length > 0
          : beach.status !== 'active';
      return matchesSearch && matchesFilter;
    });
  }, [beaches, searchQuery, filterMode, reports, pendingTourRequests, pendingCoordRequests]);

  const toggleBeachStatus = async (beach: BeachRecord, customReason?: string, customReasonType?: string) => {
    const status = beach.status === 'active' ? 'suspended' : 'active';
    if (status === 'suspended' && customReason === undefined) {
      setSuspendingBeach(beach);
      setSuspendBeachReasonType('Violation of community guidelines');
      setSuspendBeachReason('');
      return;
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
      setSuspendingBeach(null);
      setSuspendBeachReason('');
      if (status === 'active') {
        showToast(`"${beach.name}" and owner account activated.`, 'success');
      } else {
        showToast(`"${beach.name}" and owner account suspended.`, 'error');
      }
      notifyRealtimeSync('all');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to update beach status.', 'error');
    } finally {
      setIsSuspendingBeach(false);
    }
  };

  const handleDeleteBeach = async (beach: BeachRecord) => {
    const confirmed = await confirmAction({
      title: 'Delete Beach & Owner',
      message: `Are you sure you want to permanently delete "${beach.name}" from the user side and delete its beach owner account? This action cannot be undone.`,
      confirmLabel: 'Delete Beach & Owner',
    });
    if (!confirmed) return;

    setDeletingBeachId(beach.id);
    try {
      const response = await fetch('/api/admin/beaches', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: beach.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to delete beach.');

      setBeaches((current) => current.filter((item) => item.id !== beach.id));
      setTourRequests((current) => current.filter((req) => req.beachid !== beach.id));
      setCoordinateRequests((current) => current.filter((req) => req.beachid !== beach.id));
      if (editingBeach?.id === beach.id) {
        setEditingBeach(null);
      }
      notifyRealtimeSync('all');
      showToast(data.message || `"${beach.name}" and its owner account deleted.`, 'destructive');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to delete beach.', 'error');
    } finally {
      setDeletingBeachId(null);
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

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-[length:var(--font-h1)] font-bold leading-[1.2] tracking-tight text-[var(--color-title)]">
            Manage Beaches
          </h1>
          <p className="mt-1 text-[length:var(--font-body)] text-[var(--color-text)]">
            Registered beaches, 360° tours, map pins, and visitor reviews.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshAll()}
          className="btn-secondary gap-2 self-start sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setFilterMode('all')}
          className={`ui-card text-left transition-all cursor-pointer ${
            filterMode === 'all'
              ? '!border-[var(--field-focus)] ring-2 ring-[var(--field-focus)]/20'
              : 'hover:border-[var(--field-focus)]'
          }`}
        >
          <p className="ui-label text-[var(--color-text-secondary)]">Total Beaches</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-title)]">{stats.total}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode(filterMode === 'active' ? 'all' : 'active')}
          className={`ui-card text-left transition-all cursor-pointer ${
            filterMode === 'active'
              ? '!border-[var(--field-focus)] ring-2 ring-[var(--field-focus)]/20'
              : 'hover:border-[var(--field-focus)]'
          }`}
        >
          <p className="ui-label text-[var(--color-text-secondary)]">Active</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-success)]">{stats.active}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode(filterMode === 'flagged' ? 'all' : 'flagged')}
          className={`ui-card text-left transition-all cursor-pointer ${
            filterMode === 'flagged'
              ? '!border-[var(--field-focus)] ring-2 ring-[var(--field-focus)]/20'
              : 'hover:border-[var(--field-focus)]'
          }`}
        >
          <p className="ui-label text-[var(--color-text-secondary)]">Flagged Reviews</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-title)]">{stats.flagged}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode(filterMode === 'suspended' ? 'all' : 'suspended')}
          className={`ui-card text-left transition-all cursor-pointer ${
            filterMode === 'suspended'
              ? '!border-[var(--field-focus)] ring-2 ring-[var(--field-focus)]/20'
              : 'hover:border-[var(--field-focus)]'
          }`}
        >
          <p className="ui-label text-[var(--color-text-secondary)]">Suspended</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-danger)]">{stats.suspended}</p>
        </button>
      </div>

      {/* Pending Requests Banners */}
      {(tourRequests.length > 0 || pendingCoordRequests.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {tourRequests.length > 0 && (
            <div className="ui-card space-y-3">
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
            <div className="ui-card space-y-3">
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
                    className="bg-[var(--color-bg)] p-3 rounded-xl border border-[var(--color-border)] flex items-center justify-between gap-3"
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

      {/* Search & Filter Controls */}
      <div className="ui-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]" />
          <input
            type="text"
            value={searchQuery}
            maxLength={60}
            onChange={(e) => {
              const filtered = filterAdminSearchInput(e.target.value);
              setSearchQuery(filtered.value);
              setSearchError(filtered.rejected ? SAFE_TEXT_MESSAGES.invalid : '');
            }}
            placeholder="Search beach or location..."
            className="ui-field !pl-10"
          />
          {searchError && <p role="alert" className="mt-1 px-2 ui-feedback-error">{searchError}</p>}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterMode}
            onChange={(e) => setFilterMode(e.target.value as any)}
            aria-label="Filter beaches"
            className="ui-field w-auto"
          >
            <option value="all">All Beaches</option>
            <option value="active">Active</option>
            <option value="requests">
              Pending Requests ({pendingTourRequests.length + pendingCoordRequests.length})
            </option>
            <option value="flagged">Flagged Reviews</option>
            <option value="suspended">Suspended</option>
          </select>

          {(searchQuery || filterMode !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchError('');
                setFilterMode('all');
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Beaches Grid */}
      {loading ? (
        showSkeleton ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true" aria-label="Loading beaches">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div key={idx} className="ui-card overflow-hidden">
                <div className="skeleton h-44 w-full !rounded-none" />
                <div className="container-box space-y-3">
                  <div className="skeleton h-5 w-2/3" />
                  <div className="skeleton h-4 w-full" />
                  <div className="skeleton h-10 w-full !rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        ) : null
      ) : filteredBeaches.length === 0 ? (
        <div className="p-8 ui-card">
          <CoastalEmptyState
            title="No beaches found"
            description="Try changing your search or filters to find a beach listing."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredBeaches.map((beach) => {
            const hasTour = Boolean(beach.virtualtoururl);
            const isActive = beach.status === 'active';
            const coverImg = beach.cover_image || (beach as any).coverimageurl;
            const beachReviews = getBeachReviews(beach);
            const beachReports = getBeachReports(beach);
            const beachTourReq = getBeachTourRequest(beach);
            const beachCoordReq = getBeachCoordRequest(beach);
            const hasPendingRequests = Boolean(beachTourReq || beachCoordReq);
            const latestReviews = beachReviews.slice(0, 2);

            return (
              <div
                key={beach.id}
                className={`ui-surface transition-all flex flex-col justify-between ${
                  hasPendingRequests
                    ? '!border-[var(--field-focus)] ring-1 ring-[var(--field-focus)]/30'
                    : 'hover:border-[var(--field-focus)]'
                }`}
              >
                <div>
                  {/* Cover Image */}
                  <div className="relative h-40 w-full rounded-t-2xl bg-[var(--color-bg)] overflow-hidden">
                    {coverImg ? (
                      <Image
                        src={coverImg}
                        alt={beach.name}
                        fill
                        className="object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[var(--color-text-secondary)]">
                        <Palmtree className="w-10 h-10" />
                      </div>
                    )}

                    {/* Top Badges */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider shadow-xs ${
                          isActive
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-700 text-white'
                        }`}
                      >
                        {isActive ? 'Active' : 'Suspended'}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {hasPendingRequests && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-gold)] text-[#144679] shadow-xs">
                            <span>Request Pending</span>
                          </span>
                        )}
                        {hasTour && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--color-navy)] text-white shadow-xs">
                            <Sparkles className="w-3 h-3 text-[var(--color-gold)]" />
                            <span>360°</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="ui-card-title truncate">
                          {beach.name}
                        </h3>
                        <div className="flex items-center gap-1 ui-card-body mt-0.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--color-text-secondary)]" />
                          <span className="truncate">{beach.location || 'Barangay Binongkalan'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)] text-xs font-semibold shrink-0">
                        <Star className="w-3.5 h-3.5 fill-[var(--color-gold)] text-[var(--color-gold)]" />
                        <span>{beach.averagerating ? Number(beach.averagerating).toFixed(1) : 'New'}</span>
                      </div>
                    </div>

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

                    {/* Per-Beach Reviews Section on Card */}
                    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 ui-label text-[var(--color-title)]">
                          <MessageSquare className="w-3.5 h-3.5" />
                          Reviews ({beachReviews.length})
                        </span>
                        {beachReports.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-danger-bg)] border border-[var(--color-danger-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-danger)]">
                            <AlertTriangle className="w-3 h-3" />
                            {beachReports.length} Flagged
                          </span>
                        )}
                      </div>

                      {latestReviews.length === 0 ? (
                        <p className="ui-feedback text-[var(--color-text-secondary)]">
                          No reviews yet.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {latestReviews.map((rev) => (
                            <div
                              key={rev.id}
                              className="rounded-lg bg-[var(--color-surface)] px-2.5 py-1.5 border border-[var(--color-border)]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="ui-label text-[var(--color-title)] truncate">
                                  {rev.user_name}
                                </span>
                                <StarRating rating={rev.rating} />
                              </div>
                              <p className="mt-0.5 ui-card-body text-xs line-clamp-1">
                                {rev.comment || 'No comment provided.'}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Clean Card Footer */}
                <div className="px-4 py-3 border-t border-[var(--color-border)] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => openEditModal(beach, 'reviews')}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1.5 ui-label text-[var(--color-text)] hover:bg-[var(--color-bg)] transition cursor-pointer"
                  >
                    <MessageSquare className="h-4 w-4 text-[var(--color-title)]" />
                    <span>Reviews ({beachReviews.length})</span>
                  </button>

                  <div className="relative flex items-center gap-2" data-beach-menu>
                    <button
                      type="button"
                      onClick={() => openEditModal(beach, 'basic')}
                      className="btn-secondary min-h-11 gap-1.5"
                    >
                      <Eye className="h-4 w-4" />
                      <span>View</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOpenBeachMenuId(openBeachMenuId === beach.id ? null : beach.id)}
                      aria-label={`More options for ${beach.name}`}
                      aria-expanded={openBeachMenuId === beach.id}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:border-[var(--field-focus)] transition cursor-pointer"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {openBeachMenuId === beach.id && (
                      <div className="absolute right-0 bottom-full mb-2 z-30 w-44 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-xl">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenBeachMenuId(null);
                            void toggleBeachStatus(beach);
                          }}
                          className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                            isActive
                              ? 'text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                              : 'text-[var(--color-success)] hover:bg-[var(--color-success-bg)]'
                          }`}
                        >
                          {isActive ? <ShieldAlert className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                          <span>{isActive ? 'Suspend' : 'Activate'}</span>
                        </button>

                        <button
                          type="button"
                          disabled={deletingBeachId === beach.id}
                          onClick={() => {
                            setOpenBeachMenuId(null);
                            void handleDeleteBeach(beach);
                          }}
                          className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] disabled:opacity-50 transition cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Beach details and management modal */}
      {editingBeach && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="ui-modal w-full max-w-3xl !p-0 overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[var(--color-border)] flex items-center justify-between gap-3">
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
                  onClick={() => void handleDeleteBeach(editingBeach)}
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
          <div className="ui-modal w-full max-w-md space-y-4">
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
          <div className="ui-modal w-full max-w-md space-y-4">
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="ui-modal w-full max-w-md space-y-4">
            <div>
              <h3 className="ui-modal-title">
                Suspend &ldquo;{suspendingBeach.name}&rdquo;
              </h3>
              <p className="mt-1 ui-modal-body">
                This beach will be hidden from the user side, and the beach owner will be signed out and shown this reason when trying to access their account.
              </p>
            </div>

            <div className="space-y-3">
              <label className="ui-label">
                Category
                <select
                  value={suspendBeachReasonType}
                  onChange={(e) => setSuspendBeachReasonType(e.target.value)}
                  className="mt-1.5 ui-field"
                >
                  <option value="Violation of community guidelines">Violation of community guidelines</option>
                  <option value="Fake or misleading information">Fake or misleading information</option>
                  <option value="Spam or abuse">Spam or abuse</option>
                  <option value="Suspected fraud">Suspected fraud</option>
                  <option value="Owner request">Owner request</option>
                  <option value="Other">Other</option>
                </select>
              </label>

              <label className="ui-label">
                Reason (shown to the beach owner) *
                <textarea
                  rows={3}
                  required
                  value={suspendBeachReason}
                  onChange={(e) => setSuspendBeachReason(e.target.value)}
                  placeholder="Explain why this beach and owner account are being suspended..."
                  className="mt-1.5 ui-field"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isSuspendingBeach}
                onClick={() => {
                  setSuspendingBeach(null);
                  setSuspendBeachReason('');
                }}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSuspendingBeach || !suspendBeachReason.trim()}
                onClick={() => void toggleBeachStatus(suspendingBeach, suspendBeachReason.trim(), suspendBeachReasonType)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2.5 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
              >
                {isSuspendingBeach && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Suspend Beach &amp; Owner</span>
              </button>
            </div>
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
