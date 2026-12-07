'use client';

import React, { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import {
  Check,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Pencil,
  Trash2,
  Plus,
  Upload,
  Camera,
  Link2,
  MapPin,
  RotateCcw,
  Save,
  XCircle,
  X,
} from 'lucide-react';
import type { BeachRecord, BeachPhoto, FacilityRate } from '@/lib/db/beaches';
import type { TourHistoryItem, TourRequestData } from '@/lib/services/tourrequests';
import { LocationPickerModal } from '@/components/map/locationpicker';
import { MapView } from '@/components/map/map';
import { VirtualTourModal } from '@/components/vtmodal';
import { PhotoViewerModal, type CottagePhoto } from '@/components/cottages/cottagephotos';
import { CottageCard } from '@/components/cottages/cottagecard';
import { FacilityCard, type FacilityCardPhoto } from '@/components/facilitycard';
import { FacilityCategorySelect } from '@/components/owner/facilities';
import { PhotoUploadGrid } from '@/components/owner/photos';
import { EmptyState, FloatingSaveBar, TabBar } from '@/components/owner/patterns';
import { FormCardFooter, FormCardStatus } from '@/components/owner/FormCardFooter';
import { OwnerCatalogCardSkeleton } from '@/components/owner/catalog-card';
import { useDelayedLoading } from '@/lib/hooks/use-delayed-loading';
import { type FacilityCategory, getFacilityCategoryLabel } from '@/lib/utils/facility-categories';
import { getFacilityFeeItems } from '@/lib/utils/facility-pricing';
import { getValidBeachCoordinates } from '@/lib/utils/beach-coordinates';
import {
  formatUploadSizeSummary,
  removeBeachImageByPath,
  uploadBeachImage,
  uploadBeachImageWithPath,
} from '@/lib/utils/beach-image-upload';
import { IMAGE_UPLOAD_CONFIG } from '@/lib/utils/image-upload-config';
import { validateImageFile } from '@/lib/utils/image-validation';
import { generateUUID } from '@/lib/utils/uuid';
import { confirmAction } from '@/components/ui/confirm-dialog';
import { OwnerModalPortal } from '@/components/owner/modal-portal';
import { useRealtimeSync, notifyRealtimeSync } from '@/lib/realtime-sync';

interface CottageItem {
  id: string;
  name: string;
  price: string;
  capacity: string;
  description: string;
  imageurl: string;
  photos: CottagePhoto[];
}

interface CottagePhotoDraft extends CottagePhoto {
  localId: string;
  previewUrl?: string;
  file?: File;
  error?: string;
  sizeSummary?: string;
  progress: number;
  status: 'uploading' | 'saved' | 'error';
}

function countChangedFields(current: unknown, original: unknown): number {
  if (Object.is(current, original)) return 0;
  if (
    typeof current !== 'object'
    || current === null
    || typeof original !== 'object'
    || original === null
    || Array.isArray(current)
    || Array.isArray(original)
  ) {
    return JSON.stringify(current) === JSON.stringify(original) ? 0 : 1;
  }

  const currentRecord = current as Record<string, unknown>;
  const originalRecord = original as Record<string, unknown>;
  const keys = new Set([...Object.keys(currentRecord), ...Object.keys(originalRecord)]);
  let changed = 0;
  keys.forEach((key) => {
    changed += countChangedFields(currentRecord[key], originalRecord[key]);
  });
  return changed;
}

interface FacilityItem {
  id: string;
  title: string;
  category: FacilityCategory | string;
  price: string;
  description: string;
  imageurl: string;
  rates: FacilityRate[];
  photos: FacilityCardPhoto[];
}

interface FacilityPhotoDraft extends FacilityCardPhoto {
  localId: string;
  previewUrl?: string;
  file?: File;
  error?: string;
  sizeSummary?: string;
  progress: number;
  status: 'uploading' | 'saved' | 'error';
}

interface FacilityRateDraft {
  localId: string;
  label: string;
  amount: string;
}

const FACILITY_RATE_OPTIONS = {
  comfort_room: [
    { key: 'ihi', label: 'Ihi' },
    { key: 'kalibang', label: 'Kalibang' },
    { key: 'kaligo', label: 'Kaligo' },
  ],
  parking: [
    { key: 'car', label: 'Car' },
    { key: 'motorcycle', label: 'Motorcycle' },
  ],
} as const;

function parseFacilityRateAmount(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (trimmed.toLowerCase() === 'free') return null;
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed)) return undefined;
  const amount = Number(trimmed);
  return Number.isFinite(amount) && amount >= 0 ? (amount === 0 ? null : amount) : undefined;
}

function formatFacilityRateInput(amount: number | null): string {
  return amount == null || amount === 0 ? 'Free' : String(amount);
}

interface ResortPost {
  id: string;
  caption: string;
  imageurl?: string;
  createdat: string;
  likes: number;
}

interface ResortRuleItem {
  id: string;
  type: 'do' | 'dont';
  title: string;
  description: string;
  category: string;
}

interface ModalStatus {
  type: 'success' | 'error';
  message: string;
}

