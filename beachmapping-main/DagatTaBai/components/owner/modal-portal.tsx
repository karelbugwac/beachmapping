'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function OwnerModalPortal({ children }: { children: ReactNode }) {
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setPortalRoot(document.body));

    return () => window.cancelAnimationFrame(frame);
  }, []);

  return portalRoot ? createPortal(<div className="owner-portal contents">{children}</div>, portalRoot) : null;
}
