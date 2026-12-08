'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminRedirect() {
  const router = useRouter();

  useEffect(() => {
    const checkAndRedirect = async () => {
      try {
        const response = await fetch('/api/auth/session', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const { user } = response.ok ? await response.json() : {};
        if (user?.role === 'admin') {
          router.replace('/admin/dashboard');
          return;
        }
      } catch (error) {
        console.error('Could not verify administrator session:', error);
      }
      router.replace('/admin/login');
    };
    void checkAndRedirect();
  }, [router]);

  return null;
}
