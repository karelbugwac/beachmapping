import React from 'react';

interface LogoLoaderProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function LogoLoader({ className = '', size = 'md' }: LogoLoaderProps) {
  const sizeClasses = {
    sm: 'w-10 h-10 border-2',
    md: 'w-14 h-14 sm:w-16 sm:h-16 border-3',
    lg: 'w-20 h-20 sm:w-24 sm:h-24 border-4',
  }[size];

  return (
    <div className={`relative flex items-center justify-center ${className}`}>
      <div
        className={`${sizeClasses} animate-spin rounded-full border-slate-300 dark:border-neutral-700 border-t-[#1F3F74] dark:border-t-[#F4BF3E]`}
        aria-label="Loading"
      />
    </div>
  );
}
