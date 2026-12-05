'use client';

import React from 'react';

interface BrandWordmarkProps {
  isOnTransparentHero?: boolean;
  className?: string;
}

export function BrandWordmark({
  isOnTransparentHero = false,
  className = '',
}: BrandWordmarkProps) {
  const blueClass = isOnTransparentHero
    ? 'text-[#62a7b7] drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]'
    : 'text-[var(--field-focus)]';

  const yellowClass = isOnTransparentHero
    ? 'text-[var(--btn-primary-bg)] drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]'
    : 'text-[var(--btn-primary-bg)]';

  return (
    <span className={`navbar-brand tracking-normal normal-case inline-flex items-center ${className}`.trim()}>
      <span className={blueClass}>Dagat Ta</span>
      <span>&nbsp;</span>
      <span className={yellowClass}>Bai</span>
    </span>
  );
}
