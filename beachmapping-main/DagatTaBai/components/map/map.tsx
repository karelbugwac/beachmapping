'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import type { BeachRecord } from '@/lib/db/beaches';
import { getValidBeachCoordinates } from '@/lib/utils/beach-coordinates';

// Curated Coastal Palette: Blue, Yellow, Skyblue (3 colors)
export const PIN_PALETTE = [
  '#1F3F74', // Blue
  '#F4BF3E', // Yellow
  '#38BDF8', // Skyblue
];

export function getBeachPinColorByIndex(index: number): string {
  return PIN_PALETTE[index % PIN_PALETTE.length];
}

export function getBeachPinColor(id: string, beaches?: BeachRecord[]): string {
  if (beaches && beaches.length > 0) {
    const idx = beaches.findIndex((b) => b.id === id);
    if (idx !== -1) return PIN_PALETTE[idx % PIN_PALETTE.length];
  }
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash << 5) - hash + id.charCodeAt(i);
    hash |= 0;
  }
  return PIN_PALETTE[Math.abs(hash) % PIN_PALETTE.length];
}

// Simple flat pin design with numbered center
function createTeardropPinSvg(color: string, isSelected: boolean, pinNumber?: number): string {
  const scale = isSelected ? 1.15 : 1.0;
  const width = Math.round(36 * scale);
  const height = Math.round(48 * scale);
  const uid = pinNumber ?? Math.abs(color.split('').reduce((a, c) => a + c.charCodeAt(0), 0));

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 36 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <!-- Pin body -->
      <path d="M18 2C10 2 4 8 4 16C4 22 7.5 27 11.5 30.5L18 45L24.5 30.5C28.5 27 32 22 32 16C32 8 26 2 18 2Z" fill="${color}"/>
      <!-- White center circle -->
      <circle cx="18" cy="16" r="8" fill="#FFFFFF"/>
      <!-- Number -->
      ${
        pinNumber !== undefined
          ? `<text x="18" y="19" text-anchor="middle" fill="${color}" font-size="10" font-weight="600" font-family="system-ui,-apple-system,sans-serif">${pinNumber}</text>`
          : ''
      }
    </svg>
  `;
}

// Profile image pin for route destination
function createProfilePinSvg(profileImageUrl: string): string {
  const width = 48;
  const height = 56;

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 48 56" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0px 4px 8px rgba(15,23,42,0.3)); overflow: visible;">
      <!-- Chubby Teardrop Pin -->
      <path d="M24 2C13.4 2 4.5 10.9 4.5 21.5C4.5 36 21 51.5 22.3 52.8C22.8 53.3 25.2 53.3 25.7 52.8C27 51.5 43.5 36 43.5 21.5C43.5 10.9 34.6 2 24 2Z"
        fill="#1F3F74" />

      <!-- White Circle Background for Profile Image -->
      <circle cx="24" cy="21" r="12" fill="#FFFFFF" />

      <!-- Profile Image Clipped to Circle -->
      <defs>
        <clipPath id="profileClip">
          <circle cx="24" cy="21" r="10" />
        </clipPath>
      </defs>
      <image href="${profileImageUrl}" x="14" y="11" width="20" height="20" clip-path="url(#profileClip)" preserveAspectRatio="xMidYMid slice" />
    </svg>
  `;
}

interface MapViewProps {
  beaches: BeachRecord[];
  userLocation?: { lat: number; lng: number } | null;
  userProfileImage?: string | null;
  onUpdateUserLocation?: (loc: { lat: number; lng: number }) => void;
  onSelectBeach?: (beach: BeachRecord) => void;
  selectedBeachId?: string | null;
  routeActive?: boolean;
  routeCoordinates?: [number, number][] | null;
  travelMode?: 'car' | 'motorcycle' | 'commute' | 'walking';
  center?: [number, number];
  zoom?: number;
  flyToKey?: number;
  previewOnly?: boolean;
}

const DEFAULT_BINONGKALAN_CENTER: [number, number] = [10.6348, 124.0275];

