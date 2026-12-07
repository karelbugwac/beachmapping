'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const COOKIE_CONSENT_KEY = 'dtb_cookie_consent_v1';

export function CookieConsent() {
  const pathname = usePathname();
  const isDedicatedPortal =
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/owner') ||
    pathname?.startsWith('/staff') ||
    pathname === '/403' ||
    pathname === '/500' ||
    pathname === '/503' ||
    pathname === '/unauthorized';

  const [mounted, setMounted] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const bannerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!showBanner || isExiting) {
      document.documentElement.style.setProperty('--cookie-bar-height', '0px');
      return;
    }
    const banner = bannerRef.current;
    if (!banner) return;
    const updateBarHeight = () => {
      document.documentElement.style.setProperty(
        '--cookie-bar-height',
        `${Math.ceil(banner.getBoundingClientRect().height)}px`
      );
    };
    updateBarHeight();
    const observer = new ResizeObserver(updateBarHeight);
    observer.observe(banner);
    return () => {
      observer.disconnect();
      document.documentElement.style.setProperty('--cookie-bar-height', '0px');
    };
  }, [showBanner, isExiting]);

  useEffect(() => {
    setMounted(true);
    if (isDedicatedPortal) return;

    try {
      const stored = localStorage.getItem(COOKIE_CONSENT_KEY);
      if (!stored) {
        // Smooth slide-up after page settles
        const timer = setTimeout(() => setShowBanner(true), 700);
        return () => clearTimeout(timer);
      }
    } catch {
      // Storage access blocked
    }
  }, [isDedicatedPortal]);

  if (!mounted || isDedicatedPortal || (!showBanner && !isExiting)) return null;

  const dismissWithAction = (action: 'accepted' | 'essential_only' | 'declined') => {
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, action);
    } catch {
      // Ignore
    }
    setIsExiting(true);
    setTimeout(() => {
      setShowBanner(false);
      setIsExiting(false);
      setShowSettingsModal(false);
    }, 600);
  };

  return (
    <>
      {/* Full-Width Bottom Cookie Banner: Light Mode White, Dark Mode Navy Blue */}
      <aside
        ref={bannerRef}
        data-site-chrome="true"
        aria-label="Cookie and Privacy Consent"
        className={`fixed bottom-0 inset-x-0 w-full z-[9999] pointer-events-auto transform transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
          showBanner && !isExiting ? 'translate-y-0 opacity-100' : 'translate-y-full opacity-0'
        }`}
      >
        <div className="w-full bg-[var(--color-surface)] text-[var(--color-text)] border-t border-[var(--color-border)] shadow-[0_-12px_40px_rgba(0,0,0,0.12)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-10 py-4 sm:py-6 lg:py-7 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 sm:gap-6 lg:gap-8">
            
            {/* Left: Legal & Transparency Text */}
            <div className="flex-1 max-w-4xl">
              <p className="text-justify text-[length:var(--font-feedback)] sm:text-[length:var(--font-card-body)] leading-relaxed text-[var(--color-text)]">
                This site uses essential cookies to keep you signed in and remember your theme mode, plus count daily beach visits for resort operators. In compliance with the Philippine Data Privacy Act (RA 10173), we do not sell your personal data or track you across third-party websites. To manage what is stored, click on &ldquo;Cookies Settings&rdquo;. By clicking &ldquo;Accept All Cookies&rdquo;, you agree to our{' '}
                <Link
                  href="/privacy"
                  className="text-[var(--color-title)] underline font-semibold hover:opacity-80 transition-opacity"
                >
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link
                  href="/environmental-policy"
                  className="text-[var(--color-title)] underline font-semibold hover:opacity-80 transition-opacity"
                >
                  Environmental Policy
                </Link>
                .
              </p>
            </div>

            {/* Right: Actions Row */}
            <div className="w-full lg:w-auto flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3.5 shrink-0">
              <button
                type="button"
                onClick={() => dismissWithAction('accepted')}
                className="btn-primary w-full sm:w-auto sm:order-3 shrink-0 whitespace-nowrap"
              >
                Accept All Cookies
              </button>

              <div className="grid grid-cols-2 gap-2.5 w-full sm:contents">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(true)}
                  className="min-h-10 sm:min-h-11 px-3 rounded-md border border-[var(--color-border)] sm:border-transparent text-[var(--color-text)] hover:text-[var(--color-title)] font-medium sm:underline underline-offset-4 transition-colors text-[length:var(--font-button)] text-center sm:order-1 whitespace-nowrap cursor-pointer"
                >
                  Cookies Settings
                </button>

                <button
                  type="button"
                  onClick={() => dismissWithAction('declined')}
                  className="btn-secondary w-full sm:w-auto sm:order-2 whitespace-nowrap"
                >
                  Decline
                </button>
              </div>
            </div>

          </div>
        </div>
      </aside>

      {/* Cookies Settings Modal */}
      {showSettingsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-modal-title"
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/60"
        >
          <div className="ui-modal max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-4">
            <h3 id="cookie-modal-title" className="ui-modal-title">
              Cookie &amp; Privacy Preferences
            </h3>
            
            <p className="ui-modal-body text-justify">
              Dagat Ta Bai operates under Republic Act No. 10173 (Philippine Data Privacy Act). We only store what is strictly necessary to run this platform and measure aggregate beach interest:
            </p>

            <div className="space-y-3 pt-2">
              <div className="p-4 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="font-semibold text-[length:var(--font-card-body)] block text-[var(--color-title)]">
                    Login &amp; Site Settings
                  </span>
                  <span className="ui-card-body block text-justify">
                    Keeps you signed in securely and saves your chosen dark or light theme. Required for the website to function.
                  </span>
                </div>
                <span className="ui-feedback text-[var(--color-success)] shrink-0">
                  Always on
                </span>
              </div>

              <div className="p-4 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span className="font-semibold text-[length:var(--font-card-body)] block text-[var(--color-title)]">
                    Beach &amp; Page Visit Counts
                  </span>
                  <span className="ui-card-body block text-justify">
                    Counts total visits to beaches and pages so Binongkalan, Catmon resort owners know which destinations are popular. No personal identity is saved, and we never track you across other websites.
                  </span>
                </div>
                <span className="ui-feedback text-[var(--color-text-secondary)] shrink-0">
                  Optional
                </span>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3 pt-4 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => dismissWithAction('essential_only')}
                className="btn-secondary w-full sm:w-auto"
              >
                Save Essential Only
              </button>
              <button
                type="button"
                onClick={() => dismissWithAction('accepted')}
                className="btn-primary w-full sm:w-auto"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
