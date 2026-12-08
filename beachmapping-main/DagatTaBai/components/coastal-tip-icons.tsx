import React from 'react';

export function SunVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <circle cx="18" cy="18" r="7.5" fill="#FBBF24" />
      <g stroke="#F59E0B" strokeWidth="2.4" strokeLinecap="round">
        <line x1="18" y1="3.5" x2="18" y2="7" />
        <line x1="18" y1="29" x2="18" y2="32.5" />
        <line x1="3.5" y1="18" x2="7" y2="18" />
        <line x1="29" y1="18" x2="32.5" y2="18" />
        <line x1="7.7" y1="7.7" x2="10.2" y2="10.2" />
        <line x1="25.8" y1="25.8" x2="28.3" y2="28.3" />
        <line x1="28.3" y1="7.7" x2="25.8" y2="10.2" />
        <line x1="10.2" y1="25.8" x2="7.7" y2="28.3" />
      </g>
    </svg>
  );
}

export function StormVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <path
        d="M10 21h16.5a4.5 4.5 0 0 0 .5-8.97A6.5 6.5 0 0 0 14.4 10.6 5.2 5.2 0 0 0 10 21Z"
        fill="#64748B"
      />
      <path d="M18.5 19l-4 7h4l-1.5 6 6.5-8.5h-4.2l1.7-4.5h-2.5Z" fill="#FBBF24" />
    </svg>
  );
}

export function UmbrellaRainVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <path d="M18 6C10.5 6 5 11.2 4.5 18h27C31 11.2 25.5 6 18 6Z" fill="#0EA5E9" />
      <path d="M18 6c-3.5 0-6.5 5.2-6.8 12h13.6C24.5 11.2 21.5 6 18 6Z" fill="#38BDF8" />
      <path d="M18 18v9.5a3 3 0 0 1-6 0" stroke="#1E3A5F" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <line x1="18" y1="4" x2="18" y2="6" stroke="#1E3A5F" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="9" cy="24" r="1.4" fill="#38BDF8" />
      <circle cx="27" cy="25" r="1.4" fill="#38BDF8" />
    </svg>
  );
}

export function PartlyCloudyVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <circle cx="13" cy="14" r="5.5" fill="#FBBF24" />
      <path
        d="M12 26h14.5a4.5 4.5 0 0 0 .5-8.97A6.5 6.5 0 0 0 14.4 15.6 5.2 5.2 0 0 0 12 26Z"
        fill="#E2E8F0"
        stroke="#94A3B8"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function NightMoonVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <path
        d="M22.5 7.5a10.5 10.5 0 1 0 7 15.5 11 11 0 0 1-7-15.5Z"
        fill="#FBBF24"
      />
      <circle cx="25" cy="11" r="1.3" fill="#FEF08A" />
      <circle cx="28" cy="15.5" r="1" fill="#FEF08A" />
    </svg>
  );
}

export function LifeVestVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <path
        d="M11 6h4l3 4 3-4h4l3 7v14a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V13l3-7Z"
        fill="#F97316"
      />
      <path d="M15 6h6l-3 5-3-5Z" fill="#0F172A" opacity="0.2" />
      <rect x="16.5" y="11" width="3" height="18" fill="#1E3A5F" />
      <rect x="8" y="19" width="20" height="3" rx="1" fill="#FBBF24" />
      <rect x="8" y="24" width="20" height="2.2" rx="1" fill="#1E3A5F" opacity="0.8" />
    </svg>
  );
}

export function WaveTideVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <path
        d="M4 21c3-7 9-12 16-12 5 0 8.5 2.8 8.5 6 0 2.5-2 4.2-4.5 4.2-2 0-3.2-1.2-3.2-2.7 0-1.1.8-2 1.8-2.3-.9-.9-2.2-1.4-3.7-1.4-4.2 0-7.7 3.5-9.2 8.2H4Z"
        fill="#0284C7"
      />
      <path
        d="M4 26.5c4-2.2 7.5-2.2 11.5 0s7.5 2.2 11.5 0c2-1.1 3.8-1.6 5-1.6"
        stroke="#38BDF8"
        strokeWidth="2.6"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function WindVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <path d="M5 14h16.5a3 3 0 1 0-3-3" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M5 19.5h22a3.2 3.2 0 1 1-3.2 3.2" stroke="#0EA5E9" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M8 25h10a2.5 2.5 0 1 1-2.5 2.5" stroke="#64748B" strokeWidth="2.3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function WaterBottleVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect x="15" y="4" width="6" height="3.5" rx="1" fill="#1E3A5F" />
      <path
        d="M14 9.5h8l1.5 3.5V29a2.5 2.5 0 0 1-2.5 2.5h-6A2.5 2.5 0 0 1 12.5 29V13L14 9.5Z"
        fill="#38BDF8"
      />
      <rect x="12.5" y="17" width="11" height="6" fill="#FFFFFF" opacity="0.7" />
    </svg>
  );
}

export function SunscreenSunglassesVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect x="7" y="10" width="11" height="20" rx="3" fill="#FBBF24" />
      <rect x="10" y="6" width="5" height="4" rx="1" fill="#F97316" />
      <circle cx="12.5" cy="19" r="3" fill="#FFFFFF" opacity="0.85" />
      <rect x="17" y="20" width="7" height="5" rx="2" fill="#0F172A" />
      <rect x="26" y="20" width="7" height="5" rx="2" fill="#0F172A" />
      <line x1="24" y1="22" x2="26" y2="22" stroke="#0F172A" strokeWidth="1.8" />
    </svg>
  );
}

export function SlipperCoralVectorIcon({ className = 'w-8 h-8 shrink-0' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect x="8" y="6" width="9" height="22" rx="4.5" transform="rotate(-8 12.5 17)" fill="#14B8A6" />
      <path d="M9.5 14c2-2.2 4.5-2.2 6.5 0" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <rect x="19" y="8" width="9" height="22" rx="4.5" transform="rotate(8 23.5 19)" fill="#0D9488" />
      <path d="M20.5 16c2-2.2 4.5-2.2 6.5 0" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