function ModalStatusBanner({ status }: { status: ModalStatus | null }) {
  if (!status) return null;

  const isSuccess = status.type === 'success';
  const Icon = isSuccess ? CheckCircle2 : AlertCircle;

  return (
    <div
      role={isSuccess ? 'status' : 'alert'}
      className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[length:var(--font-feedback)] font-medium ${
        isSuccess
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
          : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
      }`}
    >
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{status.message}</span>
    </div>
  );
}

const DEFAULT_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DEFAULT_COVER_IMAGE_POSITION = '50% 50%';

function parseCoverImagePosition(position: string) {
  const [horizontalValue = '50%', verticalValue = '50%'] = position.split(' ');
  const horizontal = Number.parseFloat(horizontalValue);
  const vertical = Number.parseFloat(verticalValue);
  return {
    x: Math.max(0, Math.min(100, Number.isFinite(horizontal) ? horizontal : 50)),
    y: Math.max(0, Math.min(100, Number.isFinite(vertical) ? vertical : 50)),
  };
}

function formatCoverImagePosition(horizontal: number, vertical: number) {
  return `${horizontal}% ${vertical}%`;
}

export default function ManageInformationPage() {
  const coverDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    positionX: number;
    positionY: number;
    overflowX: number;
    overflowY: number;
  } | null>(null);
  const coverFrameRef = useRef<HTMLDivElement>(null);
  const coverPreviewObjectUrlRef = useRef<string | null>(null);
  const [activeTab, setActiveTab] = useState<'basic' | 'cottages' | 'facilities' | 'hours' | 'photos' | 'dos' | 'tour'>('basic');
  const [loading, setLoading] = useState(true);
  const showSkeleton = useDelayedLoading(loading, 300);
  const [saving, setSaving] = useState(false);
  const [beach, setBeach] = useState<BeachRecord | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showMapPreview, setShowMapPreview] = useState(false);
  const [mainDirty, setMainDirty] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [coverNaturalSize, setCoverNaturalSize] = useState({ width: 0, height: 0 });
  const [coverIsDragging, setCoverIsDragging] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState('');
  const [coverSaveError, setCoverSaveError] = useState('');
  const mainBaselineRef = useRef('');
  const saveRequestInFlightRef = useRef(false);
  const saveErrorDetailRef = useRef('');
  const justSavedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
    };
  }, []);

  // Floating Toast State (Centered, green for success, red for error/delete, 5s duration, NO "x")
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'delete'; message: string } | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Form Fields State
  const [formData, setFormData] = useState({
    id: '',
    name: '',
    description: '',
    location: '',
    latitude: '',
    longitude: '',
    cover_image: '',
    cover_image_position: DEFAULT_COVER_IMAGE_POSITION,
    profile_image: '',
    virtualtoururl: '',
    contactphone: '', // 10 numeric digits after +63
    contactemail: '',
    facebookurl: '',
    instagramurl: '',
    peakdays: '',
    peakhours: '',
    bestvisitingtime: '',
    entrance_fee_adults: '',
    entrance_fee_children: '',
    entrance_fee_senior: '',
    cottagefee: '',
    images: [] as Array<BeachPhoto | string>,
  });

  // Operating Hours State: day -> { isOpen: boolean, openTime: string, closeTime: string }
  const [schedule, setSchedule] = useState<Record<string, { isOpen: boolean; openTime: string; closeTime: string }>>({
    Mon: { isOpen: false, openTime: '', closeTime: '' },
    Tue: { isOpen: false, openTime: '', closeTime: '' },
    Wed: { isOpen: false, openTime: '', closeTime: '' },
    Thu: { isOpen: false, openTime: '', closeTime: '' },
    Fri: { isOpen: false, openTime: '', closeTime: '' },
    Sat: { isOpen: false, openTime: '', closeTime: '' },
    Sun: { isOpen: false, openTime: '', closeTime: '' },
  });
  const [mainBaseline, setMainBaseline] = useState<{
    formData: typeof formData;
    schedule: typeof schedule;
  } | null>(null);

  // Cottages State
  const [cottages, setCottages] = useState<CottageItem[]>([]);
  const [catalogLoadError, setCatalogLoadError] = useState(false);

  // Facilities & Equipment State
  const [facilities, setFacilities] = useState<FacilityItem[]>([]);

  // Facebook-Style Posts / Feed State
  const [resortPosts, setResortPosts] = useState<ResortPost[]>([]);
  const [newPostCaption, setNewPostCaption] = useState('');
  const [newPostImage, setNewPostImage] = useState<string | null>(null);
  const [uploadingPostImage, setUploadingPostImage] = useState(false);

  // Modals for adding cottage / facility
  const [showAddCottage, setShowAddCottage] = useState(false);
  const [editingCottageId, setEditingCottageId] = useState<string | null>(null);
  const [uploadingCottageImage, setUploadingCottageImage] = useState(false);
  const [createdCottageDuringUpload, setCreatedCottageDuringUpload] = useState(false);
  const [savingCottage, setSavingCottage] = useState(false);
  const [cottageModalStatus, setCottageModalStatus] = useState<ModalStatus | null>(null);
  const [cottageFieldErrors, setCottageFieldErrors] = useState<{ name?: string; price?: string }>({});
  const [cottagePhotos, setCottagePhotos] = useState<CottagePhotoDraft[]>([]);
  const [showDiscardConfirmation, setShowDiscardConfirmation] = useState(false);
  const [viewingCottagePhotos, setViewingCottagePhotos] = useState<CottageItem | null>(null);
  const [viewingFacility, setViewingFacility] = useState<FacilityItem | null>(null);
  const cottageStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cottageUploadAbortControllerRef = useRef<AbortController | null>(null);
  const cottageUploadCompletionRef = useRef<Promise<void> | null>(null);
  const cottageUploadCompletionResolveRef = useRef<(() => void) | null>(null);
  const cottageSessionPhotoIdsRef = useRef<Set<string>>(new Set());
  const cottageAllSessionPhotoIdsRef = useRef<Set<string>>(new Set());
  const cottageSessionStoragePathsRef = useRef<Map<string, string | null>>(new Map());
  const cottageStagedRemovalIdsRef = useRef<Set<string>>(new Set());
  const cottageEditorIdRef = useRef<string | null>(null);
  const createdCottageIdRef = useRef<string | null>(null);
  const cottageOriginalSnapshotRef = useRef<CottageItem | null>(null);
  const cottageNeedsLegacyRestoreRef = useRef(false);
  const requestCloseCottageEditorRef = useRef<() => void>(() => {});
  const cottageHasChangesRef = useRef(false);
  const cottageDiscardingRef = useRef(false);
  const [newCottage, setNewCottage] = useState<Partial<CottageItem>>({
    name: '',
    price: '',
    capacity: '',
    description: '',
    imageurl: '',
  });

  const [showAddFacility, setShowAddFacility] = useState(false);
  const [editingFacilityId, setEditingFacilityId] = useState<string | null>(null);
  const [facilityPhotos, setFacilityPhotos] = useState<FacilityPhotoDraft[]>([]);
  const [facilityModalStatus, setFacilityModalStatus] = useState<ModalStatus | null>(null);
  const [facilityFieldError, setFacilityFieldError] = useState('');
  const [facilityRateAmounts, setFacilityRateAmounts] = useState<Record<string, string>>({});
  const [customFacilityRates, setCustomFacilityRates] = useState<FacilityRateDraft[]>([]);
  const [facilityRateErrors, setFacilityRateErrors] = useState<Record<string, string>>({});
  const [uploadingFacilityPhotos, setUploadingFacilityPhotos] = useState(false);
  const [savingFacility, setSavingFacility] = useState(false);
  const [showDiscardFacilityConfirmation, setShowDiscardFacilityConfirmation] = useState(false);
  const facilityUploadAbortControllerRef = useRef<AbortController | null>(null);
  const facilityUploadCompletionRef = useRef<Promise<void> | null>(null);
  const facilityUploadCompletionResolveRef = useRef<(() => void) | null>(null);
  const facilitySessionPhotosRef = useRef<Map<string, string | null>>(new Map());
  const facilityStagedRemovalIdsRef = useRef<Set<string>>(new Set());
  const facilityOriginalSnapshotRef = useRef<FacilityItem | null>(null);
  const facilityCreatedIdRef = useRef<string | null>(null);
  const facilityHasChangesRef = useRef(false);
  const facilityDiscardingRef = useRef(false);
  const facilityCloseRef = useRef<() => void>(() => {});
  const [newFacility, setNewFacility] = useState<Partial<FacilityItem>>({
    title: '',
    category: 'parking',
    price: '',
    description: '',
    imageurl: '',
  });

  // Do's & Don'ts Rules State
  const [rules, setRules] = useState<ResortRuleItem[]>([]);
  const [showAddRule, setShowAddRule] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [newRule, setNewRule] = useState<{
    type: 'do' | 'dont';
    title: string;
    description: string;
    category: string;
  }>({
    type: 'do',
    title: '',
    description: '',
    category: 'Safety',
  });

  // Photo upload state
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingProfile, setUploadingProfile] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [galleryFile, setGalleryFile] = useState<File | null>(null);
  const [galleryPreview, setGalleryPreview] = useState('');
  const [isGalleryDragActive, setIsGalleryDragActive] = useState(false);

  useEffect(() => {
    if (!galleryPreview) return;
    return () => URL.revokeObjectURL(galleryPreview);
  }, [galleryPreview]);

  const replaceCoverPreviewUrl = (nextUrl: string | null) => {
    const previousUrl = coverPreviewObjectUrlRef.current;
    if (previousUrl && previousUrl !== nextUrl) URL.revokeObjectURL(previousUrl);
    coverPreviewObjectUrlRef.current = nextUrl;
    setCoverPreviewUrl(nextUrl);
  };

  useEffect(() => () => {
    if (coverPreviewObjectUrlRef.current) URL.revokeObjectURL(coverPreviewObjectUrlRef.current);
  }, []);

  const [showTourPreview, setShowTourPreview] = useState(false);
  const [tourRequest, setTourRequest] = useState<TourRequestData | null>(null);
  const [tourUrl, setTourUrl] = useState('');
  const [tourNote, setTourNote] = useState('');
  const [tourBusy, setTourBusy] = useState(false);
  const [tourSaveError, setTourSaveError] = useState(false);
  const [tourValidationAttempted, setTourValidationAttempted] = useState(false);
  const tourActionInFlightRef = useRef(false);
  const [tourHistory, setTourHistory] = useState<TourHistoryItem[]>([]);
  const [tourHistoryExpanded, setTourHistoryExpanded] = useState(false);
  const [tourHistoryLoading, setTourHistoryLoading] = useState(false);
  const tourCacheRef = useRef(new Map<string, { request: TourRequestData | null; fetchedAt: number }>());
  const tourHistoryCacheRef = useRef(new Map<string, TourHistoryItem[]>());

  // Photos Sub-Category: 'branding' | 'posts'
  const [photoSubTab, setPhotoSubTab] = useState<'branding' | 'posts'>('branding');

  // Validation Errors
  const [errors, setErrors] = useState<Record<string, string>>({});
  const hasMapPin = Boolean(getValidBeachCoordinates(formData.latitude, formData.longitude));
  const locationParts = formData.location.split(',').map((part) => part.trim()).filter(Boolean);
  const hasLocationAddressWarning = Boolean(
    formData.location.trim() &&
    (formData.location.trim().toLowerCase() === formData.name.trim().toLowerCase() ||
      locationParts.length < 3)
  );
  const validFacilities = facilities.filter((facility) => facility != null);

  // Load existing beach data
  useEffect(() => {
    fetch('/api/owner/beach', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then(async (data) => {
        if (Array.isArray(data) && data.length > 0) {
          const b = data[0];
          setBeach(b);
          const catalogResponse = await fetch(
            `/api/owner/beach/catalog?beachid=${encodeURIComponent(b.id)}`,
            { cache: 'no-store' }
          );
          const catalogData = await catalogResponse.json();
          if (!catalogResponse.ok) {
            throw new Error(catalogData.error || 'Failed to load cottages, facilities, and posts.');
          }
          setCatalogLoadError(false);
          setCottages(catalogData.items?.cottage || []);
          const facilityItems = catalogData.items?.facility;
          setFacilities(Array.isArray(facilityItems)
            ? facilityItems.filter((facility: unknown): facility is FacilityItem =>
                typeof facility === 'object'
                && facility !== null
                && 'id' in facility
                && typeof facility.id === 'string'
                && 'title' in facility
                && typeof facility.title === 'string'
              )
            : []);
          setResortPosts(catalogData.items?.post || []);

          let feeAdults = '';
          let feeChildren = '';
          let feeSenior = '';
          if (b.entrancefee != null) {
            const parts = String(b.entrancefee).split('|');
            feeAdults = (parts[0] || '').replace(/[^\d.]/g, '');
            feeChildren = (parts[1] || '').replace(/[^\d.]/g, '');
            feeSenior = (parts[2] || '').replace(/[^\d.]/g, '');
          }
          if (b.entrance_fee_adults != null) feeAdults = String(b.entrance_fee_adults);
          if (b.entrance_fee_children != null) feeChildren = String(b.entrance_fee_children);
          if (b.entrance_fee_senior != null) feeSenior = String(b.entrance_fee_senior);

          // Strip +63 or non-digits for phone
          let cleanPhone = b.contactphone || '';
          cleanPhone = cleanPhone.replace(/^\+63\s*/, '').replace(/\D/g, '').slice(0, 10);

          setFormData({
            id: b.id || '',
            name: b.name || '',
            description: b.description || '',
            location: b.location || '',
            latitude: b.latitude != null ? String(b.latitude) : '',
            longitude: b.longitude != null ? String(b.longitude) : '',
            cover_image: b.cover_image || b.coverimageurl || '',
            cover_image_position: b.cover_image_position || b.coverimageposition || DEFAULT_COVER_IMAGE_POSITION,
            profile_image: b.profile_image || b.profileimageurl || '',
            virtualtoururl: b.virtualtoururl || '',
            contactphone: cleanPhone,
            contactemail: b.contactemail || '',
            facebookurl: b.facebookurl || '',
            instagramurl: b.instagramurl || '',
            peakdays: b.peakdays || '',
            peakhours: b.peakhours || '',
            bestvisitingtime: b.bestvisitingtime || '',
            entrance_fee_adults: feeAdults,
            entrance_fee_children: feeChildren,
            entrance_fee_senior: feeSenior,
            cottagefee: b.cottagefee || '',
            images: Array.isArray(b.images) ? b.images : [],
          });

          if (b.rules) {
            try {
              const parsedRules = typeof b.rules === 'string' ? JSON.parse(b.rules) : b.rules;
              setRules(Array.isArray(parsedRules) ? parsedRules : []);
            } catch (error) {
              console.error('Failed to load beach guidelines:', error);
              setRules([]);
            }
          } else {
            setRules([]);
          }

          // Parse opening hours into schedule
          if (b.openinghours) {
            try {
              const raw = typeof b.openinghours === 'string' && b.openinghours.startsWith('{')
                ? JSON.parse(b.openinghours)
                : b.openinghours;

              if (typeof raw === 'object' && raw !== null) {
                const nextSched: Record<string, { isOpen: boolean; openTime: string; closeTime: string }> = {};
                DEFAULT_DAYS.forEach((day) => {
                  const val = raw[day];
                  if (!val || val === 'Closed' || val === 'CLOSE') {
                    nextSched[day] = { isOpen: false, openTime: '', closeTime: '' };
                  } else {
                    const times = String(val).split('–').map((t) => t.trim());
                    nextSched[day] = {
                      isOpen: true,
                      openTime: times[0] || '',
                      closeTime: times[1] || '',
                    };
                  }
                });
                setSchedule(nextSched);
              }
            } catch {
              // Ignore fallback
            }
          }
        }
      })
      .catch((err) => {
        console.error('Failed to load beach information:', err);
        setCatalogLoadError(true);
        setToast({ type: 'error', message: err instanceof Error ? err.message : 'Failed to load beach information.' });
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    const activateLinkedTab = (event?: Event) => {
      const eventTab = event ? (event as CustomEvent<unknown>).detail : undefined;
      const tab = typeof eventTab === 'string' ? eventTab : window.location.hash.slice(1);
      if (tab === 'cottages' || tab === 'tour') {
        setActiveTab(tab);
      }
    };

    activateLinkedTab();
    window.addEventListener('hashchange', activateLinkedTab);
    window.addEventListener('owner-section-change', activateLinkedTab);
    return () => {
      window.removeEventListener('hashchange', activateLinkedTab);
      window.removeEventListener('owner-section-change', activateLinkedTab);
    };
  }, []);

  useRealtimeSync(() => {
    fetch('/api/owner/beach', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          const b = data[0];
          setBeach(b);
          setFormData((current) => ({
            ...current,
            virtualtoururl: b.virtualtoururl || current.virtualtoururl,
            latitude: b.latitude != null ? String(b.latitude) : current.latitude,
            longitude: b.longitude != null ? String(b.longitude) : current.longitude,
          }));
        }
      })
      .catch(() => {});
  });

  const currentMainSnapshot = JSON.stringify({ formData, schedule });
  const effectiveMainBaseline = mainBaseline || { formData, schedule };
  const basicFieldData = (value: typeof formData) => {
    return Object.fromEntries(
      Object.entries(value).filter(([key]) =>
        !['peakdays', 'peakhours', 'bestvisitingtime', 'cover_image', 'cover_image_position'].includes(key)
      ),
    );
  };
  const hoursFieldData = (value: typeof formData) => ({
    peakdays: value.peakdays,
    peakhours: value.peakhours,
    bestvisitingtime: value.bestvisitingtime,
  });
  const basicChangedFields = countChangedFields(basicFieldData(formData), basicFieldData(effectiveMainBaseline.formData));
  const hoursChangedFields = countChangedFields(
    { schedule, details: hoursFieldData(formData) },
    { schedule: effectiveMainBaseline.schedule, details: hoursFieldData(effectiveMainBaseline.formData) },
  );
  const coverChangedFields = countChangedFields(
    { image: formData.cover_image, position: formData.cover_image_position },
    { image: effectiveMainBaseline.formData.cover_image, position: effectiveMainBaseline.formData.cover_image_position },
  );
  const coverImageSrc = coverPreviewUrl || formData.cover_image;
  const coverHasUnsavedChanges = coverChangedFields > 0 || Boolean(coverPreviewUrl);
  const isFormFieldDirty = (field: keyof typeof formData) =>
    countChangedFields(formData[field], effectiveMainBaseline.formData[field]) > 0;
  const tourDirty = tourUrl !== (tourRequest?.requestedtoururl || '')
    || tourNote !== (tourRequest?.requesternote || '');
  const tourChangedFields = countChangedFields(
    { tourUrl, tourNote },
    { tourUrl: tourRequest?.requestedtoururl || '', tourNote: tourRequest?.requesternote || '' },
  );
  const hasPendingChanges = mainDirty || tourDirty;

  useEffect(() => {
    if (loading) return;
    if (!mainBaselineRef.current) {
      mainBaselineRef.current = currentMainSnapshot;
      setMainBaseline({ formData, schedule });
      return;
    }
    setMainDirty(currentMainSnapshot !== mainBaselineRef.current);
  }, [loading, currentMainSnapshot, formData, schedule]);

  useEffect(() => {
    if (!hasPendingChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasPendingChanges]);

  const saveCatalogItem = async <T,>(type: 'cottage' | 'facility' | 'post', item: object): Promise<T> => {
    const response = await fetch('/api/owner/beach/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ beachid: formData.id, type, ...item }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to save listing.');
    notifyRealtimeSync('beaches');
    return data.item as T;
  };

  const deleteCatalogItem = async (type: 'cottage' | 'facility' | 'post', id: string) => {
    const params = new URLSearchParams({ type, id, beachid: formData.id });
    const response = await fetch(`/api/owner/beach/catalog?${params}`, { method: 'DELETE' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Failed to remove listing.');
    notifyRealtimeSync('beaches');
  };

  // Validation
  const validateForm = () => {
    const errs: Record<string, string> = {};
    if (!formData.name.trim()) errs.name = 'Resort establishment name is required.';
    if (!formData.location.trim()) errs.location = 'Resort location address is required.';
    if (formData.contactphone && !/^\d{10}$/.test(formData.contactphone)) {
      errs.contactphone = 'Enter 10 digits, for example 9123456789.';
    }
    if (formData.contactemail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.contactemail)) {
      errs.contactemail = 'That email looks incomplete.';
    }
    (['entrance_fee_adults', 'entrance_fee_children', 'entrance_fee_senior'] as const).forEach((field) => {
      const fee = formData[field].trim();
      if (fee && (!Number.isFinite(Number(fee)) || Number(fee) < 0)) {
        errs[field] = 'Enter 0 or more.';
      }
    });
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };
  const clearValidationError = (field: string) => {
    setErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const discardMainChanges = () => {
    const baseline = effectiveMainBaseline;
    setFormData(baseline.formData);
    setSchedule(baseline.schedule);
    setErrors({});
    setSaveError('');
    setMainDirty(false);
  };

  const discardTourChanges = () => {
    setTourUrl(tourRequest?.requestedtoururl || '');
    setTourNote(tourRequest?.requesternote || '');
    setTourSaveError(false);
    setTourValidationAttempted(false);
  };

  // Convert schedule to save payload
  const formatSchedulePayload = () => {
    const hours: Record<string, string> = {};
    DEFAULT_DAYS.forEach((day) => {
      const item = schedule[day];
      if (!item || !item.isOpen) {
        hours[day] = 'Closed';
      } else if (!item.openTime || !item.closeTime) {
        hours[day] = '';
      } else {
        hours[day] = `${item.openTime} – ${item.closeTime}`;
      }
    });
    return hours;
  };

  // Silent rule save helper (does NOT trigger main form saving state)
  const saveRulesSilently = async (rulesToSave: ResortRuleItem[]): Promise<boolean> => {
    try {
      const payload = {
        ...formData,
        contactphone: formData.contactphone ? `+63 ${formData.contactphone}` : '',
        openinghours: formatSchedulePayload(),
        rules: JSON.stringify(rulesToSave),
      };
      const res = await fetch('/api/owner/beach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) notifyRealtimeSync('beaches');
      const data = await res.json();
      if (Array.isArray(data.storage_cleanup_warnings) && data.storage_cleanup_warnings.length) {
        setToast({ type: 'error', message: data.storage_cleanup_warnings[0] });
        return false;
      }
      return res.ok;
    } catch {
      return false;
    }
  };

  // Save changes handler
  const handleSave = async (
    rulesToSave: ResortRuleItem[] = rules,
    options: { keepCurrentTab?: boolean } = {},
  ): Promise<boolean> => {
    saveErrorDetailRef.current = '';
    if (saveRequestInFlightRef.current) {
      saveErrorDetailRef.current = 'A save is already in progress.';
      return false;
    }
    if (!validateForm()) {
      saveErrorDetailRef.current = 'Please correct the highlighted resort details before saving.';
      if (activeTab !== 'basic' && !options.keepCurrentTab) setActiveTab('basic');
      window.setTimeout(() => {
        const firstInvalid = document.querySelector<HTMLElement>('[aria-invalid="true"]');
        firstInvalid?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        firstInvalid?.focus();
      }, 0);
      return false;
    }

    saveRequestInFlightRef.current = true;
    setSaving(true);
    setSaveError('');
    try {
      const payload = {
        ...formData,
        contactphone: formData.contactphone ? `+63 ${formData.contactphone}` : '',
        openinghours: formatSchedulePayload(),
        rules: JSON.stringify(rulesToSave),
      };

      const res = await fetch('/api/owner/beach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update resort information.');
      }

      const savedFormData = data.beach ? {
        ...formData,
        id: data.beach.id || formData.id,
        latitude: data.beach.latitude == null ? '' : String(data.beach.latitude),
        longitude: data.beach.longitude == null ? '' : String(data.beach.longitude),
        entrance_fee_adults: data.beach.entrance_fee_adults == null
          ? ''
          : String(data.beach.entrance_fee_adults),
        entrance_fee_children: data.beach.entrance_fee_children == null
          ? ''
          : String(data.beach.entrance_fee_children),
        entrance_fee_senior: data.beach.entrance_fee_senior == null
          ? ''
          : String(data.beach.entrance_fee_senior),
      } : formData;
      if (data.beach) {
        setBeach(data.beach);
        setFormData(savedFormData);
      }

      notifyRealtimeSync('beaches');
      mainBaselineRef.current = JSON.stringify({ formData: savedFormData, schedule });
      setMainBaseline({ formData: savedFormData, schedule });
      setMainDirty(false);
      setSaveError(data.storage_cleanup_warnings?.length ? 'save-failed' : '');
      if (!data.storage_cleanup_warnings?.length) {
        setJustSaved(true);
        if (justSavedTimerRef.current) clearTimeout(justSavedTimerRef.current);
        justSavedTimerRef.current = setTimeout(() => {
          setJustSaved(false);
        }, 3000);
        setToast({ type: 'success', message: 'Changes Saved' });
      }
      return true;
    } catch (error: unknown) {
      saveErrorDetailRef.current = error instanceof Error ? error.message : 'The resort settings could not be saved.';
      setSaveError('save-failed');
      return false;
    } finally {
      saveRequestInFlightRef.current = false;
      setSaving(false);
    }
  };

  // Upload helper for PNG / JPG only
  const uploadImageFile = async (
    file: File,
    onCompressed?: (summary: string) => void
  ): Promise<string> => {
    return uploadBeachImage(file, formData.id, undefined, (sizes) => {
      onCompressed?.(formatUploadSizeSummary(sizes));
    });
  };

  const uploadCottagePhotoDraft = async (photo: CottagePhotoDraft, cottageId: string): Promise<boolean> => {
    if (!photo.file) return false;

    try {
      const uploaded = await uploadBeachImageWithPath(
        photo.file,
        formData.id,
        'cottages',
        cottageUploadAbortControllerRef.current?.signal,
        (sizes) => {
          const sizeSummary = formatUploadSizeSummary(sizes);
          setCottagePhotos((current) => current.map((item) => item.localId === photo.localId
            ? { ...item, sizeSummary, progress: 5 }
            : item));
        },
        (progress) => {
          setCottagePhotos((current) => current.map((item) => item.localId === photo.localId
            ? { ...item, progress: 5 + Math.round(progress * 0.95), status: 'uploading' }
            : item));
        }
      );
      cottageSessionStoragePathsRef.current.set(uploaded.storagePath, null);
      if (cottageDiscardingRef.current) {
        await removeBeachImageByPath(uploaded.storagePath);
        return false;
      }
      const loadedImage = new window.Image();
      loadedImage.src = uploaded.imageUrl;
      await loadedImage.decode();
      if (cottageDiscardingRef.current) {
        await removeBeachImageByPath(uploaded.storagePath);
        return false;
      }
      const response = await fetch('/api/owner/beach/cottage-photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beachid: formData.id,
          cottageid: cottageId,
          storagepath: uploaded.storagePath,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save cottage photo.');

      cottageSessionPhotoIdsRef.current.add(data.photo.id);
      cottageAllSessionPhotoIdsRef.current.add(data.photo.id);
      cottageSessionStoragePathsRef.current.set(uploaded.storagePath, data.photo.id);
      setCottagePhotos((current) => current.map((item) => item.localId === photo.localId
        ? {
            ...item,
            ...data.photo,
            localId: photo.localId,
            previewUrl: undefined,
            file: undefined,
            error: undefined,
            progress: 100,
            status: 'saved',
          }
        : item));
      if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      setCottages((current) => current.map((item) => {
        if (item.id !== cottageId) return item;
        const photos = [...(item.photos || []), data.photo]
          .sort((left, right) => (left.sortorder || 0) - (right.sortorder || 0));
        return { ...item, imageurl: photos[0]?.imageurl || '', photos };
      }));
      if (data.photo.sortorder === 0) {
        setNewCottage((current) => ({ ...current, imageurl: data.photo.imageurl }));
      }
      return true;
    } catch (error) {
      if (!cottageDiscardingRef.current) {
        setCottagePhotos((current) => current.map((item) => item.localId === photo.localId
          ? {
              ...item,
              status: 'error',
              error: error instanceof Error ? error.message : 'Failed to upload photo.',
            }
          : item));
        setCottageModalStatus({
          type: 'error',
          message: error instanceof Error ? error.message : 'Failed to upload cottage photo.',
        });
      }
      return false;
    }
  };

  const handleCottagePhotoFiles = async (files: File[]) => {
    if (!files.length) return;
    if (cottagePhotos.length + files.length > IMAGE_UPLOAD_CONFIG.maxPhotosPerItem) {
      setCottageModalStatus({
        type: 'error',
        message: `A cottage can have up to ${IMAGE_UPLOAD_CONFIG.maxPhotosPerItem} photos.`,
      });
      return;
    }

    for (const file of files) {
      try {
        await validateImageFile(file, 'resort');
      } catch (error: unknown) {
        setCottageModalStatus({
          type: 'error',
          message: error instanceof Error ? error.message : 'Choose a JPG, PNG, or WebP photo.',
        });
        return;
      }
    }

    const name = (newCottage.name || '').trim();
    if (!name || newCottage.price === '') {
      const fieldErrors = {
        ...(!name ? { name: 'Cottage name is required.' } : {}),
        ...(newCottage.price === '' ? { price: 'Daily rate is required.' } : {}),
      };
      setCottageFieldErrors(fieldErrors);
      setCottageModalStatus({
        type: 'error',
        message: 'Enter the cottage name and daily rate before adding photos.',
      });
      return;
    }

    setCottageModalStatus(null);
    setCottageFieldErrors({});
    cottageHasChangesRef.current = true;
    cottageDiscardingRef.current = false;
    const abortController = new AbortController();
    cottageUploadAbortControllerRef.current = abortController;
    cottageUploadCompletionRef.current = new Promise<void>((resolve) => {
      cottageUploadCompletionResolveRef.current = resolve;
    });
    setUploadingCottageImage(true);
    const newPhotos = files.map((file): CottagePhotoDraft => {
      const previewUrl = URL.createObjectURL(file);
      return {
        localId: generateUUID(),
        imageurl: '',
        previewUrl,
        file,
        storagepath: '',
        progress: 0,
        status: 'uploading',
      };
    });
    setCottagePhotos((current) => [...current, ...newPhotos]);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    let cottageId = editingCottageId;

    try {
      if (cottageDiscardingRef.current) return;
      if (!cottageId) {
        const newItem = await saveCatalogItem<CottageItem>('cottage', {
          name,
          price: newCottage.price || '',
          capacity: newCottage.capacity || '',
          description: newCottage.description || '',
          imageurl: '',
        });
        cottageId = newItem.id;
        cottageEditorIdRef.current = newItem.id;
        createdCottageIdRef.current = newItem.id;
        setEditingCottageId(newItem.id);
        setCreatedCottageDuringUpload(true);
        setCottages((current) => [...current, newItem]);
      }
      if (cottageDiscardingRef.current) return;

      for (const photo of newPhotos) {
        if (cottageDiscardingRef.current) break;
        await uploadCottagePhotoDraft(photo, cottageId);
      }
    } catch (error) {
      for (const photo of newPhotos) {
        if (photo.previewUrl) {
          setCottagePhotos((current) => current.map((item) => item.localId === photo.localId
            ? {
                ...item,
                status: 'error',
                error: error instanceof Error ? error.message : 'Failed to save cottage before uploading.',
              }
            : item));
        }
      }
      if (!cottageDiscardingRef.current) {
        setCottageModalStatus({
          type: 'error',
          message: error instanceof Error ? error.message : 'Failed to upload cottage photo.',
        });
      }
    } finally {
      setUploadingCottageImage(false);
      cottageUploadAbortControllerRef.current = null;
      cottageUploadCompletionResolveRef.current?.();
      cottageUploadCompletionResolveRef.current = null;
      cottageUploadCompletionRef.current = null;
    }
  };

  const removeCottagePhoto = async (photo: CottagePhotoDraft) => {
    if (!photo.id) {
      cottageHasChangesRef.current = true;
      if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      setCottagePhotos((current) => current.filter((item) => item.localId !== photo.localId));
      return;
    }
    cottageHasChangesRef.current = true;
    cottageStagedRemovalIdsRef.current.add(photo.id);
    const next = cottagePhotos.filter((item) => item.id !== photo.id);
    setCottagePhotos(next);
    setNewCottage((current) => ({ ...current, imageurl: next[0]?.imageurl || '' }));
    setCottageModalStatus(null);
  };

  const reorderCottagePhotos = (photos: CottagePhotoDraft[]) => {
    cottageHasChangesRef.current = true;
    const orderedPhotos = photos.map((photo, sortorder) => ({ ...photo, sortorder }));
    setCottagePhotos(orderedPhotos);
    setNewCottage((current) => ({
      ...current,
      imageurl: orderedPhotos[0]?.imageurl || current.imageurl,
    }));
  };

  const retryCottagePhoto = async (photo: CottagePhotoDraft) => {
    if (!photo.file) return;
    setUploadingCottageImage(true);
    cottageHasChangesRef.current = true;
    cottageDiscardingRef.current = false;
    cottageUploadAbortControllerRef.current = new AbortController();
    cottageUploadCompletionRef.current = new Promise<void>((resolve) => {
      cottageUploadCompletionResolveRef.current = resolve;
    });
    setCottageModalStatus(null);
    setCottagePhotos((current) => current.map((item) => item.localId === photo.localId
      ? { ...item, progress: 0, status: 'uploading', error: undefined }
      : item));
    try {
      let cottageId = editingCottageId;
      if (!cottageId) {
        const newItem = await saveCatalogItem<CottageItem>('cottage', {
          name: (newCottage.name || '').trim(),
          price: newCottage.price || '',
          capacity: newCottage.capacity || '',
          description: newCottage.description || '',
          imageurl: '',
        });
        cottageId = newItem.id;
        cottageEditorIdRef.current = newItem.id;
        createdCottageIdRef.current = newItem.id;
        setEditingCottageId(newItem.id);
        setCreatedCottageDuringUpload(true);
        setCottages((current) => [...current, newItem]);
      }
      if (cottageDiscardingRef.current) return;
      if (cottageDiscardingRef.current) return;
      await uploadCottagePhotoDraft(photo, cottageId);
    } catch (error) {
      setCottagePhotos((current) => current.map((item) => item.localId === photo.localId
        ? {
            ...item,
            status: 'error',
            error: error instanceof Error ? error.message : 'Failed to save cottage before uploading.',
          }
        : item));
      setCottageModalStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to retry cottage photo upload.',
      });
    } finally {
      setUploadingCottageImage(false);
      cottageUploadAbortControllerRef.current = null;
      cottageUploadCompletionResolveRef.current?.();
      cottageUploadCompletionResolveRef.current = null;
      cottageUploadCompletionRef.current = null;
    }
  };

  const resetCottageEditor = () => {
    if (cottageStatusTimerRef.current) clearTimeout(cottageStatusTimerRef.current);
    cottageStatusTimerRef.current = null;
    cottagePhotos.forEach((photo) => {
      if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
    });
    setShowAddCottage(false);
    setEditingCottageId(null);
    setCreatedCottageDuringUpload(false);
    setSavingCottage(false);
    setCottageModalStatus(null);
    setCottageFieldErrors({});
    setCottagePhotos([]);
    setShowDiscardConfirmation(false);
    setNewCottage({ name: '', price: '', capacity: '', description: '', imageurl: '' });
    cottageSessionPhotoIdsRef.current.clear();
    cottageAllSessionPhotoIdsRef.current.clear();
    cottageSessionStoragePathsRef.current.clear();
    cottageStagedRemovalIdsRef.current.clear();
    cottageEditorIdRef.current = null;
    createdCottageIdRef.current = null;
    cottageOriginalSnapshotRef.current = null;
    cottageNeedsLegacyRestoreRef.current = false;
    cottageHasChangesRef.current = false;
    cottageDiscardingRef.current = false;
  };

  const discardCottageEditor = async () => {
    if (savingCottage) return;
    if (cottageDiscardingRef.current) return;
    cottageDiscardingRef.current = true;
    cottageUploadAbortControllerRef.current?.abort();
    await cottageUploadCompletionRef.current;

    try {
      const cottageId = cottageEditorIdRef.current || editingCottageId;
      const createdCottageId = createdCottageIdRef.current || (createdCottageDuringUpload ? editingCottageId : null);
      const sessionPhotoIds = new Set(cottageAllSessionPhotoIdsRef.current);
      if (createdCottageId) {
        await deleteCatalogItem('cottage', createdCottageId);
        setCottages((current) => current.filter((cottage) => cottage.id !== createdCottageId));
        createdCottageIdRef.current = null;
        cottageEditorIdRef.current = null;
        setEditingCottageId(null);
        setCreatedCottageDuringUpload(false);
      } else if (cottageId && cottageSessionPhotoIdsRef.current.size) {
        cottageNeedsLegacyRestoreRef.current = Boolean(cottageOriginalSnapshotRef.current);
        for (const photoId of cottageSessionPhotoIdsRef.current) {
          const params = new URLSearchParams({
            beachid: formData.id,
            cottageid: cottageId,
            photo_id: photoId,
          });
          const response = await fetch(`/api/owner/beach/cottage-photos?${params}`, { method: 'DELETE' });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || 'Failed to discard uploaded cottage photos.');
          cottageSessionPhotoIdsRef.current.delete(photoId);
        }
      }
      if (cottageNeedsLegacyRestoreRef.current && cottageOriginalSnapshotRef.current) {
        const original = cottageOriginalSnapshotRef.current;
        await saveCatalogItem('cottage', {
          id: original.id,
          name: original.name,
          price: original.price,
          capacity: original.capacity,
          description: original.description,
          imageurl: original.imageurl,
        });
        cottageNeedsLegacyRestoreRef.current = false;
      }
      if (cottageId && cottageSessionPhotoIdsRef.current.size === 0) {
        setCottages((current) => current.map((cottage) => cottage.id === cottageId
          ? {
            ...cottage,
            photos: cottage.photos.filter((photo) => !photo.id || !sessionPhotoIds.has(photo.id)),
            imageurl: cottage.photos.find((photo) => !photo.id || !sessionPhotoIds.has(photo.id))?.imageurl
              || cottageOriginalSnapshotRef.current?.imageurl
              || '',
          }
          : cottage));
      }
      for (const [storagePath, photoId] of cottageSessionStoragePathsRef.current) {
        if (!photoId) await removeBeachImageByPath(storagePath);
      }
      resetCottageEditor();
    } catch (error) {
      cottageDiscardingRef.current = false;
      setCottageModalStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to discard cottage changes.',
      });
    }
  };

  const requestCloseCottageEditor = () => {
    if (savingCottage) return;
    if (cottageHasChangesRef.current || uploadingCottageImage) {
      setShowDiscardConfirmation(true);
      return;
    }
    void discardCottageEditor();
  };
  requestCloseCottageEditorRef.current = requestCloseCottageEditor;

  useEffect(() => {
    if (!showAddCottage || savingCottage) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (showDiscardConfirmation) setShowDiscardConfirmation(false);
        else requestCloseCottageEditorRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAddCottage, savingCottage, showDiscardConfirmation]);

  const resetFacilityEditor = () => {
    facilityPhotos.forEach((photo) => {
      if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
    });
    setShowAddFacility(false);
    setEditingFacilityId(null);
    setFacilityPhotos([]);
    setFacilityModalStatus(null);
    setFacilityFieldError('');
    setFacilityRateAmounts({});
    setCustomFacilityRates([]);
    setFacilityRateErrors({});
    setUploadingFacilityPhotos(false);
    setSavingFacility(false);
    setShowDiscardFacilityConfirmation(false);
    setNewFacility({ title: '', category: 'parking', price: '', description: '', imageurl: '' });
    facilitySessionPhotosRef.current.clear();
    facilityStagedRemovalIdsRef.current.clear();
    facilityOriginalSnapshotRef.current = null;
    facilityCreatedIdRef.current = null;
    facilityHasChangesRef.current = false;
    facilityDiscardingRef.current = false;
  };

  const startFacilityEditor = (facility?: FacilityItem) => {
    facilityDiscardingRef.current = false;
    facilityHasChangesRef.current = false;
    facilitySessionPhotosRef.current.clear();
    facilityStagedRemovalIdsRef.current.clear();
    facilityCreatedIdRef.current = null;
    facilityOriginalSnapshotRef.current = facility || null;
    setEditingFacilityId(facility?.id || null);
    setFacilityModalStatus(null);
    setFacilityFieldError('');
    const applicableRateOptions = facility?.category === 'comfort_room' || facility?.category === 'parking'
      ? FACILITY_RATE_OPTIONS[facility.category]
      : [];
    const savedRates = facility?.rates || [];
    setFacilityRateAmounts(Object.fromEntries(
      savedRates
        .filter((rate) => rate.key !== 'custom' && applicableRateOptions.some((option) => option.key === rate.key))
        .map((rate) => [rate.key, formatFacilityRateInput(rate.amount)])
    ));
    setCustomFacilityRates(savedRates
      .filter((rate) => rate.key === 'custom' && applicableRateOptions.length > 0)
      .map((rate) => ({ localId: generateUUID(), label: rate.label, amount: formatFacilityRateInput(rate.amount) })));
    setFacilityRateErrors({});
    setFacilityPhotos((facility?.photos || (facility?.imageurl
      ? [{ imageurl: facility.imageurl, storagepath: '', sortorder: 0 }]
      : []
    )).map((photo, index) => ({
      ...photo,
      localId: photo.id || `existing-${facility?.id || 'new'}-${index}`,
      progress: 100,
      status: 'saved' as const,
    })));
    setNewFacility(facility
      ? {
          title: facility.title,
          category: facility.category,
          price: facility.price,
          description: facility.description,
          imageurl: facility.imageurl,
        }
      : { title: '', category: 'parking', price: '', description: '', imageurl: '' });
    setShowAddFacility(true);
  };

  const collectFacilityRates = (): FacilityRate[] | null => {
    const category = newFacility.category;
    if (category !== 'comfort_room' && category !== 'parking') {
      setFacilityRateErrors({});
      return [];
    }

    const options = FACILITY_RATE_OPTIONS[category];
    const selectedOptions = options.filter((option) => Object.prototype.hasOwnProperty.call(facilityRateAmounts, option.key));
    const nextErrors: Record<string, string> = {};
    const rates: FacilityRate[] = [];

    if (!selectedOptions.length) {
      nextErrors.selection = category === 'parking'
        ? 'Select Car or Motorcycle and enter its rate.'
        : 'Select at least one usage type and enter its rate.';
    }

    for (const option of selectedOptions) {
      const amount = parseFacilityRateAmount(facilityRateAmounts[option.key] || '');
      if (amount === undefined) {
        nextErrors[option.key] = 'Enter a number of 0 or more, or Free.';
      } else {
        rates.push({ key: option.key, label: option.label, amount });
      }
    }

    for (const customRate of customFacilityRates) {
      const label = customRate.label.trim();
      const amount = parseFacilityRateAmount(customRate.amount);
      if (!label) nextErrors[`custom_${customRate.localId}_label`] = 'Enter a label for this rate.';
      if (amount === undefined) nextErrors[`custom_${customRate.localId}_amount`] = 'Enter a number of 0 or more, or Free.';
      if (label && amount !== undefined) rates.push({ key: 'custom', label, amount });
    }

    setFacilityRateErrors(nextErrors);
    return Object.keys(nextErrors).length ? null : rates;
  };

  const saveFacilityPhotoDraft = async (photo: FacilityPhotoDraft, facilityId: string): Promise<boolean> => {
    if (!photo.file) return false;
    try {
      const uploaded = await uploadBeachImageWithPath(
        photo.file,
        formData.id,
        'facilities',
        facilityUploadAbortControllerRef.current?.signal,
        (sizes) => {
          const sizeSummary = formatUploadSizeSummary(sizes);
          setFacilityPhotos((current) => current.map((item) => item.localId === photo.localId
            ? { ...item, sizeSummary, progress: 5 }
            : item));
        },
        (progress) => {
          setFacilityPhotos((current) => current.map((item) => item.localId === photo.localId
            ? { ...item, progress: 5 + Math.round(progress * 0.95), status: 'uploading' }
            : item));
        }
      );
      facilitySessionPhotosRef.current.set(uploaded.storagePath, null);
      if (facilityDiscardingRef.current) {
        await removeBeachImageByPath(uploaded.storagePath);
        return false;
      }
      const loadedImage = new window.Image();
      loadedImage.src = uploaded.imageUrl;
      await loadedImage.decode();
      if (facilityDiscardingRef.current) {
        await removeBeachImageByPath(uploaded.storagePath);
        return false;
      }
      const response = await fetch('/api/owner/beach/facility-photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beachid: formData.id,
          facilityid: facilityId,
          storagepath: uploaded.storagePath,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save facility photo.');
      facilitySessionPhotosRef.current.set(uploaded.storagePath, data.photo.id);
      setFacilityPhotos((current) => current.map((item) => item.localId === photo.localId
        ? {
            ...item,
            ...data.photo,
            localId: photo.localId,
            previewUrl: undefined,
            file: undefined,
            error: undefined,
            progress: 100,
            status: 'saved',
          }
        : item));
      setNewFacility((current) => ({ ...current, imageurl: facilityPhotos[0]?.imageurl || data.photo.imageurl }));
      setFacilities((current) => current.map((facility) => facility.id === facilityId
        ? {
            ...facility,
            imageurl: facility.photos?.length ? facility.imageurl : data.photo.imageurl,
            photos: [...(facility.photos || []), data.photo].sort((a, b) => (a.sortorder || 0) - (b.sortorder || 0)),
          }
        : facility));
      if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      return true;
    } catch (error) {
      if (!facilityDiscardingRef.current) {
        const message = error instanceof Error ? error.message : 'Failed to upload facility photo.';
        setFacilityPhotos((current) => current.map((item) => item.localId === photo.localId
          ? { ...item, status: 'error', error: message }
          : item));
        setFacilityModalStatus({ type: 'error', message });
      }
      return false;
    }
  };

  const handleFacilityPhotoFiles = async (files: File[]) => {
    if (!files.length) return;
    if (facilityPhotos.length + files.length > IMAGE_UPLOAD_CONFIG.maxPhotosPerItem) {
      setFacilityModalStatus({
        type: 'error',
        message: `A facility can have up to ${IMAGE_UPLOAD_CONFIG.maxPhotosPerItem} photos.`,
      });
      return;
    }
    for (const file of files) {
      try {
        await validateImageFile(file, 'resort');
      } catch (error: unknown) {
        setFacilityModalStatus({
          type: 'error',
          message: error instanceof Error ? error.message : 'Choose a JPG, PNG, or WebP photo.',
        });
        return;
      }
    }
    if (!newFacility.title?.trim()) {
      setFacilityFieldError('Facility name is required before adding photos.');
      return;
    }

    facilityHasChangesRef.current = true;
    facilityDiscardingRef.current = false;
    const controller = new AbortController();
    facilityUploadAbortControllerRef.current = controller;
    facilityUploadCompletionRef.current = new Promise<void>((resolve) => {
      facilityUploadCompletionResolveRef.current = resolve;
    });
    setFacilityModalStatus(null);
    setFacilityFieldError('');
    setUploadingFacilityPhotos(true);
    const drafts = files.map((file): FacilityPhotoDraft => ({
      localId: generateUUID(),
      imageurl: '',
      previewUrl: URL.createObjectURL(file),
      file,
      storagepath: '',
      progress: 0,
      status: 'uploading',
    }));
    setFacilityPhotos((current) => [...current, ...drafts]);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    try {
      let facilityId = editingFacilityId;
      if (facilityDiscardingRef.current) return;
      if (!facilityId) {
        const item = await saveCatalogItem<FacilityItem>('facility', {
          title: newFacility.title.trim(),
          category: newFacility.category || 'amenity',
          price: newFacility.price || '',
          description: newFacility.description || '',
          imageurl: newFacility.imageurl || '',
        });
        facilityId = item.id;
        facilityCreatedIdRef.current = item.id;
        setEditingFacilityId(item.id);
        setFacilities((current) => [...current, item]);
      }
      for (const draft of drafts) {
        if (facilityDiscardingRef.current) break;
        await saveFacilityPhotoDraft(draft, facilityId);
      }
    } catch (error) {
      if (!facilityDiscardingRef.current) {
        const message = error instanceof Error ? error.message : 'Failed to prepare facility photo upload.';
        setFacilityPhotos((current) => current.map((photo) => drafts.some((draft) => draft.localId === photo.localId)
          ? { ...photo, status: 'error', error: message }
          : photo));
        setFacilityModalStatus({ type: 'error', message });
      }
    } finally {
      setUploadingFacilityPhotos(false);
      facilityUploadAbortControllerRef.current = null;
      facilityUploadCompletionResolveRef.current?.();
      facilityUploadCompletionResolveRef.current = null;
      facilityUploadCompletionRef.current = null;
    }
  };

  const retryFacilityPhoto = async (photo: FacilityPhotoDraft) => {
    if (!photo.file || uploadingFacilityPhotos) return;
    const controller = new AbortController();
    facilityUploadAbortControllerRef.current = controller;
    facilityUploadCompletionRef.current = new Promise<void>((resolve) => {
      facilityUploadCompletionResolveRef.current = resolve;
    });
    setUploadingFacilityPhotos(true);
    setFacilityModalStatus(null);
    setFacilityPhotos((current) => current.map((item) => item.localId === photo.localId
      ? { ...item, progress: 0, status: 'uploading', error: undefined }
      : item));
    try {
      const createdFacility = editingFacilityId
        ? null
        : await saveCatalogItem<FacilityItem>('facility', {
          title: newFacility.title?.trim() || '',
          category: newFacility.category || 'amenity',
          price: newFacility.price || '',
          description: newFacility.description || '',
          imageurl: newFacility.imageurl || '',
        });
      const facilityId = editingFacilityId || createdFacility?.id;
      if (!facilityId) throw new Error('Facility listing could not be prepared for photo upload.');
      if (createdFacility) {
        facilityCreatedIdRef.current = createdFacility.id;
        setEditingFacilityId(createdFacility.id);
        setFacilities((current) => [...current, createdFacility]);
      }
      await saveFacilityPhotoDraft(photo, facilityId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to retry facility photo upload.';
      setFacilityPhotos((current) => current.map((item) => item.localId === photo.localId
        ? { ...item, status: 'error', error: message }
        : item));
      setFacilityModalStatus({ type: 'error', message });
    } finally {
      setUploadingFacilityPhotos(false);
      facilityUploadAbortControllerRef.current = null;
      facilityUploadCompletionResolveRef.current?.();
      facilityUploadCompletionResolveRef.current = null;
      facilityUploadCompletionRef.current = null;
    }
  };

  const removeFacilityPhoto = async (photo: FacilityPhotoDraft) => {
    facilityHasChangesRef.current = true;
    if (!photo.id) {
      if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      setFacilityPhotos((current) => current.filter((item) => item.localId !== photo.localId));
      return;
    }
    const uploadedThisSession = [...facilitySessionPhotosRef.current.values()].includes(photo.id);
    if (uploadedThisSession && editingFacilityId) {
      try {
        const params = new URLSearchParams({
          beachid: formData.id,
          facilityid: editingFacilityId,
          photo_id: photo.id,
        });
        const response = await fetch(`/api/owner/beach/facility-photos?${params}`, { method: 'DELETE' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Failed to remove facility photo.');
        for (const [path, id] of facilitySessionPhotosRef.current) {
          if (id === photo.id) facilitySessionPhotosRef.current.delete(path);
        }
      } catch (error) {
        setFacilityModalStatus({
          type: 'error',
          message: error instanceof Error ? error.message : 'Failed to remove facility photo.',
        });
        return;
      }
    } else {
      facilityStagedRemovalIdsRef.current.add(photo.id);
    }
    setFacilityPhotos((current) => current.filter((item) => item.localId !== photo.localId));
    setNewFacility((current) => ({ ...current, imageurl: facilityPhotos.filter((item) => item.localId !== photo.localId)[0]?.imageurl || '' }));
  };

  const reorderFacilityPhotos = (photos: FacilityPhotoDraft[]) => {
    facilityHasChangesRef.current = true;
    const orderedPhotos = photos.map((photo, sortorder) => ({ ...photo, sortorder }));
    setFacilityPhotos(orderedPhotos);
    setNewFacility((current) => ({
      ...current,
      imageurl: orderedPhotos[0]?.imageurl || current.imageurl,
    }));
  };

  const discardFacilityEditor = async () => {
    if (savingFacility || facilityDiscardingRef.current) return;
    facilityDiscardingRef.current = true;
    facilityUploadAbortControllerRef.current?.abort();
    await facilityUploadCompletionRef.current;
    try {
      if (facilityCreatedIdRef.current) {
        await deleteCatalogItem('facility', facilityCreatedIdRef.current);
        for (const [path, photoId] of facilitySessionPhotosRef.current) {
          if (!photoId) await removeBeachImageByPath(path);
        }
        setFacilities((current) => current.filter((facility) => facility.id !== facilityCreatedIdRef.current));
      } else if (editingFacilityId) {
        for (const [path, photoId] of facilitySessionPhotosRef.current) {
          if (photoId) {
            const params = new URLSearchParams({
              beachid: formData.id,
              facilityid: editingFacilityId,
              photo_id: photoId,
            });
            const response = await fetch(`/api/owner/beach/facility-photos?${params}`, { method: 'DELETE' });
            const data = await response.json();
            if (!response.ok) throw new Error(data.error || 'Failed to discard uploaded facility photos.');
          } else {
            await removeBeachImageByPath(path);
          }
        }
        if (facilityOriginalSnapshotRef.current) {
          setFacilities((current) => current.map((facility) => facility.id === editingFacilityId
            ? facilityOriginalSnapshotRef.current!
            : facility));
        }
      } else {
        for (const [path] of facilitySessionPhotosRef.current) await removeBeachImageByPath(path);
      }
      resetFacilityEditor();
    } catch (error) {
      facilityDiscardingRef.current = false;
      setFacilityModalStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'Failed to discard facility changes.',
      });
    }
  };

  const requestCloseFacilityEditor = () => {
    if (savingFacility) return;
    if (facilityHasChangesRef.current || uploadingFacilityPhotos) {
      setShowDiscardFacilityConfirmation(true);
      return;
    }
    void discardFacilityEditor();
  };
  facilityCloseRef.current = requestCloseFacilityEditor;

  useEffect(() => {
    if (!showAddFacility || savingFacility) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (showDiscardFacilityConfirmation) setShowDiscardFacilityConfirmation(false);
        else facilityCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showAddFacility, savingFacility, showDiscardFacilityConfirmation]);

  const handleGalleryFileSelection = async (file?: File) => {
    if (!file) return;

    if (formData.images.length >= IMAGE_UPLOAD_CONFIG.maxPhotosPerItem) {
      setToast({
        type: 'error',
        message: `A beach gallery can have up to ${IMAGE_UPLOAD_CONFIG.maxPhotosPerItem} photos.`,
      });
      return;
    }
    try {
      await validateImageFile(file, 'resort');
    } catch (error: unknown) {
      setToast({
        type: 'error',
        message: error instanceof Error ? error.message : 'Choose a JPG, PNG, or WebP image.',
      });
      return;
    }

    setGalleryFile(file);
    setGalleryPreview(URL.createObjectURL(file));
  };

  // Upload the selected gallery image after its preview is confirmed.
  const handlePhotoUpload = async () => {
    if (!galleryFile) return;

    setUploadingImage(true);
    try {
      let sizeSummary = '';
      const newImageUrl = await uploadImageFile(galleryFile, (summary) => {
        sizeSummary = summary;
      });
      const nextImages: BeachPhoto[] = [
        ...formData.images.map((img) =>
          typeof img === 'string'
            ? { category: 'gallery', caption: '', photo_url: img }
            : {
                category: img.category || 'gallery',
                caption: img.caption || '',
                photo_url: img.photo_url || ('url' in img && typeof img.url === 'string' ? img.url : ''),
                createdat: img.createdat,
              }
        ),
        {
          category: 'gallery',
          caption: galleryFile.name.replace(/\.[^/.]+$/, ''),
          photo_url: newImageUrl,
          createdat: new Date().toISOString(),
        },
      ];

      setFormData((prev) => ({ ...prev, images: nextImages }));
      setGalleryFile(null);
      setGalleryPreview('');
      setToast({ type: 'success', message: `Upload complete (${sizeSummary}).` });
    } catch (err: unknown) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : 'Image upload failed.' });
    } finally {
      setUploadingImage(false);
    }
  };

  // Profile Upload Handler
  const handleProfileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingProfile(true);
    try {
      let sizeSummary = '';
      const url = await uploadImageFile(file, (summary) => {
        sizeSummary = summary;
      });
      setFormData((prev) => ({ ...prev, profile_image: url }));
      setToast({ type: 'success', message: `Upload complete (${sizeSummary}).` });
    } catch (err: unknown) {
      setToast({ type: 'error', message: err instanceof Error ? err.message : 'Image upload failed.' });
    } finally {
      setUploadingProfile(false);
      e.target.value = '';
    }
  };

  // Cover Upload Handler
  const handleCoverPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!coverImageSrc || !coverNaturalSize.width || !coverNaturalSize.height) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = parseCoverImagePosition(formData.cover_image_position);
    const scale = Math.max(bounds.width / coverNaturalSize.width, bounds.height / coverNaturalSize.height);
    coverDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      positionX: position.x,
      positionY: position.y,
      overflowX: Math.max(0, coverNaturalSize.width * scale - bounds.width),
      overflowY: Math.max(0, coverNaturalSize.height * scale - bounds.height),
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setCoverIsDragging(true);
  };

  const handleCoverPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = coverDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    const newX = drag.overflowX > 1 ? Math.max(0, Math.min(100, drag.positionX - 100 * dx / drag.overflowX)) : drag.positionX;
    const newY = drag.overflowY > 1 ? Math.max(0, Math.min(100, drag.positionY - 100 * dy / drag.overflowY)) : drag.positionY;
    setFormData((previous) => ({ ...previous, cover_image_position: formatCoverImagePosition(newX, newY) }));
  };

  const handleCoverPointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (coverDragRef.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    coverDragRef.current = null;
    setCoverIsDragging(false);
  };

  const handleCoverKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const increments: Record<string, [number, number]> = {
      ArrowLeft: [3, 0],
      ArrowUp: [0, 3],
      ArrowRight: [-3, 0],
      ArrowDown: [0, -3],
    };
    const increment = increments[event.key];
    if (!increment || !coverImageSrc) return;
    event.preventDefault();
    const position = parseCoverImagePosition(formData.cover_image_position);
    const newX = Math.max(0, Math.min(100, position.x + increment[0]));
    const newY = Math.max(0, Math.min(100, position.y + increment[1]));
    setFormData((previous) => ({ ...previous, cover_image_position: formatCoverImagePosition(newX, newY) }));
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCoverUploadError('');
    setCoverSaveError('');
    setUploadingCover(true);
    try {
      await validateImageFile(file, 'resort');
      replaceCoverPreviewUrl(URL.createObjectURL(file));
      setCoverNaturalSize({ width: 0, height: 0 });
      setFormData((prev) => ({ ...prev, cover_image_position: DEFAULT_COVER_IMAGE_POSITION }));
      let sizeSummary = '';
      const url = await uploadImageFile(file, (summary) => {
        sizeSummary = summary;
      });
      setFormData((prev) => ({
        ...prev,
        cover_image: url,
        cover_image_position: DEFAULT_COVER_IMAGE_POSITION,
      }));
      setToast({ type: 'success', message: `Upload complete (${sizeSummary}).` });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Image upload failed.';
      setCoverUploadError(message);
      setToast({ type: 'error', message });
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  // Create Facebook-Style Resort Post
  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostCaption.trim() && !newPostImage) {
      setToast({ type: 'error', message: 'Please fill in all fields.' });
      return;
    }

    try {
      const post = await saveCatalogItem<ResortPost>('post', {
        caption: newPostCaption.trim(),
        imageurl: newPostImage || '',
      });
      setResortPosts((current) => [post, ...current]);
      setNewPostCaption('');
      setNewPostImage(null);
      setToast({ type: 'success', message: 'Submitted successfully!' });
    } catch (error) {
      setToast({ type: 'error', message: 'Submission failed.' });
    }
  };

  // Photo Delete Handler
  const handleDeletePhoto = async (index: number) => {
    if (!await confirmAction({ title: 'Delete Photo', message: 'Are you sure you want to delete this photo?' })) return;
    const updated = formData.images.filter((_, i) => i !== index);
    setFormData((prev) => ({ ...prev, images: updated }));
    setToast({ type: 'delete', message: 'Deleted successfully!' });
  };

  const loadTourRequest = React.useCallback(async (beachId: string, force = false) => {
    if (!beachId) return;
    const cached = tourCacheRef.current.get(beachId);
    if (!force && cached && Date.now() - cached.fetchedAt < 60_000) {
      setTourRequest(cached.request);
      setTourUrl(cached.request?.requestedtoururl || '');
      setTourNote(cached.request?.requesternote || '');
      return;
    }

    try {
      const response = await fetch(`/api/owner/beach/tour-request?beachid=${encodeURIComponent(beachId)}`, {
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load tour status.');
      const record = (result.request || null) as TourRequestData | null;
      tourCacheRef.current.set(beachId, { request: record, fetchedAt: Date.now() });
      setTourRequest(record);
      setTourUrl(record?.requestedtoururl || '');
      setTourNote(record?.requesternote || '');
    } catch (error) {
      setToast({ type: 'error', message: error instanceof Error ? error.message : 'Could not load tour status.' });
    }
  }, []);

  useEffect(() => {
    if (!formData.id) return;
    void loadTourRequest(formData.id, true);
    const refreshIfStale = () => {
      const cached = tourCacheRef.current.get(formData.id);
      if (!cached || Date.now() - cached.fetchedAt >= 60_000) {
        void loadTourRequest(formData.id, true);
      }
    };
    window.addEventListener('focus', refreshIfStale);
    return () => window.removeEventListener('focus', refreshIfStale);
  }, [formData.id, loadTourRequest]);

  const handleTourAction = async (action: 'save' | 'submit_for_review') => {
    if (tourActionInFlightRef.current) return;
    if (action === 'save' && !tourUrl.trim()) {
      setTourValidationAttempted(true);
      window.requestAnimationFrame(() => document.getElementById('tour-link')?.focus());
      return;
    }
    tourActionInFlightRef.current = true;
    setTourBusy(true);
    setTourSaveError(false);
    try {
      const response = await fetch('/api/owner/beach/tour-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          beachid: formData.id,
          requestedtoururl: tourUrl,
          requesternote: tourNote,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update your tour.');
      notifyRealtimeSync('requests');
      const record = result.request as TourRequestData;
      tourCacheRef.current.set(formData.id, { request: record, fetchedAt: Date.now() });
      tourHistoryCacheRef.current.delete(record.id);
      setTourHistory([]);
      setTourRequest(record);
      setTourUrl(record.requestedtoururl);
      setTourNote(record.requesternote || '');
      setTourValidationAttempted(false);
      if (action === 'save') {
        setToast({ type: 'success', message: 'Changes Saved' });
      }
    } catch (error) {
      console.error('Virtual tour request could not be saved:', error);
      setTourSaveError(true);
    } finally {
      tourActionInFlightRef.current = false;
      setTourBusy(false);
    }
  };

  const loadTourHistory = async () => {
    if (!formData.id || !tourRequest) return;
    const cached = tourHistoryCacheRef.current.get(tourRequest.id);
    if (cached) {
      setTourHistory(cached);
      return;
    }
    setTourHistoryLoading(true);
    try {
      const response = await fetch(
        `/api/owner/beach/tour-request/history?beachid=${encodeURIComponent(formData.id)}`,
        { cache: 'no-store' }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not load tour history.');
      const history = (result.history || []) as TourHistoryItem[];
      tourHistoryCacheRef.current.set(tourRequest.id, history);
      setTourHistory(history);
    } catch (error) {
      setToast({ type: 'error', message: error instanceof Error ? error.message : 'Could not load tour history.' });
      setTourHistoryExpanded(false);
    } finally {
      setTourHistoryLoading(false);
    }
  };

  const handleAddCottage = () => {
    setEditingCottageId(null);
    cottageEditorIdRef.current = null;
    createdCottageIdRef.current = null;
    cottageOriginalSnapshotRef.current = null;
    cottageNeedsLegacyRestoreRef.current = false;
    cottageSessionPhotoIdsRef.current.clear();
    cottageAllSessionPhotoIdsRef.current.clear();
    cottageSessionStoragePathsRef.current.clear();
    cottageStagedRemovalIdsRef.current.clear();
    cottageHasChangesRef.current = false;
    cottageDiscardingRef.current = false;
    setCottageModalStatus(null);
    setCottageFieldErrors({});
    setCottagePhotos([]);
    setNewCottage({ name: '', price: '', capacity: '', description: '', imageurl: '' });
    setShowAddCottage(true);
  };

  const catalogErrorState = catalogLoadError ? (
    <div className="ui-card flex flex-col items-center gap-3 px-5 py-8 text-center">
      <p role="alert" className="ui-feedback-error rounded-lg px-3 py-2">
        We couldn&apos;t load these listings. Please try again.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="btn-secondary"
      >
        Try again
      </button>
    </div>
  ) : null;

  if (loading) {
    if (!showSkeleton) {
      return <div className="min-h-[60vh]" aria-hidden="true" />;
    }
    if (activeTab === 'cottages' || activeTab === 'facilities') {
      const cardType = activeTab === 'cottages' ? 'cottage' : 'facility';
      return (
        <div className="mx-auto max-w-5xl space-y-4 px-3.5 py-8 sm:px-5" aria-busy="true">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-2">
              <div className="skeleton h-6 w-48" />
              <div className="skeleton h-4 w-64 max-w-full" />
            </div>
            <div className="skeleton h-11 w-32 shrink-0 !rounded-xl" />
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[0, 1].map((index) => (
              <OwnerCatalogCardSkeleton key={index} type={cardType} />
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-5 max-w-5xl mx-auto pb-20" aria-busy="true" aria-label="Loading beach management">
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3, 4].map((idx) => (
            <div key={idx} className="skeleton h-10 w-24 !rounded-full" />
          ))}
        </div>
        <div className="ui-card container-box space-y-4">
          <div className="skeleton h-6 w-48" />
          <div className="skeleton h-11 w-full !rounded-xl" />
          <div className="skeleton h-28 w-full !rounded-xl" />
          <div className="skeleton h-11 w-1/2 !rounded-xl" />
        </div>
      </div>
    );
  }

  const tourSteps: Array<{ status: TourRequestData['status']; label: string }> = [
    { status: 'in_progress', label: 'In progress' },
    { status: 'review', label: 'Review' },
    { status: 'approved', label: 'Approved' },
  ];
  const currentTourStatus = tourRequest?.status || 'in_progress';
  const currentTourStep = tourSteps.findIndex((step) => step.status === currentTourStatus);
  const tourHelperText: Record<TourRequestData['status'], string> = {
    in_progress: 'Upload your 360 photos, then submit for review.',
    review: 'An admin is reviewing your tour.',
    approved: 'Your tour is live.',
  };
  const tourUpdatedAt = tourRequest?.updatedat || tourRequest?.statusupdatedat;
  const handleMainSave = () => {
    void handleSave();
  };
  const handleCoverDiscard = () => {
    setFormData((previous) => ({
      ...previous,
      cover_image: effectiveMainBaseline.formData.cover_image,
      cover_image_position: effectiveMainBaseline.formData.cover_image_position,
    }));
    replaceCoverPreviewUrl(null);
    setCoverUploadError('');
    setCoverSaveError('');
  };
  const handleCoverSave = async () => {
    setCoverSaveError('');
    const saved = await handleSave(rules, { keepCurrentTab: true });
    if (saved) {
      replaceCoverPreviewUrl(null);
    } else {
      const errorMessage = saveErrorDetailRef.current;
      setCoverSaveError(/coverimageposition|schema cache/i.test(errorMessage)
        ? 'The database is missing the cover-position migration. Apply 20261206_cover_image_position.sql, then try again.'
        : errorMessage || 'Could not save your cover. Please try again.');
    }
  };
  const previewFees = [
    formData.entrance_fee_adults,
    formData.entrance_fee_children,
    formData.entrance_fee_senior,
  ]
    .map((fee) => fee.trim())
    .filter((fee) => fee !== '')
    .map(Number)
    .filter((fee) => Number.isFinite(fee) && fee >= 0);
  const lowestEntranceFee = previewFees.length > 0 ? Math.min(...previewFees) : null;
  const openDayCount = DEFAULT_DAYS.filter((day) =>
    schedule[day]?.isOpen && schedule[day]?.openTime && schedule[day]?.closeTime
  ).length;
  const todayKey = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
  const todaySchedule = schedule[todayKey];
  const todayHours = todaySchedule?.isOpen && todaySchedule.openTime && todaySchedule.closeTime
    ? `${todaySchedule.openTime} – ${todaySchedule.closeTime}`
    : 'Closed today';
  const previewCoordinates = getValidBeachCoordinates(formData.latitude, formData.longitude);
  const previewBeach: BeachRecord | null = beach && previewCoordinates
    ? {
        ...beach,
        name: formData.name,
        description: formData.description,
        location: formData.location,
        latitude: previewCoordinates.latitude,
        longitude: previewCoordinates.longitude,
        cover_image: formData.cover_image || null,
        entrance_fee_adults: formData.entrance_fee_adults || null,
        entrance_fee_children: formData.entrance_fee_children || null,
        entrance_fee_senior: formData.entrance_fee_senior || null,
        openinghours: formatSchedulePayload(),
      }
    : null;
  const previewInputClass = 'min-h-[44px] w-full rounded-[14px] border-[1.5px] border-[#D9D3C7] bg-[#FFFFFF] px-3.5 text-sm text-[#0F3A63] placeholder:text-[#6B6558]/70 focus:border-[#0F3A63] focus-visible:!outline-2 focus-visible:!outline-[#0F3A63] focus-visible:!outline-offset-2 transition-colors';
  const previewLabelClass = 'block text-sm font-semibold text-[#0F3A63]';
  const showSavedState = justSaved && basicChangedFields === 0 && !saving && !saveError && Object.keys(errors).length === 0;
  const headerPillVisible = saving || showSavedState || Object.keys(errors).length > 0 || Boolean(saveError);
  const headerPillClass = saving
    ? 'bg-[#F1E7D6] text-[#6B4A00]'
    : showSavedState
      ? 'bg-[#E4F5EC] text-[#14653F]'
      : 'bg-[#FFFFFF] border border-[#C0392B] text-[#C0392B]';
  const headerPillLabel = saving
    ? 'Saving changes...'
    : showSavedState
      ? 'Changes saved'
      : Object.keys(errors).length > 0
        ? 'Check highlighted fields'
        : 'Changes not saved';

  return (
    <div
      data-owner-dashboard
      data-owner-unsaved={hasPendingChanges ? 'true' : 'false'}
      className="-mx-7 -my-6 sm:-m-6 lg:-m-8 min-h-full bg-[#FAF5EE] px-4 py-6 sm:p-6 lg:p-8 font-[family-name:var(--font-inter)] text-[#0F3A63]"
    >
      <div className="mx-auto flex min-h-full max-w-6xl flex-col space-y-6 pb-8">
      
      {/* ── Floating Message Banner (Centered, slim, standard production level) ── */}
      {toast && (
        <div
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-1.5 sm:px-5 sm:py-2 rounded-full shadow-lg max-w-[90vw] animate-in fade-in slide-in-from-top-3 duration-300 text-white font-semibold text-[length:var(--font-feedback)] tracking-wide text-center pointer-events-none ${
            toast.type === 'delete'
              ? 'bg-[#C0392B]'
              : toast.type === 'success'
              ? 'bg-[#14653F]'
              : 'bg-[#C0392B]'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-white flex-shrink-0" />
          ) : toast.type === 'delete' ? (
            <Trash2 className="w-3.5 h-3.5 text-white flex-shrink-0" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-white flex-shrink-0" />
          )}
          <span className="truncate">{toast.message}</span>
        </div>
      )}

      {/* ── Header: Manage information ── */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#6B6558]">
            Keep your public beach listing up to date.
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-poppins)] text-[28px] sm:text-[32px] font-bold tracking-tight text-[#0F3A63]">
            Manage information
          </h1>
        </div>
        {headerPillVisible && (
          <span
            role={saveError || Object.keys(errors).length > 0 ? 'alert' : 'status'}
            aria-live="polite"
            className={`inline-flex min-h-[36px] items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold ${headerPillClass}`}
          >
            {saving ? (
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" />
            ) : showSavedState ? (
              <Check aria-hidden="true" className="h-3.5 w-3.5" />
            ) : null}
            <span>{headerPillLabel}</span>
          </span>
        )}
      </header>

      <TabBar
        tabs={[
          { key: 'basic', label: 'Basic info' },
          { key: 'cottages', label: 'Cottages', badge: String(cottages.length) },
          { key: 'facilities', label: 'Facilities', badge: String(validFacilities.length) },
          { key: 'hours', label: 'Schedule' },
          { key: 'photos', label: 'Updates' },
          { key: 'dos', label: "Do's & Don'ts" },
          { key: 'tour', label: '360° Tour', badge: tourRequest ? (currentTourStatus === 'in_progress' ? 'In progress' : currentTourStatus === 'review' ? 'Review' : 'Approved') : undefined },
        ]}
        active={activeTab}
        onChange={(key) => {
          if (hasPendingChanges && key !== activeTab) {
            void confirmAction({ title: 'Discard changes?', message: 'You have unsaved changes. Discard them before switching tabs?' }).then((confirmed) => {
              if (!confirmed) return;
              discardMainChanges();
              discardTourChanges();
              setActiveTab(key as typeof activeTab);
              if (key === 'tour' && formData.id) void loadTourRequest(formData.id);
            });
            return;
          }
          setActiveTab(key as typeof activeTab);
          if (key === 'tour' && formData.id) void loadTourRequest(formData.id);
        }}
      />

      {/* ── TAB 1: BASIC INFO ── */}
      {activeTab === 'basic' && (
        <section
          id="owner-panel-basic"
          role="tabpanel"
          aria-labelledby="owner-tab-basic"
          aria-busy={saving}
          className="flex flex-1 flex-col gap-5"
        >
          {/* Live Cover Banner Preview */}
          <article
            aria-label="Live public listing cover preview"
            className="relative flex min-h-[260px] w-full flex-col justify-end overflow-hidden rounded-[28px] border border-[#E8E2D8] bg-[#0F3A63]"
          >
            {formData.cover_image ? (
              <Image
                src={formData.cover_image}
                alt={`${formData.name.trim() || 'Resort'} cover photo`}
                fill
                unoptimized
                className="object-cover"
                style={{ objectPosition: formData.cover_image_position }}
              />
            ) : (
              <div
                aria-hidden="true"
                className="absolute inset-0 flex items-center justify-center bg-[#0F3A63]"
              >
                <div className="flex flex-col items-center gap-2 text-[#FAF5EE]/40">
                  <Camera className="h-9 w-9" />
                  <span className="text-xs font-medium">No cover photo uploaded yet</span>
                </div>
              </div>
            )}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#0F3A63] via-[#0F3A63]/75 to-[#0F3A63]/15"
            />
            <div className="relative z-10 flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
              <div className="min-w-0 space-y-2.5">
                <h2 className="font-[family-name:var(--font-poppins)] text-2xl sm:text-[30px] font-bold leading-tight text-white">
                  {formData.name.trim() || 'Resort name'}
                </h2>
                <p className="flex items-center gap-2 text-sm text-white">
                  <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-[#F5B84A]" />
                  <span className="truncate">{formData.location.trim() || 'Location not set'}</span>
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <span className="inline-flex min-h-[32px] items-center rounded-full bg-[#FBEBCB] px-3.5 py-1 text-xs font-semibold text-[#3B2A00]">
                    {lowestEntranceFee === null
                      ? 'Entrance fee not set'
                      : lowestEntranceFee === 0
                        ? 'Free entry'
                        : `Entrance from ₱${new Intl.NumberFormat('en-PH', { maximumFractionDigits: 2 }).format(lowestEntranceFee)}`}
                  </span>
                  <span className="inline-flex min-h-[32px] items-center rounded-full bg-[#DDF1F1] px-3.5 py-1 text-xs font-semibold text-[#0F4A52]">
                    {openDayCount === DEFAULT_DAYS.length ? 'Open daily' : todayHours}
                  </span>
                </div>
              </div>
              <div className="shrink-0 space-y-1 sm:text-right">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/90">
                  HOW TOURISTS SEE YOU
                </p>
                <p className="text-xs text-white/80">
                  Updates as you type. Preview only.
                </p>
              </div>
            </div>
          </article>

          {/* Bento Grid of White Tiles */}
          <fieldset disabled={saving} className="contents">
            <div className="grid grid-cols-1 gap-4 md:grid-flow-dense md:grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))]">
              {/* 1. Resort details (wide) */}
              <section className="rounded-[24px] border border-[#E8E2D8] bg-[#FFFFFF] p-5 sm:p-6 md:col-span-2">
                <header>
                  <h2 className="font-[family-name:var(--font-poppins)] text-lg font-bold text-[#0F3A63]">
                    Resort details
                  </h2>
                  <p className="mt-1 text-sm text-[#6B6558]">
                    The name and highlights tourists see first.
                  </p>
                </header>

                <div className="mt-5 space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="basic-resort-name" className={previewLabelClass}>
                      Resort establishment name <span className="text-[#C0392B]">*</span>
                    </label>
                    <input
                      id="basic-resort-name"
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => {
                        setFormData((current) => ({ ...current, name: e.target.value }));
                        clearValidationError('name');
                      }}
                      data-dirty={isFormFieldDirty('name')}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={errors.name ? 'basic-resort-name-error' : undefined}
                      placeholder="Enter your resort name"
                      className={`${previewInputClass} ${
                        errors.name ? 'border-[#C0392B] focus:border-[#C0392B]' : ''
                      }`}
                    />
                    {errors.name && (
                      <p id="basic-resort-name-error" role="alert" className="text-xs font-medium text-[#C0392B]">
                        {errors.name}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <label htmlFor="basic-description" className={previewLabelClass}>
                        Description &amp; highlights
                      </label>
                      <span className="text-xs font-medium tabular-nums text-[#6B6558]">
                        {formData.description.length} characters
                      </span>
                    </div>
                    <textarea
                      id="basic-description"
                      rows={4}
                      value={formData.description}
                      onChange={(e) => {
                        const description = e.target.value;
                        setFormData((current) => ({ ...current, description }));
                      }}
                      data-dirty={isFormFieldDirty('description')}
                      placeholder="Describe what makes your beach unique, sea condition, sand quality, and guest policies..."
                      className={`${previewInputClass} min-h-[128px] resize-y py-3 leading-6`}
                    />
                  </div>
                </div>
              </section>

              {/* 2. Location */}
              <section className="flex flex-col justify-between gap-4 rounded-[24px] border border-[#E8E2D8] bg-[#FFFFFF] p-5 sm:p-6">
                <div>
                  <h2 className="font-[family-name:var(--font-poppins)] text-lg font-bold text-[#0F3A63]">
                    Location
                  </h2>

                  <div className="mt-4 rounded-[18px] border border-[#E8E2D8] bg-[#FAF5EE] p-4">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FBEBCB] text-[#3B2A00]"
                      >
                        <MapPin className="h-5 w-5 text-[#F5B84A]" fill="#F5B84A" stroke="#3B2A00" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#0F3A63]">
                          {hasMapPin ? 'Map pin set' : 'Map pin not set'}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-xs text-[#6B6558]">
                          {hasMapPin ? `${formData.latitude}, ${formData.longitude}` : 'Tap below to choose pin'}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        aria-expanded={showMapPreview}
                        onClick={() => setShowMapPreview((visible) => !visible)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#D9D3C7] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#0F3A63] hover:bg-[#FAF5EE] focus-visible:outline-2 focus-visible:outline-[#0F3A63] focus-visible:outline-offset-2 cursor-pointer"
                      >
                        {showMapPreview ? 'Hide map preview' : 'Show map preview'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLocationPicker(true)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#0F3A63] px-4 text-xs font-semibold text-white hover:bg-[#0F3A63]/90 focus-visible:outline-2 focus-visible:outline-[#0F3A63] focus-visible:outline-offset-2 cursor-pointer"
                      >
                        <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>{hasMapPin ? 'Request pin change' : 'Set map pin'}</span>
                      </button>
                    </div>
                  </div>

                  {showMapPreview && (
                    <div className="mt-3 h-48 overflow-hidden rounded-[16px] border border-[#E8E2D8] bg-[#FAF5EE]">
                      {previewBeach && previewCoordinates ? (
                        <MapView
                          beaches={[previewBeach]}
                          center={[previewCoordinates.latitude, previewCoordinates.longitude]}
                          zoom={14}
                          selectedBeachId={formData.id || null}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center px-5 text-center text-xs text-[#6B6558]">
                          Set a valid map pin to preview this location.
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="basic-location" className={previewLabelClass}>
                    Address <span className="text-[#C0392B]">*</span>
                  </label>
                  <input
                    id="basic-location"
                    type="text"
                    required
                    value={formData.location}
                    onChange={(e) => {
                      setFormData({ ...formData, location: e.target.value });
                      clearValidationError('location');
                    }}
                    data-dirty={isFormFieldDirty('location')}
                    aria-invalid={Boolean(errors.location)}
                    aria-describedby={errors.location ? 'basic-location-error' : 'basic-location-hint'}
                    placeholder="Binongkalan, Catmon, Cebu"
                    className={`${previewInputClass} ${
                      errors.location ? 'border-[#C0392B] focus:border-[#C0392B]' : ''
                    }`}
                  />
                  {errors.location ? (
                    <p id="basic-location-error" role="alert" className="text-xs font-medium text-[#C0392B]">
                      {errors.location}
                    </p>
                  ) : (
                    <p id="basic-location-hint" className="text-xs leading-relaxed text-[#6B6558]">
                      Barangay, municipality, province. Moving the map pin needs admin approval.
                    </p>
                  )}
                </div>
              </section>

              {/* 3. Admission rates (wide) */}
              <section className="rounded-[24px] border border-[#E8E2D8] bg-[#FFFFFF] p-5 sm:p-6 md:col-span-2">
                <header>
                  <h2 className="font-[family-name:var(--font-poppins)] text-lg font-bold text-[#0F3A63]">
                    Admission rates
                  </h2>
                  <p className="mt-1 text-sm text-[#6B6558]">
                    Entrance fee per person. Enter 0 for free entry.
                  </p>
                </header>

                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    {
                      id: 'basic-fee-adults',
                      label: 'Adult',
                      field: 'entrance_fee_adults' as const,
                    },
                    {
                      id: 'basic-fee-children',
                      label: 'Children',
                      field: 'entrance_fee_children' as const,
                    },
                    {
                      id: 'basic-fee-senior',
                      label: 'Senior citizen',
                      field: 'entrance_fee_senior' as const,
                    },
                  ].map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-[18px] border bg-[#FAF5EE] p-4 transition-colors focus-within:border-[#0F3A63] focus-within:ring-2 focus-within:ring-[#0F3A63]/20 ${
                        errors[item.field] ? 'border-[#C0392B]' : 'border-[#E8E2D8]'
                      }`}
                    >
                      <label htmlFor={item.id} className="block text-xs font-semibold text-[#6B6558]">
                        {item.label}
                      </label>
                      <div className="mt-1.5 flex items-baseline gap-1.5">
                        <span
                          aria-hidden="true"
                          className="font-[family-name:var(--font-poppins)] text-2xl sm:text-[28px] font-bold text-[#0F3A63]"
                        >
                          ₱
                        </span>
                        <input
                          id={item.id}
                          type="number"
                          min="0"
                          step="0.01"
                          value={formData[item.field]}
                          aria-invalid={Boolean(errors[item.field])}
                          aria-describedby={errors[item.field] ? `${item.id}-error` : undefined}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData((current) => ({ ...current, [item.field]: val }));
                            clearValidationError(item.field);
                          }}
                          data-dirty={isFormFieldDirty(item.field)}
                          placeholder="0"
                          className="min-h-[44px] w-full bg-transparent font-[family-name:var(--font-poppins)] text-2xl sm:text-[28px] font-bold text-[#0F3A63] tabular-nums placeholder:text-[#6B6558]/50 focus:!outline-none"
                        />
                      </div>
                      {errors[item.field] && (
                        <p id={`${item.id}-error`} role="alert" className="mt-1 text-xs font-medium text-[#C0392B]">
                          {errors[item.field]}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFormData((current) => ({
                        ...current,
                        entrance_fee_children: current.entrance_fee_adults,
                        entrance_fee_senior: current.entrance_fee_adults,
                      }));
                      setErrors((current) => {
                        const next = { ...current };
                        delete next.entrance_fee_children;
                        delete next.entrance_fee_senior;
                        return next;
                      });
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#D9D3C7] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#0F3A63] hover:bg-[#FAF5EE] focus-visible:outline-2 focus-visible:outline-[#0F3A63] focus-visible:outline-offset-2 cursor-pointer"
                  >
                    Same price for everyone
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData((current) => ({
                        ...current,
                        entrance_fee_adults: '0',
                        entrance_fee_children: '0',
                        entrance_fee_senior: '0',
                      }));
                      setErrors((current) => {
                        const next = { ...current };
                        delete next.entrance_fee_adults;
                        delete next.entrance_fee_children;
                        delete next.entrance_fee_senior;
                        return next;
                      });
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#D9D3C7] bg-[#FFFFFF] px-4 text-xs font-semibold text-[#0F3A63] hover:bg-[#FAF5EE] focus-visible:outline-2 focus-visible:outline-[#0F3A63] focus-visible:outline-offset-2 cursor-pointer"
                  >
                    Free entry
                  </button>
                </div>
              </section>

              {/* 4. Online presence [OPTIONAL] */}
              <section className="rounded-[24px] border border-[#E8E2D8] bg-[#FFFFFF] p-5 sm:p-6">
                <header className="flex flex-wrap items-center gap-2">
                  <h2 className="font-[family-name:var(--font-poppins)] text-lg font-bold text-[#0F3A63]">
                    Online presence
                  </h2>
                  <span className="inline-flex items-center rounded-full bg-[#F1E7D6] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#6B4A00]">
                    Optional
                  </span>
                </header>

                <div className="mt-4 space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="basic-facebook" className={previewLabelClass}>
                      Facebook page
                    </label>
                    <div className="relative">
                      <Link2 aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F3A63]" />
                      <input
                        id="basic-facebook"
                        type="url"
                        value={formData.facebookurl}
                        onChange={(e) => setFormData({ ...formData, facebookurl: e.target.value })}
                        data-dirty={isFormFieldDirty('facebookurl')}
                        placeholder="https://facebook.com/your-page"
                        className={`${previewInputClass} pl-10`}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="basic-instagram" className={previewLabelClass}>
                      Instagram or website
                    </label>
                    <div className="relative">
                      <Link2 aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#0F3A63]" />
                      <input
                        id="basic-instagram"
                        type="url"
                        value={formData.instagramurl}
                        onChange={(e) => setFormData({ ...formData, instagramurl: e.target.value })}
                        data-dirty={isFormFieldDirty('instagramurl')}
                        placeholder="https://instagram.com/your-page"
                        className={`${previewInputClass} pl-10`}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* 5. Contact */}
              <section className="col-span-full rounded-[24px] border border-[#E8E2D8] bg-[#FFFFFF] p-5 sm:p-6">
                <header>
                  <h2 className="font-[family-name:var(--font-poppins)] text-lg font-bold text-[#0F3A63]">
                    Contact
                  </h2>
                  <p className="mt-1 text-sm text-[#6B6558]">
                    How tourists can reach you.
                  </p>
                </header>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="basic-contactphone" className={previewLabelClass}>
                      Mobile number
                    </label>
                    <div
                      className={`flex min-h-[44px] w-full items-center overflow-hidden rounded-[14px] border-[1.5px] bg-[#FFFFFF] focus-within:border-[#0F3A63] focus-within:ring-2 focus-within:ring-[#0F3A63]/20 ${
                        errors.contactphone ? 'border-[#C0392B]' : 'border-[#D9D3C7]'
                      }`}
                    >
                      <span className="flex min-h-[44px] items-center border-r border-[#E8E2D8] bg-[#FAF5EE] px-3.5 text-sm font-semibold text-[#0F3A63]">
                        +63
                      </span>
                      <input
                        id="basic-contactphone"
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={10}
                        value={formData.contactphone}
                        onChange={(e) => {
                          let cleaned = e.target.value.replace(/\D/g, '');
                          if (cleaned.startsWith('0')) cleaned = cleaned.substring(1);
                          cleaned = cleaned.slice(0, 10);
                          setFormData((current) => ({ ...current, contactphone: cleaned }));
                          clearValidationError('contactphone');
                        }}
                        data-dirty={isFormFieldDirty('contactphone')}
                        placeholder="9123456789"
                        aria-invalid={Boolean(errors.contactphone)}
                        aria-describedby={errors.contactphone ? 'basic-contactphone-error' : 'basic-contactphone-helper'}
                        className="min-h-[44px] w-full min-w-0 bg-transparent px-3 text-sm text-[#0F3A63] placeholder:text-[#6B6558]/70 focus:!outline-none"
                      />
                    </div>
                    {errors.contactphone ? (
                      <p id="basic-contactphone-error" role="alert" className="text-xs font-medium text-[#C0392B]">
                        {errors.contactphone}
                      </p>
                    ) : (
                      <p id="basic-contactphone-helper" className="text-xs text-[#6B6558]">
                        10-digit number, no leading 0.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="basic-contactemail" className={previewLabelClass}>
                      Public email
                    </label>
                    <input
                      id="basic-contactemail"
                      type="email"
                      value={formData.contactemail}
                      onChange={(e) => {
                        setFormData((current) => ({ ...current, contactemail: e.target.value }));
                        clearValidationError('contactemail');
                      }}
                      data-dirty={isFormFieldDirty('contactemail')}
                      aria-invalid={Boolean(errors.contactemail)}
                      aria-describedby={errors.contactemail ? 'basic-contactemail-error' : undefined}
                      placeholder="name@example.com"
                      className={`${previewInputClass} ${
                        errors.contactemail ? 'border-[#C0392B] focus:border-[#C0392B]' : ''
                      }`}
                    />
                    {errors.contactemail && (
                      <p id="basic-contactemail-error" role="alert" className="text-xs font-medium text-[#C0392B]">
                        {errors.contactemail}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </fieldset>

          <FloatingSaveBar
            dirty={basicChangedFields > 0}
            saving={saving}
            saved={showSavedState}
            error={saveError}
            validationErrorCount={Object.keys(errors).length}
            changedFieldCount={basicChangedFields}
            onDiscard={discardMainChanges}
            onSave={handleMainSave}
          />
        </section>
      )}

      {/* ── TAB 2: COTTAGES & TABLES (Built-in Peso ₱ sign, PNG/JPG upload only) ── */}
      {activeTab === 'cottages' && (
        <div className="space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="ui-card-title">
                  Cottages &amp; Tables
                </h2>
                <p className="mt-1 ui-card-body">
                  {cottages.length === 0
                    ? 'No cottages listed yet.'
                    : `${cottages.length} cottage${cottages.length === 1 ? '' : 's'} listed. Tap a card to see all its photos.`}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddCottage}
                className="btn-primary shrink-0"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                <span>Add cottage</span>
              </button>
            </div>

            {/* Cottage Cards Grid */}
            {catalogErrorState || (cottages.length === 0 ? (
              <EmptyState
                icon={<Camera aria-hidden="true" className="h-8 w-8" />}
                title="No cottages yet"
                description="Add a cottage to show guests its photos, capacity, and daily rate."
                action={
                  <button
                    type="button"
                    onClick={handleAddCottage}
                    className="btn-primary"
                  >
                    <Plus aria-hidden="true" className="h-4 w-4" />
                    Add cottage
                  </button>
                }
                className="bg-[var(--color-surface)]"
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {cottages.map((item) => (
                  <CottageCard
                    key={item.id}
                    ownerDashboard
                    name={item.name}
                    imageUrl={item.imageurl}
                    photoCount={item.photos?.length || (item.imageurl ? 1 : 0)}
                    price={item.price}
                    priceSuffix="/ day"
                    capacity={item.capacity}
                    description={item.description}
                    onView={() => setViewingCottagePhotos(item)}
                    onEdit={() => {
                      setEditingCottageId(item.id);
                      cottageEditorIdRef.current = item.id;
                      createdCottageIdRef.current = null;
                      cottageOriginalSnapshotRef.current = item;
                      cottageNeedsLegacyRestoreRef.current = false;
                      cottageSessionPhotoIdsRef.current.clear();
                      cottageAllSessionPhotoIdsRef.current.clear();
                      cottageSessionStoragePathsRef.current.clear();
                      cottageStagedRemovalIdsRef.current.clear();
                      cottageHasChangesRef.current = false;
                      cottageDiscardingRef.current = false;
                      setCottageModalStatus(null);
                      setCottageFieldErrors({});
                      setCottagePhotos((item.photos?.length
                        ? item.photos
                        : item.imageurl
                          ? [{ imageurl: item.imageurl, storagepath: '', sortorder: 0 }]
                          : []
                      ).map((photo, index) => ({
                        ...photo,
                        localId: photo.id || `existing-${item.id}-${index}`,
                        progress: 100,
                        status: 'saved' as const,
                      })));
                      setNewCottage({
                        name: item.name,
                        price: item.price,
                        capacity: item.capacity,
                        description: item.description,
                        imageurl: item.imageurl || '',
                      });
                      setShowAddCottage(true);
                    }}
                    onDelete={async () => {
                      if (!await confirmAction({ title: 'Delete Cottage', message: `Are you sure you want to delete "${item.name}"?` })) return;
                      try {
                        await deleteCatalogItem('cottage', item.id);
                        setCottages((current) => current.filter((c) => c.id !== item.id));
                        setToast({ type: 'delete', message: 'Deleted successfully!' });
                      } catch (error) {
                        setToast({ type: 'error', message: 'Unable to delete item.' });
                      }
                    }}
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 3: FACILITIES & PARKINGS (With Price and PNG/JPG upload) ── */}
      {activeTab === 'facilities' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="ui-card-title">
                Facilities &amp; Parkings
              </h2>
              <p className="mt-1 ui-card-body">
                {validFacilities.length} {validFacilities.length === 1 ? 'facility' : 'facilities'} listed.
              </p>
            </div>
            <button
              type="button"
              onClick={() => startFacilityEditor()}
              className="btn-primary shrink-0"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              <span>Add facility</span>
            </button>
          </div>

          {catalogErrorState || (validFacilities.length === 0 ? (
            <EmptyState
              icon={<Camera aria-hidden="true" className="h-8 w-8" />}
              title="No facilities yet"
              description="Add a facility to show guests what is available at your beach."
              action={
                <button
                  type="button"
                  onClick={() => startFacilityEditor()}
                  className="btn-primary"
                >
                  <Plus aria-hidden="true" className="h-4 w-4" />
                  Add facility
                </button>
              }
              className="bg-[var(--color-surface)]"
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {validFacilities.map((fac) => (
                <FacilityCard
                  key={fac.id}
                  ownerDashboard
                  photoCount={fac.photos?.length || (fac.imageurl ? 1 : 0)}
                  name={fac.title}
                  category={fac.category}
                  imageUrl={fac.photos?.[0]?.imageurl || fac.imageurl}
                  description={fac.description}
                  basePrice={fac.price}
                  rates={fac.rates}
                  editable
                  neutralCategoryBadge
                  onView={() => setViewingFacility(fac)}
                  onEdit={() => startFacilityEditor(fac)}
                  onDelete={async () => {
                    if (!await confirmAction({ title: 'Delete Facility', message: `Are you sure you want to delete "${fac.title}"?` })) return;
                    try {
                      await deleteCatalogItem('facility', fac.id);
                      setFacilities((current) => current.filter((facility) => facility.id !== fac.id));
                      setToast({ type: 'delete', message: 'Deleted successfully!' });
                    } catch (error) {
                      setToast({ type: 'error', message: 'Unable to delete item.' });
                    }
                  }}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {/* ── TAB 4: OPERATING HOURS & PEAK VISITING TIMES ── */}
      {activeTab === 'hours' && (
        <section aria-busy={saving} className="owner-form-card overflow-clip rounded-2xl border border-brand-sand-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
          <div className="flex items-center justify-between gap-3 border-b border-brand-sand-200 px-4 py-4 sm:px-5 dark:border-neutral-700">
            <div>
              <h2 className="text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300">Operating Schedule</h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-neutral-300">Set daily hours and recommended visiting times.</p>
            </div>
            <FormCardStatus state={saving ? 'saving' : Object.keys(errors).length ? 'validation' : saveError ? 'error' : hoursChangedFields ? 'dirty' : 'clean'} />
          </div>
          <fieldset disabled={saving} className="contents">
          <div className="space-y-8 p-4 sm:p-5">
          {/* Peak Days & Visiting Hours Section */}
          <div className="space-y-4 pb-8 border-b border-[var(--color-border)]">
            <div>
              <h2 className="ui-card-title">
                Peak Days &amp; Recommended Visiting Hours
              </h2>
              <p className="ui-card-body mt-0.5">
                Help tourists choose the optimal time to visit your beach based on crowds and tide conditions.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="ui-label">
                  Peak Visiting Days
                </label>
                <input
                  type="text"
                  value={formData.peakdays}
                  onChange={(e) => setFormData({ ...formData, peakdays: e.target.value })}
                  data-dirty={isFormFieldDirty('peakdays')}
                  placeholder="e.g. Saturdays, Sundays & Holidays"
                  className="ui-field"
                />
              </div>

              <div className="space-y-1.5">
                <label className="ui-label">
                  Peak Visiting Hours
                </label>
                <input
                  type="text"
                  value={formData.peakhours}
                  onChange={(e) => setFormData({ ...formData, peakhours: e.target.value })}
                  data-dirty={isFormFieldDirty('peakhours')}
                  placeholder="e.g. 10:00 AM – 3:00 PM"
                  className="ui-field"
                />
              </div>

              <div className="space-y-1.5">
                <label className="ui-label">
                  Best Time to Visit
                </label>
                <input
                  type="text"
                  value={formData.bestvisitingtime}
                  onChange={(e) => setFormData({ ...formData, bestvisitingtime: e.target.value })}
                  data-dirty={isFormFieldDirty('bestvisitingtime')}
                  placeholder="e.g. Morning low tide"
                  className="ui-field"
                />
              </div>
            </div>
          </div>

          {/* Daily Schedule */}
          <div className="space-y-4">
            <div>
              <h2 className="ui-card-title">
                Daily Operating Schedule
              </h2>
              <p className="ui-card-body mt-0.5">
                Toggle the switch to &quot;Closed&quot; for days when your resort is private or closed for maintenance.
              </p>
            </div>

            <div className="divide-y divide-[var(--color-border)] w-full">
              {DEFAULT_DAYS.map((day) => {
                const current = schedule[day] || { isOpen: true, openTime: '08:00 AM', closeTime: '06:00 PM' };
                const fullDayNames: Record<string, string> = {
                  Mon: 'Monday',
                  Tue: 'Tuesday',
                  Wed: 'Wednesday',
                  Thu: 'Thursday',
                  Fri: 'Friday',
                  Sat: 'Saturday',
                  Sun: 'Sunday',
                };

                return (
                  <div
                    key={day}
                    data-dirty={countChangedFields(current, effectiveMainBaseline.schedule[day]) > 0}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={current.isOpen}
                          onChange={(e) => {
                            setSchedule({
                              ...schedule,
                              [day]: { ...current, isOpen: e.target.checked },
                            });
                          }}
                          data-dirty={countChangedFields(current.isOpen, effectiveMainBaseline.schedule[day]?.isOpen) > 0}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-[var(--color-border)] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--field-focus)]" />
                      </label>

                      <div className="min-w-28">
                        <span className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                          {fullDayNames[day]}
                        </span>
                      </div>

                      {!current.isOpen && (
                        <span className="px-2.5 py-0.5 rounded-full ui-feedback-error">
                          Closed
                        </span>
                      )}
                    </div>

                    {current.isOpen ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={current.openTime}
                          onChange={(e) => {
                            setSchedule({
                              ...schedule,
                              [day]: { ...current, openTime: e.target.value },
                            });
                          }}
                          data-dirty={countChangedFields(current.openTime, effectiveMainBaseline.schedule[day]?.openTime) > 0}
                          placeholder="08:00 AM"
                          className="ui-field !w-32 text-center"
                        />
                        <span className="ui-feedback text-[var(--color-text-secondary)]">to</span>
                        <input
                          type="text"
                          value={current.closeTime}
                          onChange={(e) => {
                            setSchedule({
                              ...schedule,
                              [day]: { ...current, closeTime: e.target.value },
                            });
                          }}
                          data-dirty={countChangedFields(current.closeTime, effectiveMainBaseline.schedule[day]?.closeTime) > 0}
                          placeholder="06:00 PM"
                          className="ui-field !w-32 text-center"
                        />
                      </div>
                    ) : (
                      <span className="ui-feedback text-[var(--color-text-secondary)]">
                        Not accepting visitors on this day
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
          </fieldset>
          <FormCardFooter
            dirty={hoursChangedFields > 0}
            saving={saving}
            hasError={Boolean(saveError)}
            validationErrorCount={Object.keys(errors).length}
            changedFieldCount={hoursChangedFields}
            onDiscard={discardMainChanges}
            onSave={handleMainSave}
          />
        </section>
      )}

      {/* ── TAB 5: PHOTOS, UPDATES & FB-STYLE FEED ── */}
      {activeTab === 'photos' && (
        <div className="space-y-6">
          {/* Sub-Tabs: Cover Banner, Resort Updates */}
          <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
            {[
              { key: 'branding', label: 'Cover Banner' },
              { key: 'posts', label: 'Resort Updates' },
            ].map((sub) => (
              <button
                key={sub.key}
                type="button"
                onClick={() => {
                  const nextSubTab = sub.key as 'branding' | 'posts';
                  if (hasPendingChanges && nextSubTab !== photoSubTab) {
                    void confirmAction({ title: 'Discard changes?', message: 'You have unsaved changes. Discard them before switching tabs?' }).then((confirmed) => {
                      if (!confirmed) return;
                      discardMainChanges();
                      discardTourChanges();
                      setPhotoSubTab(nextSubTab);
                    });
                    return;
                  }
                  setPhotoSubTab(nextSubTab);
                }}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  photoSubTab === sub.key
                    ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] font-semibold'
                    : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text)] hover:border-[var(--field-focus)]'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {/* 1. Profile Picture & Cover Photo */}
          {photoSubTab === 'branding' && (
            <section
              aria-busy={saving || uploadingCover}
              className="mx-auto w-full max-w-[1120px] overflow-hidden rounded-[24px] border border-[#E8E0CE] bg-white font-[family-name:var(--font-inter)] text-[#124067] shadow-[0_8px_28px_rgba(18,64,103,0.07)]"
            >
              <header className="flex flex-col gap-4 border-b border-[#EFE8D6] px-5 py-5 min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between min-[640px]:px-7 min-[640px]:py-6">
                <div className="min-w-0">
                  <h2 className="font-[family-name:var(--font-montserrat)] text-[22px] font-extrabold leading-tight text-[#124067]">Cover photo</h2>
                  <p className="mt-1.5 text-sm leading-5 text-[#6A6350]">Upload your resort cover, then drag the photo to choose how it fits.</p>
                </div>
                <label className={`inline-flex h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-[#FBC256] px-5 text-sm font-bold tracking-[0.03em] text-[#2A1D00] transition hover:bg-[#F6B83F] focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-[#C98A12] ${uploadingCover ? 'pointer-events-none opacity-60' : ''}`}>
                  {uploadingCover ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                  <span>{uploadingCover ? 'UPLOADING…' : 'CHANGE COVER'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleCoverUpload}
                    disabled={uploadingCover || saving}
                    className="sr-only"
                  />
                </label>
              </header>

              <div className="grid grid-cols-1 gap-7 p-5 min-[900px]:grid-cols-[minmax(0,1fr)_300px] min-[900px]:p-7">
                <div className="min-w-0 space-y-3">
                  <div
                    ref={coverFrameRef}
                    role="group"
                    tabIndex={0}
                    aria-label="Cover photo. Drag the photo or use the arrow keys to reposition it."
                    onKeyDown={handleCoverKeyDown}
                    onPointerDown={handleCoverPointerDown}
                    onPointerMove={handleCoverPointerMove}
                    onPointerUp={handleCoverPointerEnd}
                    onPointerCancel={handleCoverPointerEnd}
                    onLostPointerCapture={() => {
                      coverDragRef.current = null;
                      setCoverIsDragging(false);
                    }}
                    className={`relative aspect-[5/2] select-none touch-none overflow-hidden rounded-[18px] bg-[#E8E0CE] outline-none ${coverImageSrc ? (coverIsDragging ? 'cursor-grabbing' : 'cursor-grab') : ''} focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-[#C98A12] focus-visible:outline-offset-2`}
                  >
                    {coverImageSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={coverImageSrc}
                        alt=""
                        draggable="false"
                        onLoad={(event) => setCoverNaturalSize({
                          width: event.currentTarget.naturalWidth,
                          height: event.currentTarget.naturalHeight,
                        })}
                        className="pointer-events-none block h-full w-full object-cover"
                        style={{ objectPosition: formData.cover_image_position }}
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-sm font-medium text-[#6A6350]">
                        <Camera className="h-8 w-8" aria-hidden="true" />
                        <span>No cover photo selected</span>
                      </div>
                    )}
                    {coverImageSrc && !coverIsDragging && (
                      <span className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#124067] shadow-sm">
                        Drag the photo to reposition it
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setFormData((previous) => ({
                      ...previous,
                      cover_image_position: DEFAULT_COVER_IMAGE_POSITION,
                    }))}
                    disabled={!coverImageSrc || saving || uploadingCover || formData.cover_image_position === DEFAULT_COVER_IMAGE_POSITION}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#D7CDB5] bg-white px-4 text-sm font-semibold text-[#124067] transition hover:bg-[#FBF8F0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C98A12] disabled:cursor-not-allowed disabled:opacity-[0.45]"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Reset position</span>
                  </button>
                </div>

                <aside className="min-w-0 space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-[0.08em] text-[#6A6350]">HOW IT WILL LOOK</h3>
                  <div className="space-y-1.5">
                    <div className="relative aspect-[3/1] overflow-hidden rounded-[14px] border border-[#E8E0CE] bg-[#E8E0CE]">
                      {coverImageSrc && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={coverImageSrc} alt="" draggable="false" className="block h-full w-full object-cover" style={{ objectPosition: formData.cover_image_position }} />
                      )}
                    </div>
                    <p className="text-[13px] leading-5 text-[#6A6350]">Resort page banner</p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-[14px] border border-[#E8E0CE] bg-[#E8E0CE]">
                      {coverImageSrc && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={coverImageSrc} alt="" draggable="false" className="block h-full w-full object-cover" style={{ objectPosition: formData.cover_image_position }} />
                      )}
                    </div>
                    <p className="text-[13px] leading-5 text-[#6A6350]">Listing card on the map</p>
                  </div>
                  <p className="text-xs leading-5 text-[#6A6350]">Each place crops the photo a little differently. Check both before you save.</p>
                </aside>

                {(coverUploadError || coverSaveError) && (
                  <p role="alert" className="min-[900px]:col-span-2 rounded-lg border border-[#F2C6C2] bg-[#FFF2F0] px-3.5 py-3 text-sm font-medium text-[#8D2018]">
                    {coverUploadError || coverSaveError}
                  </p>
                )}
              </div>

              <footer className="flex flex-col gap-3 border-t border-[#EFE8D6] bg-[#FBF8F0] px-4 py-4 min-[640px]:flex-row min-[640px]:items-center min-[640px]:justify-between min-[640px]:px-7">
                <div className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold">
                  <span className={`h-2.5 w-2.5 rounded-full ${coverHasUnsavedChanges ? 'bg-[#D29319]' : 'bg-[#24845B]'}`} aria-hidden="true" />
                  <span className={coverHasUnsavedChanges ? 'text-[#8A5A00]' : 'text-[#17603F]'}>
                    {coverHasUnsavedChanges ? 'Unsaved changes' : 'Cover saved'}
                  </span>
                </div>
                <div className="flex flex-col-reverse gap-2 min-[480px]:flex-row min-[480px]:justify-end">
                  <button
                    type="button"
                    onClick={handleCoverDiscard}
                    disabled={!coverHasUnsavedChanges || saving || uploadingCover}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#CFC5AF] bg-white px-5 text-sm font-semibold text-[#124067] transition hover:bg-[#F5F0E5] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C98A12] disabled:cursor-not-allowed disabled:opacity-[0.45]"
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCoverSave()}
                    disabled={!coverHasUnsavedChanges || saving || uploadingCover || Boolean(coverUploadError)}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#124067] px-5 text-sm font-bold text-white transition hover:bg-[#0D3455] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C98A12] disabled:cursor-not-allowed disabled:opacity-[0.45]"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Save className="h-4 w-4" aria-hidden="true" />}
                    <span>{saving ? 'Saving…' : 'Save Changes'}</span>
                  </button>
                </div>
              </footer>
            </section>
          )}

          {/* 2. Resort Feed & Post Updates */}
          {photoSubTab === 'posts' && (
            <div className="space-y-6">
              <div className="ui-card p-5 shadow-2xs space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[var(--color-navy)] text-white flex items-center justify-center font-bold text-[length:var(--font-label)]">
                    {formData.name ? formData.name.charAt(0) : 'R'}
                  </div>
                  <span className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                    Post an official update to your beach listing page
                  </span>
                </div>

                <textarea
                  rows={3}
                  value={newPostCaption}
                  onChange={(e) => setNewPostCaption(e.target.value)}
                  placeholder="Share recent ocean conditions, food specials, cottage availability, or upcoming weekend events..."
                  className="ui-field"
                />

                <div className="relative">
                  <label className={`relative flex h-48 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-bg)] text-[length:var(--font-card-body)] font-medium text-[var(--color-text-secondary)] transition hover:border-[var(--field-focus)] ${uploadingPostImage ? 'pointer-events-none opacity-60' : ''}`}>
                    {newPostImage ? (
                      <Image src={newPostImage} alt="Resort update cover preview" fill className="object-cover" />
                    ) : (
                      <span className="flex flex-col items-center gap-2">
                        {uploadingPostImage ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : <Camera className="h-5 w-5 text-[var(--color-title)]" aria-hidden="true" />}
                        {uploadingPostImage ? 'Uploading image...' : 'Click to upload update cover image'}
                      </span>
                    )}
                    <input
                      type="file"
                      accept="image/png, image/jpeg, image/jpg, image/webp"
                      disabled={uploadingPostImage}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingPostImage(true);
                        try {
                          const url = await uploadImageFile(file);
                          setNewPostImage(url);
                        } catch (err: unknown) {
                          setToast({ type: 'error', message: err instanceof Error ? err.message : 'Upload failed' });
                        } finally {
                          setUploadingPostImage(false);
                          e.target.value = '';
                        }
                      }}
                      className="sr-only"
                    />
                  </label>
                  {newPostImage && (
                    <button
                      type="button"
                      onClick={() => setNewPostImage(null)}
                      aria-label="Remove update cover image"
                      className="absolute right-2 top-2 z-10 rounded-full bg-black/70 p-2 text-white hover:bg-black cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    onClick={handlePublishPost}
                    disabled={uploadingPostImage}
                    className="btn-primary"
                  >
                    Publish
                  </button>
                </div>
              </div>

              {/* Feed of Posts */}
              <div className="space-y-4">
                {resortPosts.map((post) => (
                  <div
                    key={post.id}
                    className="ui-card p-5 shadow-2xs space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[var(--color-navy)] text-white flex items-center justify-center font-bold text-[length:var(--font-label)]">
                          {formData.name ? formData.name.charAt(0) : 'R'}
                        </div>
                        <div>
                          <span className="text-[length:var(--font-card-body)] font-bold text-slate-900 dark:text-white block">
                            {formData.name || 'Resort Admin'}
                          </span>
                          <span className="text-[length:var(--font-label)] text-slate-400 font-medium">
                            {post.createdat} &bull; Public Post
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          if (!await confirmAction({ title: 'Delete Post', message: 'Are you sure you want to delete this post?' })) return;
                          try {
                            await deleteCatalogItem('post', post.id);
                            setResortPosts((current) => current.filter((p) => p.id !== post.id));
                            setToast({ type: 'delete', message: 'Post deleted.' });
                          } catch (error) {
                            setToast({ type: 'error', message: 'Failed to delete post.' });
                          }
                        }}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-rose-600 transition-colors cursor-pointer"
                        title="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="ui-card-body text-[var(--color-text)]">
                      {post.caption}
                    </p>

                    {post.imageurl && (
                      <div className="relative w-full h-64 rounded-xl overflow-hidden border border-[var(--color-border)]">
                        <Image src={post.imageurl} alt="Post image" fill className="object-cover" />
                      </div>
                    )}
                  </div>
                ))}
                {resortPosts.length === 0 && (
                  <p className="rounded-xl border border-dashed border-[var(--color-border)] p-6 text-center ui-card-body text-[var(--color-text-secondary)]">
                    No resort updates posted yet.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── TAB: DO'S & DON'TS ── */}
      {activeTab === 'dos' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="ui-card-title">
                Resort Guidelines &amp; Regulations (Do&apos;s &amp; Dont&apos;s)
              </h2>
              <p className="ui-card-body mt-0.5">
                Establish clear safety policies, environmental guidelines, and conduct expectations for resort guests.
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingRuleId(null);
                setNewRule({ type: 'do', title: '', description: '', category: 'General' });
                setShowAddRule(true);
              }}
              className="btn-primary self-end sm:self-auto"
              title="Add Rule"
              aria-label="Add Rule"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Guideline</span>
            </button>
          </div>

          {/* Dual Columns: Do's vs Dont's */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
            {/* DO'S COLUMN */}
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--color-border)]">
                <div className="flex items-center gap-2">
                  <h3 className="ui-card-title uppercase tracking-wider">
                    Do&apos;s
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full ui-feedback bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-title)]">
                  {rules.filter((r) => r.type === 'do').length} Guidelines
                </span>
              </div>

              <div className="space-y-3">
                {rules.filter((r) => r.type === 'do').map((rule) => (
                  <div
                    key={rule.id}
                    className="ui-card flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="ui-card-title text-[var(--color-title)]">
                            {rule.title}
                          </span>
                        </div>
                        {rule.description && (
                          <p className="ui-card-body">
                            {rule.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRuleId(rule.id);
                          setNewRule({
                            type: rule.type,
                            title: rule.title,
                            description: rule.description,
                            category: rule.category,
                          });
                          setShowAddRule(true);
                        }}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-title)] hover:bg-[var(--color-bg)] transition-colors cursor-pointer"
                        title="Edit guideline"
                        aria-label={`Edit guideline: ${rule.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!await confirmAction({ title: 'Delete Guideline', message: `Are you sure you want to delete "${rule.title}"?` })) return;
                          const nextRules = rules.filter((r) => r.id !== rule.id);
                          const ok = await saveRulesSilently(nextRules);
                          if (ok) {
                            setRules(nextRules);
                            setToast({ type: 'delete', message: 'Deleted successfully!' });
                          } else {
                            setToast({ type: 'error', message: 'Unable to delete item.' });
                          }
                        }}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-rose-600 hover:bg-[var(--color-danger-bg)] transition-colors cursor-pointer"
                        title="Delete guideline"
                        aria-label={`Delete guideline: ${rule.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {rules.filter((r) => r.type === 'do').length === 0 && (
                  <p className="py-3 text-center ui-card-body text-[var(--color-text-secondary)]">
                    No &quot;Do&apos;s&quot; guidelines registered.
                  </p>
                )}
              </div>
            </div>

            {/* DONT'S COLUMN */}
            <div className="space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--color-danger-border)]">
                <div className="flex items-center gap-2">
                  <h3 className="ui-card-title text-[var(--color-danger)] uppercase tracking-wider">
                    Dont&apos;s
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full ui-feedback bg-[var(--color-danger-bg)] border border-[var(--color-danger-border)] text-[var(--color-danger)]">
                  {rules.filter((r) => r.type === 'dont').length} Restrictions
                </span>
              </div>

              <div className="space-y-3">
                {rules.filter((r) => r.type === 'dont').map((rule) => (
                  <div
                    key={rule.id}
                    className="ui-card flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="ui-card-title text-[var(--color-title)]">
                            {rule.title}
                          </span>
                        </div>
                        {rule.description && (
                          <p className="ui-card-body">
                            {rule.description}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRuleId(rule.id);
                          setNewRule({
                            type: rule.type,
                            title: rule.title,
                            description: rule.description,
                            category: rule.category,
                          });
                          setShowAddRule(true);
                        }}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-title)] hover:bg-[var(--color-bg)] transition-colors cursor-pointer"
                        title="Edit restriction"
                        aria-label={`Edit restriction: ${rule.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!await confirmAction({ title: 'Delete Restriction', message: `Are you sure you want to delete "${rule.title}"?` })) return;
                          const nextRules = rules.filter((r) => r.id !== rule.id);
                          const ok = await saveRulesSilently(nextRules);
                          if (ok) {
                            setRules(nextRules);
                            setToast({ type: 'delete', message: 'Deleted successfully!' });
                          } else {
                            setToast({ type: 'error', message: 'Unable to delete item.' });
                          }
                        }}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-rose-600 hover:bg-[var(--color-danger-bg)] transition-colors cursor-pointer"
                        title="Delete restriction"
                        aria-label={`Delete restriction: ${rule.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                {rules.filter((r) => r.type === 'dont').length === 0 && (
                  <p className="py-3 text-center ui-card-body text-[var(--color-text-secondary)]">
                    No &quot;Dont&apos;s&quot; restrictions registered.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 6: 360° VIRTUAL TOUR ── */}
      {activeTab === 'tour' && (
        <section aria-busy={tourBusy} className="owner-form-card space-y-5 overflow-clip rounded-2xl border border-brand-sand-200 bg-white shadow-sm dark:border-neutral-700 dark:bg-neutral-900">
          <fieldset disabled={tourBusy} className="contents">
          <div className="flex flex-col gap-5 p-4 sm:p-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-brand-navy-500 dark:text-brand-teal-300 font-sans">
                  360° Virtual Tour
                </h2>
                <FormCardStatus state={tourBusy ? 'saving' : tourValidationAttempted ? 'validation' : tourSaveError ? 'error' : tourDirty ? 'dirty' : 'clean'} />
              </div>
              <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                Track your tour from preparation through admin review and publication.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className={`rounded-full px-3 py-1 text-[length:var(--font-feedback)] font-medium border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)]`}>
                {currentTourStatus === 'in_progress' ? 'In progress' : currentTourStatus === 'review' ? 'Review' : 'Approved'}
              </span>
              <p className="ui-feedback text-[var(--color-text-secondary)]">
                Last updated: {tourUpdatedAt ? new Date(tourUpdatedAt).toLocaleString() : 'Not submitted'}
              </p>
            </div>

            <ol aria-label="Tour progress" className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-0">
              {tourSteps.map((step, index) => {
                const isComplete = index < currentTourStep;
                const isCurrent = index === currentTourStep;
                const isApproved = step.status === 'approved' && isCurrent;
                return (
                  <React.Fragment key={step.status}>
                    {index > 0 && (
                      <>
                        <span aria-hidden="true" className={`hidden h-0.5 flex-1 sm:block ${
                          isComplete || isCurrent ? 'bg-[var(--field-focus)]' : 'bg-[var(--color-border)]'
                        }`} />
                        <span aria-hidden="true" className={`ml-[13px] h-4 w-0.5 sm:hidden ${
                          index <= currentTourStep ? 'bg-[var(--field-focus)]' : 'bg-[var(--color-border)]'
                        }`} />
                      </>
                    )}
                    <li className="flex items-center gap-3 sm:min-w-32">
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[length:var(--font-feedback)] font-semibold ${
                        isApproved
                          ? 'border-[var(--color-success)] bg-[var(--color-success-bg)] text-[var(--color-success)]'
                          : isComplete || isCurrent
                            ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)]'
                            : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)]'
                      }`}>
                        {isComplete || isApproved ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : index + 1}
                      </span>
                      <span className={`text-[length:var(--font-feedback)] font-medium ${
                        isCurrent ? 'text-[var(--color-title)] font-semibold' : 'text-[var(--color-text-secondary)]'
                      }`}>{step.label}</span>
                    </li>
                  </React.Fragment>
                );
              })}
            </ol>

            <p className="font-medium text-[var(--color-title)]">
              {tourHelperText[currentTourStatus]}
            </p>

            {currentTourStatus === 'review' && (
              <div role="status" className="ui-card p-3 ui-card-body">
                Your tour is in review and cannot be edited until the admin completes the review.
              </div>
            )}

            {currentTourStatus === 'in_progress' && tourRequest?.statusnote && (
              <div className="ui-card p-4">
                <p className="text-[length:var(--font-label)] font-semibold text-[var(--color-title)]">Changes requested</p>
                <p className="mt-1 whitespace-pre-wrap ui-card-body">{tourRequest.statusnote}</p>
                <p className="mt-2 ui-feedback text-[var(--color-text-secondary)]">
                  {new Date(tourRequest.statusupdatedat).toLocaleString()}
                </p>
              </div>
            )}

            {currentTourStatus === 'in_progress' && (
              <div className="ui-card space-y-3 p-4">
                <label htmlFor="tour-link" className="ui-label">
                  360° tour link
                </label>
                <input
                  id="tour-link"
                  type="url"
                  value={tourUrl}
                  onChange={(event) => {
                    setTourUrl(event.target.value);
                    setTourSaveError(false);
                    setTourValidationAttempted(false);
                  }}
                  disabled={tourBusy}
                  data-dirty={tourUrl !== (tourRequest?.requestedtoururl || '')}
                  aria-invalid={tourValidationAttempted && !tourUrl.trim()}
                  placeholder="https://..."
                  className={`w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:bg-neutral-950 dark:text-white ${
                    tourValidationAttempted && !tourUrl.trim() ? 'border-red-600' : 'border-slate-300 dark:border-neutral-700'
                  }`}
                />
                <label htmlFor="tour-note" className="ui-label">
                  Note for the review team (optional)
                </label>
                <textarea
                  id="tour-note"
                  rows={2}
                  value={tourNote}
                  onChange={(event) => {
                    setTourNote(event.target.value);
                    setTourSaveError(false);
                  }}
                  disabled={tourBusy}
                  data-dirty={tourNote !== (tourRequest?.requesternote || '')}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
                />
                {!tourUrl.trim() && (
                  <p className="ui-feedback text-[var(--color-text-secondary)]">
                    Missing: add a 360° tour link before submitting for review.
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {currentTourStatus === 'in_progress' && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleTourAction('submit_for_review')}
                    disabled={tourBusy || !tourUrl.trim()}
                    className="btn-primary"
                  >
                    {tourBusy ? 'Submitting...' : 'Submit for review'}
                  </button>
                </>
              )}
              {currentTourStatus === 'review' && (
                <button type="button" disabled className="btn-secondary">
                  Waiting for review
                </button>
              )}
              {currentTourStatus === 'approved' && (
                <button
                  type="button"
                  onClick={() => setShowTourPreview(true)}
                  className="btn-primary"
                >
                  View live tour
                </button>
              )}
            </div>

            {formData.virtualtoururl && (
              <div className="relative aspect-16/9 overflow-hidden rounded-2xl border border-slate-200 dark:border-neutral-800 bg-black">
                <iframe
                  src={formData.virtualtoururl}
                  title="360 Tour"
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; magnetometer; picture-in-picture; web-share; vr; xr-spatial-tracking"
                  allowFullScreen
                />
              </div>
            )}
            </div>
          </fieldset>

            {tourRequest && (
              <section className="border-t border-slate-200 pt-4 dark:border-neutral-800">
                <button
                  type="button"
                  aria-expanded={tourHistoryExpanded}
                  onClick={() => {
                    const expanded = !tourHistoryExpanded;
                    setTourHistoryExpanded(expanded);
                    if (expanded) void loadTourHistory();
                  }}
                  className="text-[length:var(--font-button)] font-bold text-brand-navy-600 hover:underline dark:text-brand-teal-200"
                >
                  {tourHistoryExpanded ? 'Hide tour timeline' : 'View tour timeline'}
                </button>
                {tourHistoryExpanded && (
                  tourHistoryLoading
                    ? <p className="mt-3 text-[length:var(--font-feedback)] text-slate-500">Loading timeline...</p>
                    : (
                      <ol className="mt-3 space-y-3">
                        {tourHistory.map((item) => (
                          <li key={item.id} className="border-l-2 border-brand-teal-400 pl-3">
                            <p className="text-[length:var(--font-card-body)] font-semibold text-slate-800 dark:text-neutral-100">
                              {item.fromstatus ? `${item.fromstatus.replace('_', ' ')} → ` : ''}{item.tostatus.replace('_', ' ')}
                              {' · '}{item.changed_by_name || (item.changed_by_role === 'admin' ? 'Admin' : 'Owner')}
                            </p>
                            <p className="text-[length:var(--font-label)] text-slate-500 dark:text-neutral-400">{new Date(item.createdat).toLocaleString()}</p>
                            {item.note && <p className="mt-1 whitespace-pre-wrap text-[length:var(--font-card-body)] text-slate-600 dark:text-neutral-300">{item.note}</p>}
                          </li>
                        ))}
                      </ol>
                    )
                )}
              </section>
            )}
          {currentTourStatus === 'in_progress' && (
            <FormCardFooter
              dirty={tourDirty}
              saving={tourBusy}
              hasError={tourSaveError}
              validationErrorCount={tourValidationAttempted && !tourUrl.trim() ? 1 : 0}
              changedFieldCount={tourChangedFields}
              onDiscard={discardTourChanges}
              onSave={() => void handleTourAction('save')}
            />
          )}
        </section>
      )}

      {viewingCottagePhotos && (
        <PhotoViewerModal
          item={{
            name: viewingCottagePhotos.name,
            price: viewingCottagePhotos.price,
            capacity: viewingCottagePhotos.capacity,
            description: viewingCottagePhotos.description,
            photos: viewingCottagePhotos.photos?.length
              ? viewingCottagePhotos.photos
              : viewingCottagePhotos.imageurl
                ? [{ imageurl: viewingCottagePhotos.imageurl }]
                : [],
          }}
          onClose={() => setViewingCottagePhotos(null)}
        />
      )}
      {viewingFacility && (
        <PhotoViewerModal
          item={{
            name: viewingFacility.title,
            photos: viewingFacility.photos?.length
              ? [...viewingFacility.photos].sort((left, right) => (left.sortorder || 0) - (right.sortorder || 0))
              : viewingFacility.imageurl
                ? [{ imageurl: viewingFacility.imageurl }]
                : [],
            description: viewingFacility.description,
            infoLabel: getFacilityCategoryLabel(viewingFacility.category),
            price: null,
            priceLabel: 'Fee',
            priceUnit: '',
            feeItems: getFacilityFeeItems(viewingFacility.rates?.length ? viewingFacility.rates : viewingFacility.price),
          }}
          onClose={() => setViewingFacility(null)}
        />
      )}

      {/* ── MODAL: ADD COTTAGE (PNG/JPG Upload Only, Built-in ₱) ── */}
      {showAddCottage && (
        <OwnerModalPortal>
          <div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/60 p-4 backdrop-blur-xs sm:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) requestCloseCottageEditor();
            }}
          >
          <div className="my-2 w-full max-w-lg shrink-0 space-y-4 ui-modal sm:my-4 sm:space-y-5 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <h3 className="ui-modal-title">
                {editingCottageId ? 'Edit Resort Cottage' : 'Add New Resort Cottage'}
              </h3>
              <button
                type="button"
                aria-label="Close cottage editor"
                onClick={requestCloseCottageEditor}
                disabled={savingCottage}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const cottageName = (newCottage.name || '').trim();
                const errors = {
                  ...(!cottageName ? { name: 'Cottage name is required.' } : {}),
                  ...(newCottage.price === '' ? { price: 'Daily rate is required.' } : {}),
                };
                if (Object.keys(errors).length > 0) {
                  setCottageFieldErrors(errors);
                  setCottageModalStatus({
                    type: 'error',
                    message: 'Cottage name and daily rate are required.',
                  });
                  return;
                }
                setCottageFieldErrors({});
                setCottageModalStatus(null);
                setSavingCottage(true);
                try {
                  for (const [storagePath, photoId] of cottageSessionStoragePathsRef.current) {
                    if (!photoId) await removeBeachImageByPath(storagePath);
                  }
                  const item = await saveCatalogItem<CottageItem>('cottage', {
                    ...(editingCottageId ? { id: editingCottageId } : {}),
                    name: cottageName,
                    price: newCottage.price,
                    capacity: newCottage.capacity || '',
                    description: newCottage.description || '',
                    imageurl: newCottage.imageurl || '',
                  });
                  for (const photoId of cottageStagedRemovalIdsRef.current) {
                    const params = new URLSearchParams({
                      beachid: formData.id,
                      cottageid: item.id,
                      photo_id: photoId,
                    });
                    const response = await fetch(`/api/owner/beach/cottage-photos?${params}`, { method: 'DELETE' });
                    const data = await response.json();
                    if (!response.ok) throw new Error(data.error || 'Failed to remove a cottage photo.');
                  }
                  const orderedPhotoIds = cottagePhotos.flatMap((photo) => photo.id ? [photo.id] : []);
                  if (orderedPhotoIds.length) {
                    const response = await fetch('/api/owner/beach/cottage-photos', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        beachid: formData.id,
                        cottageid: item.id,
                        photo_ids: orderedPhotoIds,
                      }),
                    });
                    const data = await response.json();
                    if (!response.ok) throw new Error(data.error || 'Failed to save the cottage photo order.');
                  }
                  setCottages((current) => editingCottageId
                    ? current.map((cottage) => cottage.id === item.id
                      ? {
                        ...item,
                        imageurl: cottagePhotos.length
                          ? cottagePhotos.find((photo) => photo.id)?.imageurl || item.imageurl
                          : '',
                        photos: cottagePhotos.filter((photo) => photo.id),
                      }
                      : cottage)
                    : [...current, {
                      ...item,
                      imageurl: cottagePhotos.length
                        ? cottagePhotos.find((photo) => photo.id)?.imageurl || item.imageurl
                        : '',
                      photos: cottagePhotos.filter((photo) => photo.id),
                    }]);
                  setCottageModalStatus({
                    type: 'success',
                    message: editingCottageId ? 'Changes saved!' : 'Added successfully!',
                  });
                  cottageStatusTimerRef.current = setTimeout(() => {
                    resetCottageEditor();
                  }, 1200);
                } catch (error) {
                  setCottageModalStatus({
                    type: 'error',
                    message: editingCottageId ? 'Unable to save changes.' : 'Failed to add item.',
                  });
                  setSavingCottage(false);
                }
              }}
              className="space-y-4"
            >
              <ModalStatusBanner status={cottageModalStatus} />

              <div className="space-y-1">
                <label className="ui-label">
                  Cottage Name / Type *
                </label>
                <input
                  type="text"
                  value={newCottage.name}
                  onChange={(e) => {
                    cottageHasChangesRef.current = true;
                    setNewCottage({ ...newCottage, name: e.target.value });
                    setCottageFieldErrors((current) => ({ ...current, name: undefined }));
                    if (cottageModalStatus?.type === 'error') setCottageModalStatus(null);
                  }}
                  placeholder="e.g. Seafront Mahogany Cottage"
                  aria-invalid={Boolean(cottageFieldErrors.name)}
                  aria-describedby={cottageFieldErrors.name ? 'cottage-name-error' : undefined}
                  className={`ui-field rounded-xl ${
                    cottageFieldErrors.name ? 'border-[var(--color-danger)]' : ''
                  }`}
                />
                {cottageFieldErrors.name && (
                  <p id="cottage-name-error" className="ui-feedback-error">
                    {cottageFieldErrors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="ui-label">
                    Daily Rate *
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3.5 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">₱</span>
                    <input
                      type="number"
                      value={newCottage.price}
                      onChange={(e) => {
                        cottageHasChangesRef.current = true;
                        setNewCottage({ ...newCottage, price: e.target.value });
                        setCottageFieldErrors((current) => ({ ...current, price: undefined }));
                        if (cottageModalStatus?.type === 'error') setCottageModalStatus(null);
                      }}
                      placeholder="700"
                      aria-invalid={Boolean(cottageFieldErrors.price)}
                      aria-describedby={cottageFieldErrors.price ? 'cottage-rate-error' : undefined}
                      className={`ui-field rounded-xl pl-8 ${
                        cottageFieldErrors.price ? 'border-[var(--color-danger)]' : ''
                      }`}
                    />
                  </div>
                  {cottageFieldErrors.price && (
                    <p id="cottage-rate-error" className="ui-feedback-error">
                      {cottageFieldErrors.price}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="ui-label">
                    Guest Capacity
                  </label>
                  <input
                    type="text"
                    value={newCottage.capacity}
                    onChange={(e) => {
                      cottageHasChangesRef.current = true;
                      setNewCottage({ ...newCottage, capacity: e.target.value });
                    }}
                    placeholder="e.g. 10 - 15 persons"
                    className="ui-field rounded-xl"
                  />
                </div>
              </div>

              <PhotoUploadGrid
                photos={cottagePhotos}
                removeDisabled={uploadingCottageImage}
                retryDisabled={uploadingCottageImage}
                addDisabled={uploadingCottageImage}
                onRemove={(photo) => void removeCottagePhoto(photo)}
                onReorder={reorderCottagePhotos}
                onRetry={(photo) => void retryCottagePhoto(photo)}
                onFilesSelected={(files) => void handleCottagePhotoFiles(files)}
              />

              <div className="space-y-1">
                <label className="ui-label">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={newCottage.description}
                  onChange={(e) => {
                    cottageHasChangesRef.current = true;
                    setNewCottage({ ...newCottage, description: e.target.value });
                  }}
                  placeholder="Details about shade, grilling area, table setup..."
                  className="ui-field rounded-2xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={requestCloseCottageEditor}
                  disabled={savingCottage}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCottage || uploadingCottageImage}
                  className="btn-primary disabled:opacity-50"
                >
                  {savingCottage ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                      {editingCottageId ? 'Saving...' : 'Adding...'}
                    </span>
                  ) : editingCottageId ? 'Save Cottage' : 'Add Cottage'}
                </button>
              </div>
            </form>
          </div>
          {showDiscardConfirmation && (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setShowDiscardConfirmation(false);
              }}
            >
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="discard-cottage-title"
                className="w-full max-w-sm ui-modal"
              >
                <h4 id="discard-cottage-title" className="ui-modal-title">
                  Discard changes?
                </h4>
                <p className="mt-2 ui-modal-body">
                  Your cottage edits and any photos still uploading will be discarded.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDiscardConfirmation(false)}
                    className="btn-secondary"
                  >
                    Keep editing
                  </button>
                  <button
                    type="button"
                    onClick={() => void discardCottageEditor()}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-4 py-2.5 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              </div>
            </div>
          )}
          </div>
        </OwnerModalPortal>
      )}

      {/* ── MODAL: ADD FACILITY (PNG/JPG Upload Only, Built-in ₱) ── */}
      {showAddFacility && (
        <OwnerModalPortal>
          <div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/60 p-4 backdrop-blur-xs sm:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) requestCloseFacilityEditor();
            }}
          >
          <div className="relative my-2 w-full max-w-lg shrink-0 ui-modal sm:my-4 sm:p-7">
            <button
              type="button"
              onClick={requestCloseFacilityEditor}
              disabled={savingFacility}
              aria-label="Close facility editor"
              className="absolute right-4 top-4 flex min-h-11 min-w-11 items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)] disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="pr-10 ui-modal-title">
              {facilityOriginalSnapshotRef.current ? 'Edit Facility or Equipment' : 'Add Facility or Equipment'}
            </h3>

            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (!newFacility.title?.trim()) {
                  setFacilityFieldError('Facility name is required.');
                  return;
                }
                if (uploadingFacilityPhotos || facilityPhotos.some((photo) => photo.status === 'error')) {
                  setFacilityModalStatus({
                    type: 'error',
                    message: 'Wait for photo uploads to finish or retry/remove failed photos before saving.',
                  });
                  return;
                }
                const rates = collectFacilityRates();
                if (!rates) return;
                setSavingFacility(true);
                setFacilityModalStatus(null);
                const wasEditing = Boolean(facilityOriginalSnapshotRef.current);
                try {
                  let item = await saveCatalogItem<FacilityItem>('facility', {
                    ...(editingFacilityId ? { id: editingFacilityId } : {}),
                    title: newFacility.title.trim(),
                    category: newFacility.category || 'amenity',
                    price: newFacility.price || '',
                    description: newFacility.description || '',
                    imageurl: facilityPhotos[0]?.imageurl || '',
                    rates,
                  });
                  if (!editingFacilityId) {
                    facilityCreatedIdRef.current = item.id;
                    setEditingFacilityId(item.id);
                    setFacilities((current) => [...current, item]);
                  }
                  for (const photoId of facilityStagedRemovalIdsRef.current) {
                    const params = new URLSearchParams({
                      beachid: formData.id,
                      facilityid: item.id,
                      photo_id: photoId,
                    });
                    const response = await fetch(`/api/owner/beach/facility-photos?${params}`, { method: 'DELETE' });
                    const data = await response.json();
                    if (!response.ok) throw new Error(data.error || 'Failed to remove a facility photo.');
                  }
                  const orderedPhotoIds = facilityPhotos.flatMap((photo) => photo.id ? [photo.id] : []);
                  if (orderedPhotoIds.length) {
                    const response = await fetch('/api/owner/beach/facility-photos', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        beachid: formData.id,
                        facilityid: item.id,
                        photo_ids: orderedPhotoIds,
                      }),
                    });
                    const data = await response.json();
                    if (!response.ok) throw new Error(data.error || 'Failed to save the facility photo order.');
                  }
                  item = {
                    ...item,
                    imageurl: facilityPhotos[0]?.imageurl || '',
                    rates,
                    photos: facilityPhotos.filter((photo) => photo.id),
                  };
                  setFacilities((current) => editingFacilityId
                    ? current.map((facility) => facility.id === item.id ? item : facility)
                    : current.some((facility) => facility.id === item.id)
                      ? current.map((facility) => facility.id === item.id ? item : facility)
                      : [...current, item]);
                  setFacilityModalStatus({
                    type: 'success',
                    message: wasEditing ? 'Changes saved!' : 'Added successfully!',
                  });
                  window.setTimeout(resetFacilityEditor, 800);
                } catch (error) {
                  setFacilityModalStatus({
                    type: 'error',
                    message: wasEditing ? 'Unable to save changes.' : 'Failed to add item.',
                  });
                  setSavingFacility(false);
                }
              }}
              className="mt-5 space-y-4"
            >
              <ModalStatusBanner status={facilityModalStatus} />
              {facilityFieldError && (
                <p className="ui-feedback-error" role="alert">{facilityFieldError}</p>
              )}

              <div className="space-y-1">
                <label className="ui-label">
                  Facility / Equipment Name *
                </label>
                <input
                  type="text"
                  required
                  value={newFacility.title}
                  onChange={(event) => {
                    facilityHasChangesRef.current = true;
                    setNewFacility({ ...newFacility, title: event.target.value });
                    setFacilityFieldError('');
                    if (facilityModalStatus?.type === 'error') setFacilityModalStatus(null);
                  }}
                  placeholder="e.g. Secured Gated Parking"
                  className="ui-field rounded-xl"
                />
              </div>

              <div className={`grid gap-3 ${newFacility.category === 'comfort_room' || newFacility.category === 'parking' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                <div className="space-y-1">
                  <label className="ui-label">Category</label>
                  <FacilityCategorySelect
                    value={newFacility.category ?? 'parking'}
                    onChange={(category) => {
                      facilityHasChangesRef.current = true;
                      if (category !== newFacility.category) {
                        setFacilityRateAmounts({});
                        setCustomFacilityRates([]);
                        setFacilityRateErrors({});
                      }
                      setNewFacility({ ...newFacility, category });
                    }}
                  />
                </div>
                {newFacility.category !== 'comfort_room' && newFacility.category !== 'parking' && (
                  <div className="space-y-1">
                    <label className="ui-label">Rental Rate / Fee</label>
                    <div className="relative flex items-center">
                      <span className="absolute left-3.5 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">₱</span>
                      <input
                        type="text"
                        value={newFacility.price}
                        onChange={(event) => {
                          facilityHasChangesRef.current = true;
                          setNewFacility({ ...newFacility, price: event.target.value });
                        }}
                        placeholder="Free or 100"
                        className="ui-field rounded-xl pl-8"
                      />
                    </div>
                  </div>
                )}
              </div>

              {(newFacility.category === 'comfort_room' || newFacility.category === 'parking') && (
                <section className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4">
                  <h4 className="ui-card-title">
                    {newFacility.category === 'parking' ? 'Vehicle Type and Rates' : 'Usage Type and Rates'}
                  </h4>
                  <div className="space-y-3">
                    {FACILITY_RATE_OPTIONS[newFacility.category].map((option) => {
                      const selected = Object.prototype.hasOwnProperty.call(facilityRateAmounts, option.key);
                      const error = facilityRateErrors[option.key];
                      return (
                        <div key={option.key} className="space-y-2">
                          <label className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[length:var(--font-button)] font-semibold transition-colors ${
                            selected
                              ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] ring-2 ring-[var(--field-focus)]/20'
                              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]'
                          }`}>
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={(event) => {
                                facilityHasChangesRef.current = true;
                                setFacilityRateAmounts((current) => {
                                  if (event.target.checked) return { ...current, [option.key]: '' };
                                  const next = { ...current };
                                  delete next[option.key];
                                  return next;
                                });
                                setFacilityRateErrors((current) => {
                                  const next = { ...current };
                                  delete next[option.key];
                                  delete next.selection;
                                  return next;
                                });
                              }}
                              className="h-4 w-4 accent-[var(--field-focus)]"
                            />
                            {option.label}
                          </label>
                          {selected && (
                            <div className="space-y-1">
                              <label htmlFor={`facility-rate-${option.key}`} className="ui-label">
                                {option.label} Rate / Fee
                              </label>
                              <div className="relative flex items-center">
                                <span className="absolute left-3.5 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">₱</span>
                                <input
                                  id={`facility-rate-${option.key}`}
                                  type="text"
                                  inputMode="decimal"
                                  value={facilityRateAmounts[option.key]}
                                  onChange={(event) => {
                                    facilityHasChangesRef.current = true;
                                    setFacilityRateAmounts((current) => ({ ...current, [option.key]: event.target.value }));
                                    setFacilityRateErrors((current) => {
                                      const next = { ...current };
                                      delete next[option.key];
                                      return next;
                                    });
                                  }}
                                  placeholder="Free or 10"
                                  aria-invalid={Boolean(error)}
                                  className={`ui-field rounded-xl pl-8 ${error ? 'border-[var(--color-danger)]' : ''}`}
                                />
                              </div>
                              {error && <p className="ui-feedback-error" role="alert">{error}</p>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {facilityRateErrors.selection && (
                      <p className="ui-feedback-error" role="alert">{facilityRateErrors.selection}</p>
                    )}
                  </div>

                  <div className="space-y-3">
                    {customFacilityRates.map((rate) => {
                      const labelError = facilityRateErrors[`custom_${rate.localId}_label`];
                      const amountError = facilityRateErrors[`custom_${rate.localId}_amount`];
                      return (
                        <div key={rate.localId} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2">
                          <div className="space-y-1">
                            <label htmlFor={`custom-rate-label-${rate.localId}`} className="ui-label">Rate label</label>
                            <input
                              id={`custom-rate-label-${rate.localId}`}
                              type="text"
                              value={rate.label}
                              onChange={(event) => {
                                facilityHasChangesRef.current = true;
                                setCustomFacilityRates((current) => current.map((item) => item.localId === rate.localId ? { ...item, label: event.target.value } : item));
                                setFacilityRateErrors((current) => {
                                  const next = { ...current };
                                  delete next[`custom_${rate.localId}_label`];
                                  return next;
                                });
                              }}
                              placeholder="e.g. Towel rental"
                              aria-invalid={Boolean(labelError)}
                              className={`ui-field rounded-xl ${labelError ? 'border-[var(--color-danger)]' : ''}`}
                            />
                            {labelError && <p className="ui-feedback-error" role="alert">{labelError}</p>}
                          </div>
                          <div className="space-y-1">
                            <label htmlFor={`custom-rate-amount-${rate.localId}`} className="ui-label">Rate / Fee</label>
                            <div className="relative flex items-center">
                              <span className="absolute left-3 text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">₱</span>
                              <input
                                id={`custom-rate-amount-${rate.localId}`}
                                type="text"
                                inputMode="decimal"
                                value={rate.amount}
                                onChange={(event) => {
                                  facilityHasChangesRef.current = true;
                                  setCustomFacilityRates((current) => current.map((item) => item.localId === rate.localId ? { ...item, amount: event.target.value } : item));
                                  setFacilityRateErrors((current) => {
                                    const next = { ...current };
                                    delete next[`custom_${rate.localId}_amount`];
                                    return next;
                                  });
                                }}
                                placeholder="Free or 10"
                                aria-invalid={Boolean(amountError)}
                                className={`ui-field rounded-xl pl-7 ${amountError ? 'border-[var(--color-danger)]' : ''}`}
                              />
                            </div>
                            {amountError && <p className="ui-feedback-error" role="alert">{amountError}</p>}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              facilityHasChangesRef.current = true;
                              setCustomFacilityRates((current) => current.filter((item) => item.localId !== rate.localId));
                              setFacilityRateErrors((current) => {
                                const next = { ...current };
                                delete next[`custom_${rate.localId}_label`];
                                delete next[`custom_${rate.localId}_amount`];
                                return next;
                              });
                            }}
                            aria-label={`Remove ${rate.label || 'custom'} rate`}
                            className="mt-6 flex min-h-11 min-w-11 items-center justify-center rounded-full text-[var(--color-danger)] hover:bg-[var(--color-danger-bg)] cursor-pointer"
                          >
                            <XCircle className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      facilityHasChangesRef.current = true;
                      setCustomFacilityRates((current) => [...current, { localId: generateUUID(), label: '', amount: '' }]);
                    }}
                    className="btn-secondary min-h-11"
                  >
                    + Add other rate
                  </button>
                </section>
              )}

              <PhotoUploadGrid
                photos={facilityPhotos}
                removeDisabled={savingFacility}
                retryDisabled={uploadingFacilityPhotos || savingFacility}
                addDisabled={uploadingFacilityPhotos || savingFacility}
                onRemove={(photo) => void removeFacilityPhoto(photo)}
                onReorder={reorderFacilityPhotos}
                onRetry={(photo) => void retryFacilityPhoto(photo)}
                onFilesSelected={(files) => void handleFacilityPhotoFiles(files)}
              />

              <div className="space-y-1">
                <label className="ui-label">Description</label>
                <textarea
                  rows={2}
                  value={newFacility.description}
                  onChange={(event) => {
                    facilityHasChangesRef.current = true;
                    setNewFacility({ ...newFacility, description: event.target.value });
                  }}
                  placeholder="Description of the facility, capacity, fee if any..."
                  className="ui-field rounded-2xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={requestCloseFacilityEditor}
                  disabled={savingFacility}
                  className="btn-secondary disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFacility || uploadingFacilityPhotos}
                  className="btn-primary disabled:opacity-50"
                >
                  {savingFacility ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                      Saving...
                    </span>
                  ) : facilityOriginalSnapshotRef.current ? 'Save Changes' : 'Add Facility'}
                </button>
              </div>
            </form>
          </div>
          {showDiscardFacilityConfirmation && (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setShowDiscardFacilityConfirmation(false);
              }}
            >
              <div
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="discard-facility-title"
                className="w-full max-w-sm ui-modal"
              >
                <h4 id="discard-facility-title" className="ui-modal-title">Discard changes?</h4>
                <p className="mt-2 ui-modal-body">
                  Your facility edits and any photos still uploading will be discarded.
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDiscardFacilityConfirmation(false)}
                    className="btn-secondary"
                  >
                    Keep editing
                  </button>
                  <button
                    type="button"
                    onClick={() => void discardFacilityEditor()}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl bg-rose-700 px-4 py-2.5 text-[length:var(--font-btn)] font-medium text-white hover:bg-rose-800 cursor-pointer"
                  >
                    Discard
                  </button>
                </div>
              </div>
            </div>
          )}
          </div>
        </OwnerModalPortal>
      )}

      {/* ── MODAL: ADD RESORT GUIDELINE / RULE ── */}
      {showAddRule && (
        <OwnerModalPortal>
          <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto overscroll-contain bg-black/60 p-4 backdrop-blur-xs sm:p-6">
          <div className="my-2 w-full max-w-lg shrink-0 space-y-4 ui-modal sm:my-4 sm:space-y-5 sm:p-7">
            <div>
              <h3 className="ui-modal-title">
                {editingRuleId ? 'Edit Resort Guideline / Policy' : 'Add Resort Guideline / Policy'}
              </h3>
              <p className="text-[length:var(--font-feedback)] text-slate-500 dark:text-neutral-400 mt-1">
                Configure guidelines, safety warnings, and rules for tourists visiting your resort.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newRule.title.trim()) {
                  setToast({ type: 'error', message: 'Rule title is required.' });
                  return;
                }
                const item: ResortRuleItem = {
                  id: editingRuleId ?? `rule-${Date.now()}`,
                  type: newRule.type,
                  title: newRule.title.trim(),
                  description: newRule.description.trim(),
                  category: '',
                };
                const nextRules = editingRuleId
                  ? rules.map((rule) => rule.id === editingRuleId ? item : rule)
                  : [...rules, item];
                const previousRules = rules;
                const successMessage = editingRuleId
                  ? 'Resort rule updated successfully!'
                  : 'Added successfully!';

                setRules(nextRules);
                setShowAddRule(false);
                setEditingRuleId(null);
                setNewRule({ type: 'do', title: '', description: '', category: '' });

                void saveRulesSilently(nextRules).then((saved) => {
                  if (saved) {
                    setToast({ type: 'success', message: successMessage });
                  } else {
                    setRules(previousRules);
                    setToast({ type: 'error', message: 'Unable to save rule.' });
                  }
                });
              }}
              className="space-y-4"
            >
              {/* Type Switcher: Do's vs Dont's */}
              <div className="space-y-1.5">
                <label className="ui-label">
                  Rule Type *
                </label>
                <div className="grid grid-cols-2 p-1 bg-[var(--color-bg)] rounded-xl border border-[var(--color-border)] gap-1">
                  <button
                    type="button"
                    onClick={() => setNewRule({ ...newRule, type: 'do' })}
                    className={`min-h-11 rounded-lg text-[length:var(--font-button)] font-medium flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      newRule.type === 'do'
                        ? 'border border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] shadow-xs'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-title)]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Do&apos;s</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewRule({ ...newRule, type: 'dont' })}
                    className={`min-h-11 rounded-lg text-[length:var(--font-button)] font-medium flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      newRule.type === 'dont'
                        ? 'bg-rose-700 text-white shadow-xs'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-danger)]'
                    }`}
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Dont&apos;s</span>
                  </button>
                </div>
              </div>

              {/* Title Input */}
              <div className="space-y-1">
                <label className="ui-label">
                  Rule Headline *
                </label>
                <input
                  type="text"
                  required
                  value={newRule.title}
                  onChange={(e) => setNewRule({ ...newRule, title: e.target.value })}
                  placeholder={newRule.type === 'do' ? 'e.g. Wear life vests during high tide' : 'e.g. No glassware or bottles on shoreline'}
                  className="ui-field rounded-xl"
                />
              </div>

              {/* Description */}
              <div className="space-y-1">
                <label className="ui-label">
                  Explanation / Details
                </label>
                <textarea
                  rows={2}
                  value={newRule.description}
                  onChange={(e) => setNewRule({ ...newRule, description: e.target.value })}
                  placeholder="Provide additional context or instructions for guests..."
                  className="ui-field rounded-2xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddRule(false);
                    setEditingRuleId(null);
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                >
                  {editingRuleId ? 'Save Changes' : 'Save Guideline'}
                </button>
              </div>
            </form>
          </div>
          </div>
        </OwnerModalPortal>
      )}

      {/* ── MODAL: TOUR PREVIEW ── */}
      {showTourPreview && (
        <VirtualTourModal
          isOpen={showTourPreview}
          onClose={() => setShowTourPreview(false)}
          tourUrl={tourRequest?.requestedtoururl || formData.virtualtoururl}
          beachName={formData.name || 'Resort 360° Virtual Tour'}
        />
      )}

      <LocationPickerModal
        isOpen={showLocationPicker}
        onClose={() => setShowLocationPicker(false)}
        beachName={formData.name}
        location={formData.location || 'Barangay Binongkalan, Catmon, Cebu'}
        latitude={formData.latitude}
        longitude={formData.longitude}
        requireApprovalNotice={Boolean(formData.id)}
        submitButtonText={formData.id ? 'Request Pin Approval' : 'Set Map Pin'}
        onSave={async (coordinates) => {
          if (formData.id) {
            const response = await fetch('/api/owner/beach/coordinate-request', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                beachid: formData.id,
                requestedlatitude: Number(coordinates.latitude),
                requestedlongitude: Number(coordinates.longitude),
                requestedlocation: coordinates.location,
                requesternote: coordinates.note,
              }),
            });
            const data = await response.json();
            if (!response.ok) {
              throw new Error(data.error || 'Failed to submit map location request.');
            }
            notifyRealtimeSync('requests');
            setToast({ type: 'success', message: data.message || 'Map location request sent for admin approval.' });
            return;
          }

          setFormData((current) => ({
            ...current,
            location: coordinates.location,
            latitude: coordinates.latitude,
            longitude: coordinates.longitude,
          }));
          setErrors((current) => {
            const next = { ...current };
            delete next.coordinates;
            delete next.location;
            return next;
          });
        }}
      />

      </div>
    </div>
  );
}
