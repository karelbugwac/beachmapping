'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function OwnerResetPinPage() {
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(pin)) {
      setError('Please enter a new 6-digit numeric PIN.');
      return;
    }
    if (pin !== confirmPin) {
      setError('The PINs do not match.');
      return;
    }

    setSaving(true);
    try {
      const response = await fetch('/api/owner/reset-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
      router.replace('/owner/login');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Something went wrong. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] px-4 py-12">
      <form
        onSubmit={submit}
        className="ui-card w-full max-w-md p-8 shadow-sm"
      >
        <h1>Create a new PIN</h1>
        <p className="mt-2">
          Your administrator reset your owner PIN. Choose a new 6-digit PIN to continue.
        </p>
        <label className="ui-label mt-6">
          New PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            pattern="[0-9]{6}"
            maxLength={6}
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
            className="ui-field mt-2 text-center tracking-[0.5em]"
            required
          />
        </label>
        <label className="ui-label mt-4">
          Confirm new PIN
          <input
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            pattern="[0-9]{6}"
            maxLength={6}
            value={confirmPin}
            onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
            className="ui-field mt-2 text-center tracking-[0.5em]"
            required
          />
        </label>
        {error && <p role="alert" className="ui-feedback-error mt-4 rounded-lg px-3 py-2">{error}</p>}
        <button
          type="submit"
          disabled={saving || pin.length !== 6 || confirmPin.length !== 6}
          className="btn-primary mt-6 w-full"
        >
          {saving ? 'Saving...' : 'Save new PIN'}
        </button>
      </form>
    </main>
  );
}
