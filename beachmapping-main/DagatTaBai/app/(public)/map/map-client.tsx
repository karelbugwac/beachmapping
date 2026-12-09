'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import {
  Navigation,
  ArrowRight,
  AlertCircle,
  Search,
  X,
  RotateCcw,
  Star,
  Loader2,
  Car,
  Bike,
  Footprints,
  Coins,
  Clock,
  MapPin,
  Bus,
  Phone,
  Mail,
} from 'lucide-react';
import { MapView } from '@/components/map/map';
import type { BeachRecord } from '@/lib/db/beaches';
import type { RouteResult } from '@/lib/db/route';
import { SeaRoute } from '@/components/ui/coastal-icons';
import { getValidBeachCoordinates } from '@/lib/utils/beach-coordinates';
import { matchesBeachSearch } from '@/lib/utils/beach-search';
import { useRealtimeSync } from '@/lib/realtime-sync';

function parseEntranceFee(
  entranceFee: string | null,
  adults?: string | null | undefined,
  children?: string | null | undefined,
  senior?: string | null | undefined
): string {
  let a = adults;
  let c = children;
  let s = senior;

  if (entranceFee && entranceFee.includes('|')) {
    const parts = entranceFee.split('|');
    if (!a && parts[0]) a = parts[0];
    if (!c && parts[1]) c = parts[1];
    if (!s && parts[2]) s = parts[2];
  }

  const chunks: string[] = [];
  if (a) chunks.push(`Adults ₱${a}`);
  if (c) chunks.push(`Children ₱${c}`);
  if (s) chunks.push(`Senior ₱${s}`);

  if (chunks.length > 0) return chunks.join(' · ');
  if (!entranceFee) return 'Contact resort';
  return `₱${entranceFee}`;
}

function parseOpeningHoursSummary(openingHours: string | any): string {
  try {
    const hours = typeof openingHours === 'string' ? JSON.parse(openingHours) : openingHours;
    if (!hours) return '6:00 AM - 7:00 PM';
    const sample = hours['Mon'] || hours['Sun'] || Object.values(hours)[0];
    return sample ? `Daily · ${sample}` : '6:00 AM - 7:00 PM';
  } catch {
    return 'Daily · 6:00 AM - 7:00 PM';
  }
}

function formatContactPhone(phone: string): string {
  if (!phone) return '';
  const cleaned = phone.trim();
  let local = cleaned.replace(/\D/g, '');
  while (local.startsWith('63')) local = local.slice(2);
  if (local.startsWith('0')) local = local.slice(1);
  return local ? `+63 ${local}` : cleaned;
}

