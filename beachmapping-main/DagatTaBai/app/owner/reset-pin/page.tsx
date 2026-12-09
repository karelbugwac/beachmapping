'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { isPublicPortalDeployment } from '@/lib/security/portal-mode';
import { Loader2 } from 'lucide-react';
import {
  PIN_CONTROL_RADIUS,
  PinInput,
  PinVisibilityToggle,
} from '@/components/auth/pin-input';

const EMPTY_PIN_DIGITS = ['', '', '', '', '', ''];

export default function OwnerResetPinPage() {
  const router = useRouter();
  const [pinDigits, setPinDigits] = useState<string[]>([...EMPTY_PIN_DIGITS]);
  const [confirmPinDigits, setConfirmPinDigits] = useState<string[]>([...EMPTY_PIN_DIGITS]);
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [saving, setSaving] = useState(false);

  const pin = pinDigits.join('');
  const confirmPin = confirmPinDigits.join('');

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(pin)) {
      setError('Please enter a new 6-digit numeric PIN.');
      setErrorShakeKey((prev) => prev + 1);
      return;
    }
    if (pin !== confirmPin) {
      setError('The PINs do not match.');
      setErrorShakeKey((prev) => prev + 1);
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
      router.replace(isPublicPortalDeployment() ? '/login' : '/owner/login');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Something went wrong. Please try again.');
      setErrorShakeKey((prev) => prev + 1);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] px-3 py-12 dark:bg-neutral-950 sm:px-4">
      <form
        onSubmit={submit}
        className={`ui-card w-full max-w-md ${PIN_CONTROL_RADIUS} p-4 shadow-sm sm:p-8`}
      >
        <h1>Create a new PIN</h1>
        <p className="mt-2">
          Your administrator reset your owner PIN. Choose a new 6-digit PIN to continue.
        </p>
        <fieldset className="mt-6 space-y-2 border-0 p-0">
          <legend className="block text-[length:var(--font-body)] font-medium text-slate-700 dark:text-neutral-200">
            New PIN
          </legend>
          <PinInput
            digits={pinDigits}
            onDigitsChange={setPinDigits}
            showPin={showPin}
            autoFocus
            autoComplete="new-password"
            error={Boolean(error)}
            errorShakeKey={errorShakeKey}
            labelPrefix="New PIN digit"
            idPrefix="new-pin"
            ariaDescribedBy={error ? 'reset-pin-error' : undefined}
            className="gap-1.5 sm:gap-2.5"
          />
        </fieldset>

        <fieldset className="mt-4 space-y-2 border-0 p-0">
          <legend className="block text-[length:var(--font-body)] font-medium text-slate-700 dark:text-neutral-200">
            Confirm new PIN
          </legend>
          <PinInput
            digits={confirmPinDigits}
            onDigitsChange={setConfirmPinDigits}
            showPin={showPin}
            autoComplete="new-password"
            error={Boolean(error)}
            errorShakeKey={errorShakeKey}
            labelPrefix="Confirm new PIN digit"
            idPrefix="confirm-pin"
            ariaDescribedBy={error ? 'reset-pin-error' : undefined}
            className="gap-1.5 sm:gap-2.5"
          />
        </fieldset>

        <div className="mt-2 flex justify-center">
          <PinVisibilityToggle
            showPin={showPin}
            onToggle={() => setShowPin((prev) => !prev)}
          />
        </div>

        {error && (
          <p id="reset-pin-error" role="alert" className="mt-3 text-center text-[length:var(--font-body)] text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving || pin.length !== 6 || confirmPin.length !== 6}
          className={`btn-primary mt-6 flex min-h-[48px] w-full items-center justify-center gap-2 ${PIN_CONTROL_RADIUS} px-5 py-3 focus-visible:!outline-none focus-visible:ring-2 focus-visible:ring-brand-teal-400 focus-visible:ring-offset-2`}
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Saving...</span>
            </>
          ) : (
            <span>Save new PIN</span>
          )}
        </button>
      </form>
    </main>
  );
}
