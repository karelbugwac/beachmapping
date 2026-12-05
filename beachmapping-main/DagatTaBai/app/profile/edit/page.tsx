'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, Save, Loader2, User, Mail } from 'lucide-react';
import { showToast } from '@/components/ui/feedback-toasts';
import {
  filterFullNameInput,
  FULL_NAME_MESSAGES,
  validateFullName,
} from '@/lib/validation/fullName';

export default function EditProfilePage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [nameInputError, setNameInputError] = useState<string | null>(null);
  const nameValidation = validateFullName(name);
  const nameError = nameInputError || nameValidation.error;
  const nameValid = nameValidation.ok && !nameInputError;

  useEffect(() => {
    fetch('/api/auth/session', { cache: 'no-store' })
      .then((response) => response.json())
      .then((data) => {
        if (!data.user) throw new Error('Please sign in to edit your profile.');
        setName(data.user.fullname || '');
        setEmail(data.user.email || '');
      })
      .catch((error: unknown) => showToast(error instanceof Error ? error.message : 'Could not load your profile.', 'error'))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const submittedName = validateFullName(name);
    if (!nameInputError) setNameInputError(submittedName.error);
    if (!submittedName.ok || nameInputError) {
      showToast(nameInputError || submittedName.error || FULL_NAME_MESSAGES.required, 'error');
      return;
    }
    setSaving(true);
    try {
      const response = await fetch('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullname: submittedName.value }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error || `Could not save your profile (HTTP ${response.status}).`);
      }
      if (!data?.user?.fullname) throw new Error('The server did not confirm the profile update.');
      window.dispatchEvent(
        new CustomEvent('dtb_user_updated', {
          detail: { fullname: data.user.fullname },
        })
      );
      showToast('Profile updated successfully.');
    } catch (error: unknown) {
      showToast(error instanceof Error ? error.message : 'Failed to save profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="py-8 px-4 sm:px-6 lg:px-8 max-w-2xl mx-auto space-y-6">
      <Link
        href="/profile"
        className="inline-flex min-h-11 items-center gap-1.5 text-[length:var(--font-btn)] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-title)] transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Profile</span>
      </Link>

      <div className="ui-card sm:p-8 space-y-6">
        <h1 className="text-[length:var(--font-h2)] font-semibold text-[var(--color-title)] border-b border-[var(--color-border)] pb-3">
          Edit Profile Information
        </h1>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="profile-edit-full-name" className="ui-label">Display Name</label>
            <div className="relative">
              <User className="w-4 h-4 text-[var(--color-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="profile-edit-full-name"
                type="text"
                required
                maxLength={80}
                autoComplete="name"
                inputMode="text"
                disabled={loading || saving}
                value={name}
                onChange={(e) => {
                  const rawValue = e.target.value;
                  const validation = validateFullName(rawValue);
                  setName(filterFullNameInput(rawValue));
                  setNameInputError(validation.error);
                }}
                onBlur={() => {
                  const validation = validateFullName(name);
                  if (!nameInputError) setNameInputError(validation.error);
                  if (validation.ok && !nameInputError) setName(validation.value);
                }}
                aria-invalid={Boolean(nameError)}
                aria-describedby={nameError ? 'profile-edit-name-error' : undefined}
                className={`ui-field !pl-10 ${
                  nameError ? '!border-[var(--color-danger)]' : ''
                }`}
              />
            </div>
            {nameError && (
              <p
                id="profile-edit-name-error"
                role="alert"
                className="mt-1 flex items-center gap-1 ui-feedback-error"
              >
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {nameError}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="ui-label">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--color-text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                readOnly
                value={email}
                className="ui-field !pl-10 opacity-75 cursor-not-allowed"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading || saving || !nameValid}
              className="btn-primary gap-1.5"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Saving...' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
