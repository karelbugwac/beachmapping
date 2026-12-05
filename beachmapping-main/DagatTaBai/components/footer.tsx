'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { Mail, MapPin } from 'lucide-react';
import { BrandWordmark } from '@/components/ui/brand-wordmark';

export function Footer() {
  const pathname = usePathname();

  if (pathname !== '/') return null;

  return (
    <footer
      className="bg-[var(--color-bg)] border-t border-[var(--color-border)] transition-colors duration-200 pt-12 pb-8 text-[var(--color-text)]"
      style={{ paddingBottom: 'calc(2rem + var(--cookie-bar-height, 0px))' }}
    >
      <div className="max-w-7xl mx-auto px-7 sm:px-8 lg:px-8 space-y-10">
        <div className="flex flex-col lg:flex-row justify-between items-start gap-10 lg:gap-12">
          <div className="w-full lg:max-w-xs space-y-3.5 flex-shrink-0">
            <Link href="/" className="inline-flex min-h-11 items-center gap-2.5">
              <div className="relative w-8 h-8 flex-shrink-0 flex items-center justify-center">
                <Image
                  src="/logo.png"
                  alt="Dagat Ta Bai"
                  width={34}
                  height={34}
                  style={{ width: 'auto', height: 'auto' }}
                  className="object-contain"
                />
              </div>
              <BrandWordmark />
            </Link>
            <div className="space-y-1.5">
              <p className="footer-tagline">
                See beyond pictures
              </p>
              <p className="footer-text">
                Real beaches. Real coastlines. No filters, no pretending. Dagat Ta Bai keeps Binongkalan, Catmon authentic, transparent, and worth discovering.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[140px_180px_1fr] lg:grid-cols-[150px_190px_1fr] gap-8 sm:gap-8 lg:gap-10 w-full lg:max-w-2xl xl:max-w-3xl">
            <div className="space-y-3">
              <h3 className="footer-heading">
                Explore
              </h3>
              <ul className="space-y-2">
                <li><Link href="/" className="footer-link">Home</Link></li>
                <li><Link href="/weather" className="footer-link">Weather Forecast</Link></li>
                <li><Link href="/about" className="footer-link">About Us</Link></li>
                <li><Link href="/register?redirect=/apply" className="footer-link">Apply as Beach Owner</Link></li>
                <li><Link href="/contact" className="footer-link">Contact</Link></li>
                <li><Link href="/faq" className="footer-link">FAQs</Link></li>
                <li><Link href="/feedback" className="footer-link">Feedback</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="footer-heading">
                Legal &amp; Guidelines
              </h3>
              <ul className="space-y-2">
                <li><Link href="/privacy" className="footer-link">Privacy Policy</Link></li>
                <li><Link href="/environmental-policy" className="footer-link">Environmental Policy</Link></li>
                <li><Link href="/terms" className="footer-link">Terms of Use</Link></li>
                <li><Link href="/community-guidelines" className="footer-link">Community Guidelines</Link></li>
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="footer-heading">
                Get in Touch
              </h3>
              <div className="space-y-2.5 footer-link">
                <div className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-[var(--color-title)] flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <a
                    href="https://mail.google.com/mail/?view=cm&fs=1&to=support.dagattabai@gmail.com&su=Inquiry%20-%20Dagat%20Ta%20Bai&body=Hello%20Dagat%20Ta%20Bai%20Support,%0A%0AMy%20concern%20is:%20"
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Compose email directly in Gmail"
                    className="footer-link hover:underline"
                  >
                    support.dagattabai@gmail.com
                  </a>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[var(--color-title)] flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="footer-link">Barangay Binongkalan, Catmon, Cebu 6006</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="pt-6 border-t border-[var(--color-border)] text-center">
          <p className="footer-copyright">
            © 2026 Dagat Ta Bai. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
