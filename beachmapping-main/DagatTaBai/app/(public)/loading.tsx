import React from 'react';
import { LogoLoader } from '@/components/ui/logo-loader';

export default function Loading() {
  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-white/80 dark:bg-black/80 backdrop-blur-sm pointer-events-none"
      aria-hidden="true"
    >
      <LogoLoader size="md" />
    </div>
  );
}
