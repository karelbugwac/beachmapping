'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ShieldCheck, CheckCircle2, ArrowLeft, Send } from 'lucide-react';
import { filterFullNameInput, validateFullName } from '@/lib/validation/fullName';

export default function DataSubjectRequestPage() {
  const [submitted, setSubmitted] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [nameInputError, setNameInputError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    requestType: 'access',
    details: '',
    agreeConsent: false,
  });
  const nameValidation = validateFullName(formData.fullName);
  const nameError = nameTouched ? (nameInputError || nameValidation.error) : null;
  const nameValid = nameValidation.ok && !nameInputError;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setNameTouched(true);
    if (!nameValidation.ok || nameInputError || !formData.agreeConsent) {
      if (!nameInputError) setNameInputError(nameValidation.error);
      return;
    }
    setFormData((current) => ({ ...current, fullName: nameValidation.value }));
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <div className="mx-auto max-w-2xl space-y-6 px-7 py-12 sm:px-8 lg:px-8">
        <Link
          href="/privacy"
          className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--font-button)] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Privacy Policy</span>
        </Link>

        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] text-[length:var(--font-label)] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>NPC Compliance Channel</span>
          </div>
          <h1 className="ui-section-title pt-1">Data Subject Request Form</h1>
          <p className="ui-card-body text-[var(--color-text-secondary)]">
            Exercise your statutory rights under the Philippine Data Privacy Act of 2012 (RA 10173).
          </p>
        </div>

        <div className="ui-card p-6 sm:p-8">
          {submitted ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <h2 className="ui-card-title">Request Form Received</h2>
              <p className="ui-card-body text-[var(--color-text-secondary)] max-w-md mx-auto">
                Your request for <span className="font-semibold capitalize text-[var(--color-title)]">{formData.requestType}</span> has been logged. A compliance officer will contact you at <strong className="text-[var(--color-title)]">{formData.email}</strong> within 15 working days as prescribed by the NPC guidelines.
              </p>
              <div className="pt-2">
                <Link
                  href="/"
                  className="btn-primary rounded-full"
                >
                  Return to Homepage
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="data-request-full-name" className="ui-label block mb-1.5">
                  Full Name <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <input
                  id="data-request-full-name"
                  type="text"
                  required
                  maxLength={80}
                  autoComplete="name"
                  inputMode="text"
                  value={formData.fullName}
                  onChange={(e) => {
                    const rawValue = e.target.value;
                    const validation = validateFullName(rawValue);
                    setNameTouched(true);
                    setFormData({ ...formData, fullName: filterFullNameInput(rawValue) });
                    setNameInputError(validation.error);
                  }}
                  onBlur={() => {
                    setNameTouched(true);
                    const validation = validateFullName(formData.fullName);
                    if (!nameInputError) setNameInputError(validation.error);
                    if (validation.ok && !nameInputError) {
                      setFormData((current) => ({ ...current, fullName: validation.value }));
                    }
                  }}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? 'data-request-full-name-error' : undefined}
                  placeholder="Juan Dela Cruz"
                  className={`ui-field ${
                    nameError ? '!border-rose-600' : ''
                  }`}
                />
                {nameError && (
                  <p
                    id="data-request-full-name-error"
                    role="alert"
                    className="mt-1 flex items-center gap-1 ui-error text-rose-700 dark:text-rose-400"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {nameError}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="data-request-email" className="ui-label block mb-1.5">
                  Email Address Associated with Account <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <input
                  id="data-request-email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="juan@example.com"
                  className="ui-field"
                />
              </div>

              <div>
                <label htmlFor="data-request-type" className="ui-label block mb-1.5">
                  Request Type <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <select
                  id="data-request-type"
                  value={formData.requestType}
                  onChange={(e) => setFormData({ ...formData, requestType: e.target.value })}
                  className="ui-field"
                >
                  <option value="access">Access Personal Data (Data Export)</option>
                  <option value="correction">Correction / Rectification of Information</option>
                  <option value="erasure">Erasure / Deletion of Account &amp; Data</option>
                  <option value="objection">Objection to Processing</option>
                  <option value="other">Other Inquiry / Clarification</option>
                </select>
              </div>

              <div>
                <label htmlFor="data-request-details" className="ui-label block mb-1.5">
                  Detailed Description of Request <span className="text-rose-600 dark:text-rose-400">*</span>
                </label>
                <textarea
                  id="data-request-details"
                  required
                  rows={4}
                  value={formData.details}
                  onChange={(e) => setFormData({ ...formData, details: e.target.value })}
                  placeholder="Please describe the specific records or profile actions you are requesting..."
                  className="ui-field"
                />
              </div>

              <div className="p-3.5 bg-[var(--color-bg)] rounded-xl border border-[var(--color-border)]">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={formData.agreeConsent}
                    onChange={(e) => setFormData({ ...formData, agreeConsent: e.target.checked })}
                    className="mt-0.5 w-4 h-4 accent-[var(--field-focus)] border-[var(--field-border)] rounded cursor-pointer"
                  />
                  <span className="ui-card-body text-[var(--color-text-secondary)]">
                    I certify that I am the authorized data subject making this request. I consent to the verification of my identity solely for processing this statutory request.
                  </span>
                </label>
              </div>

              <button
                type="submit"
                disabled={!formData.agreeConsent || !nameValid}
                className="btn-primary w-full rounded-full gap-2"
              >
                <Send className="w-4 h-4" />
                <span>Submit Data Subject Request</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
