'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
} from 'lucide-react';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import { CoastalEmptyState } from '@/components/ui/coastal-empty-state';

interface FaqItem {
  q: string;
  a: string;
  category: 'General' | 'Visitors' | 'Owners' | 'Tides';
}

const FAQS_DATA: FaqItem[] = [
  {
    category: 'Visitors',
    q: 'How are beach GPS coordinates verified on the map?',
    a: 'Every coastal destination on Dagat Ta Bai is physically anchored to permanent GPS waypoints recorded along the shoreline of Barangay Binongkalan, Catmon. This ensures pinpoint accuracy whether navigating by car, motorcycle, or walking along public beach entryways.',
  },
  {
    category: 'Visitors',
    q: 'Are cottage rates and entrance fees up to date?',
    a: 'Yes. Rates, day-use hours, and cottage rental fees are coordinated directly with verified local caretakers and resort operators so you encounter zero surprise fees upon arrival.',
  },
  {
    category: 'Tides',
    q: 'How accurate is the tide status and weather forecast?',
    a: 'Our tide telemetry uses an anchored astronomical harmonic model calibrated specifically to  Binongkalan, Catmon coordinates, while marine weather data is synchronized directly with third-party provider to provide real-time wave heights, wind speed, and sea advisories.',
  },
  {
    category: 'Owners',
    q: 'How can beach owners register their resorts on Dagat Ta Bai?',
    a: 'Beach owners and caretakers can apply via our Apply page. After submitting your personal details, establishment info, municipal business permit, and completing the live KYC selfie verification, our team reviews the submission within 1 to 3 business days.',
  },
  {
    category: 'Owners',
    q: 'What permits are required for resort partner verification?',
    a: 'We require a valid Mayor’s or Municipal Business Permit issued by LGU Catmon (or provincial clearance) and Proof of Ownership or a valid Notarized Lease Contract. This safeguards both tourists and legitimate local entrepreneurs.',
  },
  {
    category: 'Owners',
    q: 'How does the live selfie KYC verification work?',
    a: 'During Step 4 of the application, owners take a live camera photo holding their official business permit and proof of ownership. This instant biometric check prevents fraudulent listings and ensures verified ownership.',
  },
  {
    category: 'General',
    q: 'Is Dagat Ta Bai free to use for beachgoers?',
    a: 'Yes, 100% free! Dagat Ta Bai is dedicated to open, honest public beach mapping without paywalls, hidden platform fees, or booking markups.',
  },
  {
    category: 'General',
    q: 'How can I report inaccurate rates, closed roads, or changed beach rules?',
    a: 'You can submit feedback immediately via our Contact Page. Our team will verify the information on the ground and update the listing promptly.',
  },
  {
    category: 'Visitors',
    q: 'Can I book cottages or pay entrance fees online through this website?',
    a: 'Dagat Ta Bai operates as an informational and navigational guide rather than a commercial middleman. We display verified contact numbers and rates so you can communicate directly with the local resort caretakers.',
  },
];

export default function FaqPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const categories = ['All', 'Visitors', 'Owners', 'Tides', 'General'];

  const filteredFaqs = FAQS_DATA.filter((faq) =>
    selectedCategory === 'All' || faq.category === selectedCategory
  );

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  return (
    <div className="flex flex-col min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
      
      {/* Page Header */}
      <section className="pt-12 sm:pt-16 pb-8 px-7 sm:px-8 lg:px-8 max-w-4xl mx-auto text-center space-y-3">
        <ScrollReveal direction="up" duration={650}>
          <h1 className="ui-section-title">
            Frequently Asked Questions
          </h1>
          <p className="ui-body text-[var(--color-text-secondary)] max-w-xl mx-auto mt-2">
            Clear answers to common questions about shoreline coordinates, astronomical tides, cottage rates, and owner verification in Binongkalan, Catmon.
          </p>
        </ScrollReveal>
      </section>

      <div className="max-w-4xl mx-auto px-7 sm:px-8 lg:px-8 pb-20 space-y-8 flex-1 w-full">
        
        {/* Scrollable Category Filter Pills */}
        <div className="overflow-x-auto pb-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex w-max min-w-full items-center justify-start gap-2 pt-1 sm:justify-center">
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 min-h-11 whitespace-nowrap px-4 py-2 rounded-full border text-[length:var(--font-button)] font-medium transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] ring-2 ring-[var(--field-focus)]/20 font-semibold'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-title)]'
                  }`}
                >
                  {cat === 'All'
                    ? 'All Questions'
                    : cat === 'Visitors'
                    ? 'Beachgoers'
                    : cat === 'Owners'
                    ? 'Resort Owners'
                    : cat === 'Tides'
                    ? 'Tides & Weather'
                    : 'General'}
                </button>
              );
            })}
          </div>
        </div>

        {/* FAQ Accordion List */}
        <div className="divide-y divide-[var(--color-border)] pt-2">
          {filteredFaqs.length === 0 ? (
            <div className="py-10">
              <CoastalEmptyState
                title="No matching questions found"
                description={'Try another category or select "All Questions".'}
              />
            </div>
          ) : (
            filteredFaqs.map((faq, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div key={index} className="py-4 sm:py-5 first:pt-0">
                  <button
                    type="button"
                    onClick={() => toggleFaq(index)}
                    className="w-full min-h-11 flex items-center justify-between text-left gap-4 group cursor-pointer"
                    aria-expanded={isOpen}
                  >
                    <span className="font-semibold text-[length:var(--font-h3)] text-[var(--color-title)] leading-relaxed">
                      {faq.q}
                    </span>
                    <div
                      className={`w-8 h-8 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] flex items-center justify-center flex-shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 border-[var(--field-focus)] text-[var(--field-focus)]' : 'text-[var(--color-text-secondary)]'
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="mt-3 ui-body text-[var(--color-text-secondary)] pl-0.5">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Help Direct Link */}
        <div className="pt-8 border-t border-[var(--color-border)] text-center space-y-3">
          <h2 className="ui-card-title">
            Still Have Questions?
          </h2>
          <p className="ui-card-body text-[var(--color-text-secondary)] max-w-sm mx-auto">
            Can&apos;t find what you&apos;re looking for? Get in touch with our team directly.
          </p>
          <div className="pt-1">
            <Link
              href="/contact"
              className="btn-primary rounded-full !px-8"
            >
              Contact Support
            </Link>
          </div>
        </div>

      </div>
    </div>
  );
}
