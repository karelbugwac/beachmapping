import React from 'react';
import Link from 'next/link';
import { ERROR_SVG_BY_IMAGE } from '@/components/ui/error-illustrations';

export interface ErrorStateProps {
  code: string;
  label: string;
  title: string;
  message: string;
  hint?: string;
  image: string;
  actionLabel?: string;
  actionHref?: string;
}

export const ERROR_PAGES: Record<'404' | '403' | '500' | '503', ErrorStateProps> = {
  '404': {
    code: '404',
    label: 'Error 404 · Not found',
    title: 'This page drifted out to sea',
    message: "We couldn't find the page you're looking for.",
    image: '/404.svg',
    actionLabel: 'Back Home',
    actionHref: '/',
  },
  '403': {
    code: '403',
    label: 'Error 403 · Access denied',
    title: 'This treasure is locked',
    message: "You don't have permission to view this page.",
    image: '/403.svg',
  },
  '500': {
    code: '500',
    label: 'Error 500 · Server error',
    title: 'Our server sank for a moment',
    message: 'Something went wrong on our side, not yours.',
    hint: 'Please wait a short while and refresh the page to try again.',
    image: '/500.svg',
  },
  '503': {
    code: '503',
    label: 'Error 503 · Service unavailable',
    title: 'The lighthouse is off for now',
    message: "We're down for maintenance or riding out heavy traffic. Please check back shortly.",
    image: '/503.svg',
  },
};

export function ErrorState({
  code,
  label,
  title,
  message,
  hint,
  image,
  actionLabel,
  actionHref,
}: ErrorStateProps) {
  const normalizedImage = image.startsWith('/') ? image : `/${image}`;
  const inlineSvg =
    ERROR_SVG_BY_IMAGE[normalizedImage] ?? ERROR_SVG_BY_IMAGE[`/${code}.svg`];

  return (
    <section
      aria-labelledby="error-state-title"
      data-error-code={code}
      className="min-h-dvh w-full flex flex-col items-center justify-center bg-[var(--color-bg)] px-4 py-12 text-center transition-colors duration-200"
    >
      <div className="w-full max-w-[480px] mx-auto mb-6 [&_svg]:w-full [&_svg]:h-auto [&_svg]:block">
        {inlineSvg ? (
          <div dangerouslySetInnerHTML={{ __html: inlineSvg }} />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={normalizedImage}
            alt={title}
            className="w-full max-w-[480px] h-auto block mx-auto"
          />
        )}
      </div>

      <span className="inline-flex items-center px-3 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[length:var(--font-field-label)] font-medium tracking-wide text-[var(--color-text-secondary)] mb-3">
        {label}
      </span>

      <h1
        id="error-state-title"
        className="text-[length:var(--font-h1)] font-bold leading-tight tracking-tight text-[var(--color-title)] mb-3 font-[family-name:var(--font-poppins)]"
      >
        {title}
      </h1>

      <p className="text-[length:var(--font-body)] leading-relaxed text-[var(--color-text)] max-w-[46ch] mx-auto">
        {message}
      </p>

      {hint && (
        <p className="text-[length:var(--font-message)] leading-relaxed text-[var(--color-text-secondary)] max-w-[46ch] mx-auto mt-2.5">
          {hint}
        </p>
      )}

      {actionLabel && actionHref && (
        <div className="mt-6">
          <Link href={actionHref} className="btn-primary rounded-full">
            {actionLabel}
          </Link>
        </div>
      )}
    </section>
  );
}
