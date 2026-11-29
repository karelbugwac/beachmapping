import React from 'react';
import Image from 'next/image';

interface LogoLoaderProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function LogoLoader({ className = '', size = 'md' }: LogoLoaderProps) {
  const sizeClasses = {
    sm: 'w-14 h-14',
    md: 'w-20 h-20 sm:w-24 sm:h-24',
    lg: 'w-28 h-28 sm:w-32 sm:h-32',
  }[size];

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      {/* Icon itself with realistic Heartbeat (lub-dub rhythm) */}
      <div className={`relative ${sizeClasses} animate-heartbeat select-none`}>
        <Image
          src="/logo.png"
          alt="Dagat Ta Bai Loading"
          fill
          priority
          sizes="(max-width: 640px) 80px, 96px"
          className="object-contain select-none pointer-events-none drop-shadow-md"
        />
      </div>
    </div>
  );
}
