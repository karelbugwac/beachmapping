'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Check,
  AlertCircle,
} from 'lucide-react';
import { ScrollReveal } from '@/components/ui/scroll-reveal';
import {
  filterFullNameInput,
  FULL_NAME_MESSAGES,
  validateFullName,
} from '@/lib/validation/fullName';

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [sending, setSending] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
  });

  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    message?: string;
  }>({});
  const [nameInputError, setNameInputError] = useState<string | null>(null);

  // Auto-dismiss floating error message after 5 seconds
  useEffect(() => {
    if (errorMessage) {
      const timer = setTimeout(() => {
        setErrorMessage('');
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [errorMessage]);

  const validate = () => {
    const errors: { name?: string; email?: string; message?: string } = {};

    const nameValidation = validateFullName(formData.name);
    if (!nameValidation.ok || nameInputError) {
      errors.name = nameInputError || nameValidation.error || FULL_NAME_MESSAGES.required;
    }

    if (!formData.email.trim()) {
      errors.email = 'Please enter your email address.';
    } else if (!formData.email.includes('@') || !formData.email.includes('.')) {
      errors.email = "Please enter a valid email address with an '@' and domain.";
    }

    if (!formData.message.trim()) {
      errors.message = 'Please provide details for your message.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    if (!validate()) {
      setErrorMessage('Please fill out the necessary fields before submitting.');
      return;
    }

    const nameValidation = validateFullName(formData.name);
    setErrorMessage('');
    setSending(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, name: nameValidation.value }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const error =
          result &&
          typeof result === 'object' &&
          'error' in result &&
          typeof result.error === 'string'
            ? result.error
            : 'Could not send your message right now. Please try again later.';
        throw new Error(error);
      }

      setSubmitted(true);
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Could not send your message right now. Please try again later.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200">
      
      {/* Floating Error Alert */}
      {errorMessage && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center justify-center gap-2 px-6 py-3 bg-rose-700 text-white rounded-full shadow-xl max-w-[90vw] pointer-events-none">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span className="text-[length:var(--font-feedback)] font-semibold text-center">
            {errorMessage}
          </span>
        </div>
      )}

      {/* Page Header */}
      <div className="max-w-4xl mx-auto px-7 sm:px-8 lg:px-8 pt-10 sm:pt-16 pb-8 text-center space-y-2">
        <ScrollReveal direction="up" duration={650}>
          <h1 className="ui-section-title">
            Contact &amp; Support
          </h1>
          <p className="ui-body text-[var(--color-text-secondary)] max-w-xl mx-auto mt-2 text-justify">
            Have questions, suggestions, or need to report inaccurate beach info? Reach out below, or browse our{' '}
            <Link
              href="/faq"
              className="font-semibold text-[var(--color-title)] no-underline hover:underline active:underline transition-all cursor-pointer"
            >
              Frequently Asked Questions (FAQs)
            </Link>
            .
          </p>
        </ScrollReveal>
      </div>

      {/* Form Layout */}
      <div className="max-w-xl mx-auto px-7 sm:px-8 lg:px-8 pb-20">

        {submitted ? (
          <div className="py-16 sm:py-24 text-center space-y-5 max-w-md mx-auto">
            <div className="w-16 h-16 rounded-full border-2 border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] flex items-center justify-center mx-auto shadow-xs">
              <Check className="w-8 h-8 stroke-[2.5]" />
            </div>
            <div className="space-y-2">
              <h2 className="ui-section-title">
                Message Sent Successfully
              </h2>
              <p className="ui-card-body text-[var(--color-text-secondary)]">
                Thank you for reaching out! Our team will review your message and reply to your email within 1 to 2 business days.
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setFormData({
                    name: '',
                    email: '',
                    subject: '',
                    message: '',
                  });
                  setFieldErrors({});
                }}
                className="btn-primary rounded-full !px-8"
              >
                Send Another Message
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-6 sm:space-y-7 pt-2">
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-6">
              
              {/* Full Legal Name */}
              <div className="space-y-1.5">
                <label htmlFor="contact-full-name" className="ui-label block">
                  Full Legal Name <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <input
                  id="contact-full-name"
                  type="text"
                  maxLength={80}
                  autoComplete="name"
                  inputMode="text"
                  value={formData.name}
                  onChange={(e) => {
                    const rawValue = e.target.value;
                    const validation = validateFullName(rawValue);
                    setFormData({ ...formData, name: filterFullNameInput(rawValue) });
                    setNameInputError(validation.error);
                    setFieldErrors({ ...fieldErrors, name: validation.error || undefined });
                  }}
                  onBlur={() => {
                    const validation = validateFullName(formData.name);
                    if (!nameInputError) {
                      setNameInputError(validation.error);
                      setFieldErrors((current) => ({ ...current, name: validation.error || undefined }));
                    }
                    if (validation.ok && !nameInputError) {
                      setFormData((current) => ({ ...current, name: validation.value }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'contact-full-name-error' : undefined}
                  className={`ui-field rounded-full !px-5 ${
                    fieldErrors.name ? '!border-rose-600' : ''
                  }`}
                  placeholder="Anna B. Juan"
                />
                {fieldErrors.name && (
                  <p id="contact-full-name-error" role="alert" className="ui-error text-rose-700 dark:text-rose-400 pl-4 flex items-center gap-1">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {fieldErrors.name}
                  </p>
                )}
              </div>

              {/* Email Address */}
              <div className="space-y-1.5">
                <label htmlFor="contact-email" className="ui-label block">
                  Email Address <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <input
                  id="contact-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => {
                    setFormData({ ...formData, email: e.target.value });
                    if (fieldErrors.email) setFieldErrors({ ...fieldErrors, email: undefined });
                  }}
                  className={`ui-field rounded-full !px-5 ${
                    fieldErrors.email ? '!border-rose-600' : ''
                  }`}
                  placeholder="owner@resort.com"
                />
                {fieldErrors.email && (
                  <p className="ui-error text-rose-700 dark:text-rose-400 pl-4">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

            </div>

            {/* Subject Line */}
            <div className="space-y-1.5">
              <label htmlFor="contact-subject" className="ui-label block">
                Subject Line
              </label>
              <input
                id="contact-subject"
                type="text"
                value={formData.subject}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                className="ui-field rounded-full !px-5"
                placeholder="Brief summary of your question or report"
              />
            </div>

            {/* Message Details */}
            <div className="space-y-1.5">
              <label htmlFor="contact-message" className="ui-label block">
                Message Details <span className="text-rose-600 dark:text-rose-400">*</span>
              </label>
              <textarea
                id="contact-message"
                rows={5}
                value={formData.message}
                onChange={(e) => {
                  setFormData({ ...formData, message: e.target.value });
                  if (fieldErrors.message) setFieldErrors({ ...fieldErrors, message: undefined });
                }}
                className={`ui-field rounded-2xl !px-5 !py-3.5 ${
                  fieldErrors.message ? '!border-rose-600' : ''
                }`}
                placeholder="Please describe your message, question, or specific beach feedback in detail..."
              />
              {fieldErrors.message && (
                <p className="ui-error text-rose-700 dark:text-rose-400 pl-4">
                  {fieldErrors.message}
                </p>
              )}
            </div>

            {/* Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={sending || !validateFullName(formData.name).ok || Boolean(nameInputError)}
                className="btn-primary w-full rounded-full"
              >
                {sending ? 'Sending...' : 'Send Message'}
              </button>
            </div>

          </form>
        )}

      </div>
    </div>
  );
}