export default function MapPageClient() {
  const searchParams = useSearchParams();
  const selectedSlugFromUrl = searchParams.get('beach');
  const routeFromUrl = searchParams.get('route') === 'true';

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [userProfileImage, setUserProfileImage] = useState<string | null>(null);
  const [beaches, setBeaches] = useState<BeachRecord[]>([]);
  const [selectedBeach, setSelectedBeach] = useState<BeachRecord | null>(null);
  // Restore the last located position for this session (no re-fly on mount)
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.sessionStorage.getItem('dtb:user-location');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng)) {
        return { lat: parsed.lat, lng: parsed.lng };
      }
    } catch {
      // ignore malformed storage
    }
    return null;
  });
  const [userFlyTo, setUserFlyTo] = useState<{ lat: number; lng: number; key: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState<'all' | 'mapped' | 'missing'>('all');
  const [beachLoadError, setBeachLoadError] = useState<string | null>(null);
  const [beachReloadTrigger, setBeachReloadTrigger] = useState(0);
  const [searchMapCenter, setSearchMapCenter] = useState<[number, number] | null>(null);
  const [travelMode, setTravelMode] = useState<'car' | 'motorcycle' | 'commute' | 'walking'>('car');
  const [showFullAbout, setShowFullAbout] = useState(false);

  const [routeActive, setRouteActive] = useState(false);
  const [routeData, setRouteData] = useState<RouteResult | null>(null);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [watchId, setWatchId] = useState<number | null>(null);
  const hasTriggeredInitialRouteRef = useRef(false);
  const routeSessionTokenRef = useRef(0);
  const pendingLocateCallbackRef = useRef<((loc: { lat: number; lng: number }) => void) | null>(null);
  const pendingLocateFlyRef = useRef(false);

  useEffect(() => {
    fetch('/api/auth/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        setSignedIn(Boolean(data?.user));
        if (data?.user?.profileimageurl) {
          setUserProfileImage(data.user.profileimageurl);
        }
      })
      .catch(() => setSignedIn(false));
  }, []);

  // Refresh from the database so owner edits appear without redeploying or reloading the map.
  useEffect(() => {
    let active = true;
    const refreshBeaches = async () => {
      try {
        const response = await fetch('/api/beaches', { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data)) {
          throw new Error(data?.error || 'Unable to load beach listings.');
        }
        if (!active) return;

        const latestBeaches = data as BeachRecord[];
        setBeaches(latestBeaches);
        setBeachLoadError(null);
        setSelectedBeach((current) => {
          if (current) {
            return latestBeaches.find((beach) => beach.id === current.id) || null;
          }
          if (selectedSlugFromUrl) {
            return latestBeaches.find(
              (beach) => beach.slug === selectedSlugFromUrl || beach.id === selectedSlugFromUrl
            ) || null;
          }
          return null;
        });
      } catch (error: unknown) {
        if (!active) return;
        const message = error instanceof Error ? error.message : 'Unable to load beach listings.';
        console.error('Error fetching beaches:', error);
        setBeachLoadError(message);
      }
    };

    void refreshBeaches();
    const intervalId = window.setInterval(() => void refreshBeaches(), 30_000);
    window.addEventListener('focus', refreshBeaches);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshBeaches);
    };
  }, [selectedSlugFromUrl, beachReloadTrigger]);

  useRealtimeSync(() => {
    setBeachReloadTrigger((prev) => prev + 1);
  });

  useEffect(() => {
    if (!/\b(binongkalan|catmon)\b/i.test(searchQuery)) {
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/maps/geocode?q=${encodeURIComponent(searchQuery.trim())}`,
          { signal: controller.signal }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to locate the searched area.');
        const result = data.results?.[0];
        if (
          result &&
          Number.isFinite(result.latitude) &&
          Number.isFinite(result.longitude)
        ) {
          setSearchMapCenter([result.latitude, result.longitude]);
        }
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        console.error('Unable to center the map on the searched area:', error);
      }
    }, 750);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [searchQuery]);

  const handleLocateMe = (onSuccess?: (loc: { lat: number; lng: number }) => void) => {
    if (typeof window === 'undefined' || !navigator.geolocation) {
      setLocationError('Location is not supported on this browser.');
      return;
    }

    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
    }

    pendingLocateCallbackRef.current = onSuccess ?? null;
    pendingLocateFlyRef.current = true;
    setLocating(true);
    setLocationError(null);

    const id = navigator.geolocation.watchPosition(
      (position) => {
        const loc = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        setUserLocation(loc);
        try {
          window.sessionStorage.setItem('dtb:user-location', JSON.stringify(loc));
        } catch {
          // storage may be unavailable; location still works in-memory
        }
        setLocating(false);
        if (pendingLocateFlyRef.current) {
          pendingLocateFlyRef.current = false;
          setUserFlyTo({ lat: loc.lat, lng: loc.lng, key: Date.now() });
        }
        const callback = pendingLocateCallbackRef.current;
        if (callback) {
          // Consume once so subsequent GPS ticks never re-trigger route calculation after Clear Route
          pendingLocateCallbackRef.current = null;
          callback(loc);
        }
      },
      (error) => {
        let errorMsg = 'Unable to detect location.';
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMsg = 'Please enable location access in browser settings.';
            break;
          case error.POSITION_UNAVAILABLE:
            errorMsg = 'Location unavailable. Try again.';
            break;
          case error.TIMEOUT:
            errorMsg = 'Location request timed out. Try again.';
            break;
          default:
            errorMsg = 'Unable to detect location.';
        }
        pendingLocateCallbackRef.current = null;
        pendingLocateFlyRef.current = false;
        setLocationError(errorMsg);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );

    setWatchId(id);
  };

  useEffect(() => {
    return () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, [watchId]);

  // STRICT RULE: Only executed when user explicitly clicks "Calculate Route"! NEVER AUTOMATICALLY!
  const executeRouteCalculation = async (
    originLoc: { lat: number; lng: number },
    destBeach: BeachRecord
  ) => {
    const coordinates = getValidBeachCoordinates(destBeach.latitude, destBeach.longitude);
    if (!coordinates) {
      setLocationError('This beach has no map coordinates yet.');
      return;
    }

    const requestToken = ++routeSessionTokenRef.current;
    setRoutingLoading(true);
    setLocationError(null);

    try {
      const res = await fetch('/api/maps/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: originLoc,
          destination: { lat: coordinates.latitude, lng: coordinates.longitude },
          travelMode,
        }),
      });

      if (!res.ok) {
        throw new Error('Routing service could not calculate route.');
      }

      const data: RouteResult = await res.json();
      if (requestToken !== routeSessionTokenRef.current) return;
      setRouteData(data);
      setRouteActive(true);
    } catch (err: unknown) {
      if (requestToken !== routeSessionTokenRef.current) return;
      const msg = err instanceof Error ? err.message : 'Route calculation failed.';
      setLocationError(msg);
    } finally {
      if (requestToken === routeSessionTokenRef.current) {
        setRoutingLoading(false);
      }
    }
  };

  const handleCalculateRoute = () => {
    if (signedIn === false) {
      const redirectTarget = selectedBeach
        ? `/map?beach=${encodeURIComponent(selectedBeach.slug)}&route=true`
        : '/map';
      window.location.href = `/login?redirect=${encodeURIComponent(redirectTarget)}`;
      return;
    }
    if (!selectedBeach) return;
    if (!getValidBeachCoordinates(selectedBeach.latitude, selectedBeach.longitude)) {
      setLocationError('This beach has no map coordinates yet.');
      return;
    }

    if (userLocation) {
      executeRouteCalculation(userLocation, selectedBeach);
    } else {
      handleLocateMe((loc) => {
        executeRouteCalculation(loc, selectedBeach);
      });
    }
  };

  // Auto-calculate route if redirected from beach profile with ?route=true
  useEffect(() => {
    if (selectedBeach && routeFromUrl && !hasTriggeredInitialRouteRef.current) {
      hasTriggeredInitialRouteRef.current = true;
      handleCalculateRoute();
    }
  }, [selectedBeach, routeFromUrl]);

  // Explicit User Action: Clear Route - stays cleared permanently
  const handleClearRoute = () => {
    routeSessionTokenRef.current += 1;
    pendingLocateCallbackRef.current = null;
    setRoutingLoading(false);
    setRouteActive(false);
    setRouteData(null);
    if (typeof window !== 'undefined' && window.location.search.includes('route=true')) {
      const nextUrl = selectedBeach
        ? `/map?beach=${encodeURIComponent(selectedBeach.slug)}`
        : '/map';
      window.history.replaceState(null, '', nextUrl);
    }
  };

  // Search all active listings, including those that cannot yet be pinned.
  const filteredBeaches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return beaches.filter(
      (beach) => {
        const hasCoordinates = Boolean(
          getValidBeachCoordinates(beach.latitude, beach.longitude)
        );
        if (locationFilter === 'mapped' && !hasCoordinates) return false;
        if (locationFilter === 'missing' && hasCoordinates) return false;
        if (!q) return true;
        return matchesBeachSearch(beach, q);
      }
    );
  }, [beaches, searchQuery, locationFilter]);

  const selectedBeachImages = useMemo(() => {
    if (!selectedBeach) return [];
    return Array.from(new Set([
      selectedBeach.cover_image,
      ...selectedBeach.images.map((image) => image.photo_url),
    ].filter((image): image is string => Boolean(image))));
  }, [selectedBeach]);
  const selectedBeachCoordinates = selectedBeach
    ? getValidBeachCoordinates(selectedBeach.latitude, selectedBeach.longitude)
    : null;

  const travelModes: Array<{
    id: typeof travelMode;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: 'car', label: 'Car', icon: <Car className="w-3.5 h-3.5" /> },
    { id: 'motorcycle', label: 'Motor', icon: <Bike className="w-3.5 h-3.5" /> },
    { id: 'commute', label: 'Commute', icon: <Bus className="w-3.5 h-3.5" /> },
    { id: 'walking', label: 'Walk', icon: <Footprints className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="relative isolate z-0 w-full h-[calc(100dvh-var(--navbar-height))] overflow-hidden flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      <div className={`absolute top-3 sm:top-4 left-3 right-3 transition-all duration-300 ${selectedBeach && !routeActive ? 'sm:left-[445px]' : 'sm:left-6'} sm:right-6 z-30 pointer-events-none`}>
        <div className="max-w-2xl mx-auto flex items-center gap-2">
          <div className="relative flex-1 pointer-events-auto bg-[var(--field-bg)] rounded-full shadow-md border border-[var(--field-border)] focus-within:border-[var(--field-focus)] focus-within:ring-2 focus-within:ring-[var(--field-focus)]/20 flex items-center px-4 min-h-11">
            <Search className="w-4 h-4 text-[var(--color-text-secondary)] mr-2.5 flex-shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSelectedBeach(null);
                setSearchMapCenter(null);
                setSearchQuery(e.target.value);
              }}
              placeholder="Search beaches or resorts..."
              aria-label="Search beaches or resorts"
              className="w-full !border-0 !bg-transparent !rounded-none !shadow-none text-[length:var(--font-input)] text-[var(--field-text)] placeholder:text-[var(--field-placeholder)] focus-visible:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center justify-center min-h-9 min-w-9 text-[var(--color-text-secondary)] hover:text-[var(--color-title)] ml-1 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleLocateMe()}
            disabled={locating}
            aria-label={locating ? 'Locating your position' : userLocation ? 'GPS located' : 'Locate me'}
            aria-busy={locating}
            className={`pointer-events-auto rounded-full shadow-md flex-shrink-0 gap-2 !px-5 ${
              !selectedBeach && !routeActive ? 'btn-primary' : 'btn-secondary !bg-[var(--color-surface)]'
            }`}
            title="Detect Current GPS Location"
          >
            <Navigation className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">
              {locating ? 'Locating…' : userLocation ? 'GPS Located' : 'Locate Me'}
            </span>
          </button>
        </div>
        {(searchQuery.trim() || locationFilter !== 'all') && (
          <div className="max-w-2xl mx-auto mt-2 max-h-[45vh] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-xl pointer-events-auto">
            <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 bg-[var(--color-surface)] px-2 py-1.5 text-[length:var(--font-label)] text-[var(--color-text-secondary)] border-b border-[var(--color-border)]">
              <span>{filteredBeaches.length} matching beach listings</span>
              <label className="flex items-center gap-2">
                <span className="ui-label">Map filter</span>
                <select
                  value={locationFilter}
                  onChange={(event) => setLocationFilter(event.target.value as typeof locationFilter)}
                  className="ui-field !w-auto !min-h-10 !py-1 !px-2.5 text-[length:var(--font-input)]"
                >
                  <option value="all">All listings</option>
                  <option value="mapped">With map location</option>
                  <option value="missing">Needs map location</option>
                </select>
              </label>
            </div>
            {filteredBeaches.length > 0 ? (
              filteredBeaches.map((beach) => {
                const hasCoordinates = Boolean(
                  getValidBeachCoordinates(beach.latitude, beach.longitude)
                );
                return (
                  <button
                    key={beach.id}
                    type="button"
                    onClick={() => setSelectedBeach(beach)}
                    className="flex w-full min-h-11 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left hover:bg-[var(--color-bg)] transition-colors cursor-pointer"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                        {beach.name}
                      </span>
                      <span className="block truncate text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                        {beach.location || 'Address not provided'}
                      </span>
                    </span>
                    <span className={`shrink-0 text-[length:var(--font-label)] font-medium ${hasCoordinates ? 'text-emerald-700 dark:text-emerald-400' : 'text-[var(--color-text-secondary)]'}`}>
                      {hasCoordinates ? 'Mapped' : 'Map location missing'}
                    </span>
                  </button>
                );
              })
            ) : (
              <p className="px-3 py-4 text-center text-[length:var(--font-card-body)] text-[var(--color-text-secondary)]">
                No listings match this search and filter.
              </p>
            )}
          </div>
        )}
      </div>

      {beachLoadError && (
        <div className="absolute top-20 left-1/2 z-30 flex w-[90%] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl bg-rose-700 px-4 py-3 text-[length:var(--font-feedback)] font-medium text-white shadow-lg pointer-events-auto">
          <span>Beach listings could not be loaded: {beachLoadError}</span>
          <button
            type="button"
            onClick={() => setBeachReloadTrigger((value) => value + 1)}
            className="shrink-0 underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}
      {locationError && (
        <div className="absolute top-18 sm:top-20 left-1/2 -translate-x-1/2 z-30 max-w-md w-[90%] bg-rose-700 text-white text-[length:var(--font-feedback)] font-medium px-5 py-2.5 rounded-full shadow-lg flex items-center justify-between gap-3 pointer-events-auto">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{locationError}</span>
          </div>
          <button type="button" onClick={() => setLocationError(null)} aria-label="Dismiss error" className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {routeActive && selectedBeach && routeData && (
        <div className="absolute top-20 left-3 right-3 sm:left-6 sm:right-6 z-30 pointer-events-none">
          <div className="max-w-2xl mx-auto pointer-events-auto ui-surface p-4 rounded-xl shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-center flex-shrink-0 text-[var(--color-title)] shadow-sm">
                {travelMode === 'motorcycle' ? (
                  <Bike className="w-5 h-5" />
                ) : travelMode === 'commute' ? (
                  <Bus className="w-5 h-5" />
                ) : travelMode === 'walking' ? (
                  <Footprints className="w-5 h-5" />
                ) : (
                  <Car className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-0.5">
                <div className="text-[length:var(--font-card-body)] font-semibold flex items-center gap-2 text-[var(--color-title)]">
                  <span>Your Location</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                  <span>{selectedBeach.name}</span>
                </div>
                <div className="text-[length:var(--font-label)] text-[var(--color-text-secondary)] flex items-center gap-2 pt-0.5">
                  <span>Distance: <strong className="text-[var(--color-title)]">{routeData.distanceKm} km</strong></span>
                  <span>&bull;</span>
                  <span>Est. Time: <strong className="text-[var(--color-title)]">{routeData.durationFormatted}</strong></span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearRoute}
              className="btn-primary rounded-full gap-1.5 !px-6 self-end sm:self-center shadow-md"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Clear Route</span>
            </button>
          </div>
        </div>
      )}

      <div className="w-full h-full">
        <MapView
          beaches={filteredBeaches}
          userLocation={userLocation}
          userProfileImage={userProfileImage}
          onSelectBeach={(b) => setSelectedBeach(b)}
          selectedBeachId={selectedBeach?.id}
          routeActive={routeActive}
          routeCoordinates={routeData?.coordinates || null}
          travelMode={travelMode}
          flyToTarget={userFlyTo}
          center={selectedBeachCoordinates
            ? [selectedBeachCoordinates.latitude, selectedBeachCoordinates.longitude]
            : searchMapCenter || [10.6348, 124.0275]}
          zoom={selectedBeachCoordinates ? 16 : 15}
        />
      </div>

      {selectedBeach && !routeActive && (
        <aside
          aria-label={`${selectedBeach.name} beach details`}
          className="ui-sidebar fixed inset-x-0 bottom-0 z-40 max-h-[85vh] rounded-t-3xl flex flex-col pointer-events-auto overflow-hidden sm:absolute sm:inset-auto sm:top-0 sm:left-0 sm:bottom-0 sm:h-full sm:max-h-full sm:w-[410px] md:w-[430px] sm:rounded-none"
        >
          <button
            type="button"
            onClick={() => setSelectedBeach(null)}
            className="w-12 h-1.5 rounded-full bg-[var(--color-border)] mx-auto mt-2.5 mb-1 sm:hidden flex-shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
            aria-label="Close beach details"
          />

          <div className="px-4 pt-3 pb-2 sm:px-5 sm:pt-4 sm:pb-2.5 flex items-start justify-between gap-3 flex-shrink-0">
            <div className="min-w-0 flex-1">
              <h3 className="ui-card-title truncate">
                {selectedBeach.name}
              </h3>
              <p className="text-[length:var(--font-label)] text-[var(--color-text-secondary)] flex items-center gap-1 mt-0.5 truncate">
                <Navigation className="w-3 h-3 text-[var(--color-title)] flex-shrink-0" />
                <span>{selectedBeach.location || 'Binongkalan, Catmon, Cebu'}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedBeach(null)}
              className="inline-flex items-center justify-center min-h-10 min-w-10 rounded-full text-[var(--color-text-secondary)] hover:text-[var(--color-title)] hover:bg-[var(--color-surface)] cursor-pointer transition-colors shrink-0"
              aria-label="Close details"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 no-scrollbar">
            <div className="relative w-full h-48 sm:h-52 rounded-xl overflow-hidden bg-neutral-900 shadow-sm border border-[var(--color-border)] flex-shrink-0">
              {selectedBeach.virtualtoururl ? (
                <div className="relative w-full h-full">
                  <iframe
                    src={selectedBeach.virtualtoururl}
                    title={`${selectedBeach.name} 360 Virtual Tour`}
                    className="w-full h-full border-0 pointer-events-auto"
                    allow="accelerometer; gyroscope; magnetometer; fullscreen"
                    loading="lazy"
                  />
                </div>
              ) : selectedBeach.cover_image || selectedBeach.images?.[0]?.photo_url ? (
                <div className="relative w-full h-full">
                  <Image
                    src={selectedBeach.cover_image || selectedBeach.images[0].photo_url}
                    alt={selectedBeach.name}
                    fill
                    className="object-cover"
                    style={{ objectPosition: selectedBeach.cover_image_position || '50% 50%' }}
                    sizes="430px"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                </div>
              ) : (
                <div className="relative w-full h-full flex flex-col items-center justify-center bg-[#144679] text-white p-4 text-center">
                  <Navigation className="w-8 h-8 text-[#62a7b7] mb-1" />
                  <span className="text-[length:var(--font-card-body)] font-semibold text-white">{selectedBeach.name}</span>
                  <span className="text-[length:var(--font-label)] text-white/80">
                    {selectedBeach.location || 'Location not provided'}
                  </span>
                </div>
              )}

              {selectedBeach.averagerating > 0 && (
                <div className="absolute top-3 right-3 bg-black/75 backdrop-blur-md text-white px-2.5 py-1 rounded-full text-[length:var(--font-label)] font-semibold flex items-center gap-1 border border-white/15 shadow-sm z-10 pointer-events-none">
                  <Star className="w-3.5 h-3.5 fill-[var(--color-gold)] text-[var(--color-gold)]" />
                  <span>{selectedBeach.averagerating.toFixed(1)}</span>
                </div>
              )}
            </div>

            {selectedBeach.description && (
              <div className="pt-1">
                <span className="block text-[length:var(--font-label)] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  About
                </span>
                <p className={`ui-card-body ${showFullAbout ? '' : 'line-clamp-3'}`}>
                  {selectedBeach.description}
                </p>
                {selectedBeach.description.length > 130 && (
                  <button
                    type="button"
                    onClick={() => setShowFullAbout(!showFullAbout)}
                    className="mt-1 text-[length:var(--font-button)] font-semibold text-[var(--color-title)] hover:underline cursor-pointer"
                  >
                    {showFullAbout ? 'See less' : 'See more'}
                  </button>
                )}
              </div>
            )}

            {(selectedBeach.contactphone || selectedBeach.contactemail) && (
              <div className="space-y-1.5 pt-0.5 ui-card-body">
                <span className="block text-[length:var(--font-label)] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Contact Information
                </span>
                {selectedBeach.contactphone && (
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-[var(--color-title)] shrink-0" />
                    <span>{formatContactPhone(selectedBeach.contactphone)}</span>
                  </div>
                )}
                {selectedBeach.contactemail && (
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-[var(--color-title)] shrink-0" />
                    <span className="truncate">{selectedBeach.contactemail}</span>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1 ui-card-body">
              <span className="font-semibold text-[var(--color-title)] flex items-center gap-2 shrink-0">
                <Clock className="w-4 h-4 text-[var(--color-title)]" />
                <span>Operating Hours</span>
              </span>
              <span className="font-medium text-right">
                {parseOpeningHoursSummary(selectedBeach.openinghours)}
              </span>
            </div>

            {selectedBeach.entrancefee && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1 ui-card-body">
                <span className="font-semibold text-[var(--color-title)] shrink-0">
                  Entrance Fee
                </span>
                <span className="font-semibold text-[var(--color-title)] text-right">
                  {parseEntranceFee(selectedBeach.entrancefee, selectedBeach.entrance_fee_adults, selectedBeach.entrance_fee_children, selectedBeach.entrance_fee_senior)}
                </span>
              </div>
            )}

            <div className="space-y-2 pt-1">
              <span className="block text-[length:var(--font-label)] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                Travel Mode
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Travel mode">
                {travelModes.map((mode) => {
                  const isActive = travelMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setTravelMode(mode.id)}
                      aria-pressed={isActive}
                      className={`rounded-full border min-h-11 py-2 px-3 sm:px-2 text-[length:var(--font-button)] font-medium flex items-center justify-center gap-2 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        isActive
                          ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] ring-2 ring-[var(--field-focus)]/20 font-semibold'
                          : 'border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:text-[var(--color-title)]'
                      }`}
                    >
                      {mode.icon}
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {!selectedBeachCoordinates && (
              <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-[length:var(--font-feedback)] text-[var(--color-text)]">
                No verified map coordinates are available for this listing, so it is not shown as a marker.
                <Link href="/owner/beach" className="ml-1 font-semibold text-[var(--color-title)] underline">
                  Owners can update its map location.
                </Link>
              </div>
            )}
            {selectedBeachImages.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1" aria-label="Beach photos">
                {selectedBeachImages.map((image, index) => (
                  <div key={`${image}-${index}`} className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md border border-[var(--color-border)]">
                    <Image
                      src={image}
                      alt={`${selectedBeach.name} photo ${index + 1}`}
                      fill
                      className="object-cover"
                      sizes="80px"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-4 sm:p-5 bg-[var(--sidebar-bg)] border-t border-[var(--color-border)] flex items-center gap-2.5 flex-shrink-0">
            <Link
              href={`/beaches/${selectedBeach.slug}`}
              className="btn-secondary flex-1 rounded-full gap-1.5 text-center !normal-case tracking-normal"
            >
              <span>View Details</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>

            <button
              type="button"
              onClick={handleCalculateRoute}
              disabled={routingLoading}
              className="btn-primary flex-1 rounded-full gap-1.5 shadow-sm !normal-case tracking-normal"
            >
              {routingLoading ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <SeaRoute size={14} />
              )}
              <span>{routingLoading ? 'Calculating...' : 'Calculate Route'}</span>
            </button>
          </div>
        </aside>
      )}
    </div>
  );
}