export function MapView({
  beaches,
  userLocation,
  userProfileImage,
  onUpdateUserLocation,
  onSelectBeach,
  selectedBeachId,
  routeActive = false,
  routeCoordinates = null,
  travelMode = 'car',
  center = DEFAULT_BINONGKALAN_CENTER,
  zoom = 15,
  flyToKey = 0,
  previewOnly = false,
}: MapViewProps) {
  const [isClient, setIsClient] = useState(false);
  const [L, setL] = useState<any>(null);
  const [RL, setRL] = useState<any>(null);
  const mapRef = useRef<any>(null);

  // Traveling marker animation state
  const [travelIndex, setTravelIndex] = useState(0);

  useEffect(() => {
    setIsClient(true);
    Promise.all([import('leaflet'), import('react-leaflet')]).then(([leaflet, reactLeaflet]) => {
      setL(leaflet.default);
      setRL(reactLeaflet);
    });
  }, []);

  // Animate the traveling vehicle / walker along the route coordinates
  useEffect(() => {
    if (!routeActive || !routeCoordinates || routeCoordinates.length < 2) {
      setTravelIndex(0);
      return;
    }

    setTravelIndex(0);
    let currentIndex = 0;
    const totalPoints = routeCoordinates.length;

    // Smooth movement pacing: completes whole route in ~4 to 6 seconds
    const intervalMs = Math.max(45, Math.min(120, Math.floor(4500 / totalPoints)));

    const interval = setInterval(() => {
      currentIndex += 1;
      if (currentIndex >= totalPoints) {
        clearInterval(interval);
        // Pause at destination, then repeat smoothly
        setTimeout(() => {
          if (routeActive) {
            setTravelIndex(0);
          }
        }, 1800);
        return;
      }
      setTravelIndex(currentIndex);
    }, intervalMs);

    return () => clearInterval(interval);
  }, [routeActive, routeCoordinates]);

  // When route mode is active, display ONLY the selected destination beach
  const visibleBeaches = useMemo(() => {
    const candidates = routeActive && selectedBeachId
      ? beaches.filter((beach) => beach.id === selectedBeachId)
      : beaches;
    const seenIds = new Set<string>();
    const seenSlugs = new Set<string>();

    return candidates.filter((beach) => {
      if (beach.latitude === null || beach.longitude === null) return false;
      if (!getValidBeachCoordinates(beach.latitude, beach.longitude)) return false;
      const slug = beach.slug.toLowerCase();
      if (seenIds.has(beach.id) || (slug && seenSlugs.has(slug))) return false;
      seenIds.add(beach.id);
      if (slug) seenSlugs.add(slug);
      return true;
    });
  }, [beaches, routeActive, selectedBeachId]);

  // Memoize User GPS marker icon - Profile picture pin
  const userLocationIcon = useMemo(() => {
    if (!L) return null;
    if (userProfileImage) {
      return L.divIcon({
        className: 'user-loc-marker',
        html: `
          <svg width="48" height="60" viewBox="0 0 48 60" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0px 4px 8px rgba(15,23,42,0.3)); overflow: visible;">
            <!-- Pin silhouette -->
            <path d="M24 2C13.4 2 4.5 10.9 4.5 21.5C4.5 36 21 51.5 22.3 52.8C22.8 53.3 25.2 53.3 25.7 52.8C27 51.5 43.5 36 43.5 21.5C43.5 10.9 34.6 2 24 2Z" fill="#1F3F74"/>
            <!-- White circle background -->
            <circle cx="24" cy="21" r="14" fill="#FFFFFF" />
            <!-- Profile image clipped to circle - larger and centered -->
            <defs>
              <clipPath id="userProfileClip">
                <circle cx="24" cy="21" r="12" />
              </clipPath>
            </defs>
            <image href="${userProfileImage}" x="12" y="9" width="24" height="24" clip-path="url(#userProfileClip)" preserveAspectRatio="xMidYMid slice" />
          </svg>
        `,
        iconSize: [48, 60],
        iconAnchor: [24, 60],
      });
    }
    return L.divIcon({
      className: 'user-loc-marker',
      html: `
        <svg width="32" height="44" viewBox="0 0 32 44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Pin silhouette -->
          <path d="M16 2C8.82 2 3 7.82 3 15C3 25 14.5 39.5 15.3 40.4C15.7 40.8 16.3 40.8 16.7 40.4C17.5 39.5 29 25 29 15C29 7.82 23.18 2 16 2Z" fill="#1F3F74"/>
          <!-- White ring -->
          <circle cx="16" cy="15" r="9" fill="none" stroke="#FFFFFF" stroke-width="3"/>
          <!-- Center dot -->
          <circle cx="16" cy="15" r="4" fill="#FFFFFF"/>
        </svg>
      `,
      iconSize: [32, 44],
      iconAnchor: [16, 44],
    });
  }, [L, userProfileImage]);

  // Memoize Moving Vehicle / Pedestrian Marker icon
  const movingTravelerIcon = useMemo(() => {
    if (!L) return null;
    const vehicleSvg =
      travelMode === 'motorcycle'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>`
        : travelMode === 'commute'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4-.2-.8-.6-.9l-1.2-.3"/><path d="M4 18H2"/><path d="m2 5 1.5 13h16l1.5-13Z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>`
        : travelMode === 'walking'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.5v2"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.5v2"/></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`;

    return L.divIcon({
      className: 'moving-traveler-marker',
      html: `
        <div style="
          width: 36px;
          height: 36px;
          background: #1F3F74;
          border: 2.5px solid #ffffff;
          border-radius: 50%;
          box-shadow: 0 4px 14px rgba(31,63,116,0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.08s linear;
        ">
          ${vehicleSvg}
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });
  }, [L, travelMode]);

  // Memoize beach pin icons so route animation ticks don't recreate DOM icons
  const beachMarkersData = useMemo(() => {
    if (!L) return [];
    return visibleBeaches.map((beach, index) => {
      const isSelected = selectedBeachId === beach.id;
      const pinColor = getBeachPinColorByIndex(index);
      const coordinates = getValidBeachCoordinates(beach.latitude, beach.longitude);
      if (!coordinates) return null;
      
      const iconHtml = createTeardropPinSvg(pinColor, isSelected, index + 1);
      const customIcon = L.divIcon({
        className: 'beach-pin-marker',
        html: iconHtml,
        iconSize: isSelected ? [52, 71] : [44, 60],
        iconAnchor: isSelected ? [26, 67] : [22, 57],
      });
      const labelDirection: 'right' | 'left' = 'right';
      return {
        beach,
        pinColor,
        customIcon,
        labelDirection,
        position: [coordinates.latitude, coordinates.longitude] as [number, number],
      };
    });
  }, [L, visibleBeaches, selectedBeachId]);

  // Smoothly fly to target coordinates only when explicitly triggered (selecting a beach, Locate Me, or Go back to Binongkalan)
  // Never zoom out automatically if the user has zoomed in closer than `zoom`.
  useEffect(() => {
    if (!flyToKey || !mapRef.current || !center) return;
    try {
      const currentZoom =
        typeof mapRef.current.getZoom === 'function' ? mapRef.current.getZoom() : zoom;
      const targetZoom = Math.max(currentZoom, zoom);
      mapRef.current.flyTo(center, targetZoom, { duration: 0.8 });
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyToKey]);

  if (!isClient || !L || !RL) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-slate-100 dark:bg-black text-slate-500">
        <div className="w-6 h-6 border-2 border-brand-navy-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const { MapContainer, TileLayer, Marker, Tooltip, Polyline, ZoomControl } = RL;

  return (
    <div className="relative w-full h-full overflow-hidden">
      <MapContainer
        ref={(instance: any) => {
          if (instance) {
            mapRef.current = instance;
          }
        }}
        center={center}
        zoom={zoom}
        maxZoom={19}
        zoomControl={false}
        scrollWheelZoom={!previewOnly}
        dragging={!previewOnly}
        doubleClickZoom={!previewOnly}
        touchZoom={!previewOnly}
        boxZoom={!previewOnly}
        keyboard={!previewOnly}
        className="w-full h-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, tiles style by <a href="https://www.hotosm.org/">Humanitarian OpenStreetMap Team</a>'
          url="https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {!previewOnly && <ZoomControl position="bottomright" />}

        {/* Real SOLID Road Route Polyline (No Broken Lines) */}
        {routeActive && routeCoordinates && routeCoordinates.length > 0 && (
          <>
            {/* Ambient Shadow Layer */}
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: '#1F3F74',
                weight: 10,
                opacity: 0.22,
                lineJoin: 'round',
                lineCap: 'round',
              }}
            />
            {/* Solid Main Road Line */}
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: '#1F3F74',
                weight: 5.5,
                opacity: 0.95,
                lineJoin: 'round',
                lineCap: 'round',
              }}
            />
          </>
        )}

        {/* User GPS location marker with profile picture */}
        {userLocation && userLocationIcon && (
          <Marker
            position={[userLocation.lat, userLocation.lng]}
            icon={userLocationIcon}
            draggable={Boolean(onUpdateUserLocation)}
            eventHandlers={{
              dragend: (e: any) => {
                const pos = e.target?.getLatLng?.();
                if (pos && onUpdateUserLocation) {
                  onUpdateUserLocation({ lat: pos.lat, lng: pos.lng });
                }
              },
            }}
          >
            <Tooltip direction="top" offset={[0, -10]}>
              Your Location (drag to adjust)
            </Tooltip>
          </Marker>
        )}

        {/* Strictly Alternating Beach Pin Markers with matching text color */}
        {beachMarkersData.map((markerData) => markerData && (
          <Marker
            key={markerData.beach.id}
            position={markerData.position}
            icon={markerData.customIcon}
            eventHandlers={{
              click: () => onSelectBeach?.(markerData.beach),
            }}
          >
            <Tooltip
              permanent
              direction={markerData.labelDirection}
              offset={markerData.labelDirection === 'right' ? [14, -22] : [-14, -22]}
              className="beach-map-label"
            >
              <span
                className="font-display text-slate-600 dark:text-slate-300"
                style={{
                  fontWeight: 500,
                  fontSize: '12px',
                  letterSpacing: '-0.01em',
                }}
              >
                {markerData.beach.name}
              </span>
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

