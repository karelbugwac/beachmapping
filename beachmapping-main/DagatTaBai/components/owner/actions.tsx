'use client';

import React from 'react';
import Link from 'next/link';
import {
  Camera,
  Coins,
  MessageSquare,
  Share2,
  Lock,
  ChevronRight,
} from 'lucide-react';

export function QuickActions() {
  const actions = [
    {
      title: 'Update Shoreline Photos & Cover',
      description: 'Upload high-resolution images of cottages, shallow waters, and sunsets.',
      href: '/owner/beach',
      icon: Camera,
    },
    {
      title: 'Adjust Cottage Rates & Day-Tour Fees',
      description: 'Keep entrance prices, table rentals, and family cabana rates current.',
      href: '/owner/beach',
      icon: Coins,
    },
    {
      title: 'Review Authentic Visitor Feedback',
      description: 'Read newly submitted ratings and feedback from verified beachgoers.',
      href: '/owner/reviews',
      icon: MessageSquare,
    },
    {
      title: 'Connect Official Facebook Page & Links',
      description: 'Link your resort Facebook page, Instagram profile, and direct booking links.',
      href: '/owner/links',
      icon: Share2,
    },
    {
      title: 'Manage Staff Login 6-Digit PIN',
      description: 'Update the 6-digit access code used by resort staff.',
      href: '/owner/account',
      icon: Lock,
    },
  ];

  return (
    <section
      className="ui-card p-6 sm:p-7 shadow-2xs space-y-4"
      aria-label="Resort Operations Actions"
    >
      <div className="border-b pb-3.5 border-[var(--color-border)]">
        <span className="text-[length:var(--font-label)] font-medium uppercase tracking-wider text-[var(--color-text-secondary)] block mb-0.5">
          Shortcuts
        </span>
        <h3 className="ui-card-title">
          Resort Operations
        </h3>
      </div>

      {/* List Rows with icon, title, description, and chevron */}
      <div className="divide-y divide-[var(--color-border)]">
        {actions.map((action, idx) => {
          const Icon = action.icon;

          return (
            <Link
              key={idx}
              href={action.href}
              prefetch={false}
              className="group flex items-center justify-between py-4 px-3 -mx-3 rounded-xl transition-colors hover:bg-[var(--color-bg)] min-h-[52px]"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-title)]">
                  <Icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </div>

                <div className="min-w-0 space-y-0.5">
                  <h4 className="text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)] transition-colors">
                    {action.title}
                  </h4>
                  <p className="ui-card-body truncate">
                    {action.description}
                  </p>
                </div>
              </div>

              <ChevronRight
                className="w-4 h-4 text-[var(--color-text-secondary)] group-hover:text-[var(--color-title)] transition-colors flex-shrink-0 ml-3"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
