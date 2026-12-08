
'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Upload,
  CheckCircle2,
  X,
  ChevronRight,
  ChevronLeft,
  Check,
  AlertCircle,
} from 'lucide-react';
import LiveVerification from '@/components/applications/verification';
import IdCapture, { type IdCaptureHandle } from '@/components/applications/idcapture';
import { prepareImageForUpload } from '@/lib/utils/image-compression';
import { formatImageSize } from '@/lib/utils/image-upload-config';
import { detectImageMime, validateImageFile } from '@/lib/utils/image-validation';
import { BEACH_ADDRESS_MESSAGES, DEFAULT_BEACH_ADDRESS } from '@/lib/constants/location';
import { validateBeachAddress } from '@/lib/validation/beachAddress';
import {
  FULL_NAME_MESSAGES,
  validateFullName,
} from '@/lib/validation/fullName';
import { useAuthSession } from '@/lib/client/session';
import {
  getAccountApplicationName,
  getApplicationNamePrefill,
} from '@/lib/utils/application-name-prefill';
import { PENDING_APPLICATION_MESSAGE } from '@/lib/validation/application-submission';
import { notifyRealtimeSync } from '@/lib/realtime-sync';

interface FilePreviewState {
  file: File;
  url: string;
  isImage: boolean;
  name: string;
  size: string;
  compressionSummary?: string;
}

export default function BeachOwnerApplicationPage() {
  const router = useRouter();
  const authSession = useAuthSession();

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pendingApplication, setPendingApplication] = useState(false);
  const [pendingApplicationCheck, setPendingApplicationCheck] = useState<'checking' | 'done' | 'error'>('checking');
  const [pendingEmailError, setPendingEmailError] = useState<string | null>(null);

  // Floating 5-Second Red Error State
  const [floatingError, setFloatingError] = useState<string | null>(null);
  const errorTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const triggerError = (
    msg: string = 'Please fill out the necessary fields before proceeding.'
  ) => {
    if (errorTimeoutRef.current) {
      clearTimeout(errorTimeoutRef.current);
    }

    setFloatingError(msg);

    errorTimeoutRef.current = setTimeout(() => {
      setFloatingError(null);
    }, 5000);
  };

  // Form State
  const [formData, setFormData] = useState({
    applicantfullname: '',
    applicantemail: '',
    businessname: '',
    beachname: '',
    beachlocation: DEFAULT_BEACH_ADDRESS,
    contact_info: '',
    agreeToTerms: false,
  });

  const hasSavedDraft = Boolean(
    formData.applicantfullname ||
    formData.applicantemail ||
    formData.businessname ||
    formData.beachname ||
    formData.contact_info
  );

  // Track if user attempted to proceed
  const [attemptedStep2, setAttemptedStep2] = useState(false);
  const [attemptedStep3, setAttemptedStep3] = useState(false);
  const [attemptedStep4, setAttemptedStep4] = useState(false);
  const [fullNameTouched, setFullNameTouched] = useState(false);
  const [fullNameInputError, setFullNameInputError] = useState<string | null>(null);
  const [addressTouched, setAddressTouched] = useState(false);

  const nameWasEditedRef = useRef(false);
  const formWasEditedRef = useRef(false);

  const [draftReadyFor, setDraftReadyFor] = useState('');
  const [revisionId, setRevisionId] = useState<string | null>(null);
  const [revisionVersion, setRevisionVersion] = useState<string | null>(null);
  const [applicationLoadError, setApplicationLoadError] = useState('');

  const draftKey = authSession.loaded
    ? `owner-application-draft:${authSession.user?.id || 'anonymous'}`
    : '';

  const accountName = getAccountApplicationName({
    profileName: authSession.user?.account_full_name,
  });

  // Files and Live Previews
  const [permitPreview, setPermitPreview] = useState<FilePreviewState | null>(null);
  const [ownershipPreview, setOwnershipPreview] = useState<FilePreviewState | null>(null);
  const [idPreview, setIdPreview] = useState<FilePreviewState | null>(null);

  const [livenessNonce, setLivenessNonce] = useState<string | null>(null);

  // Input refs for file replacement
  const permitInputRef = useRef<HTMLInputElement>(null);
  const ownershipInputRef = useRef<HTMLInputElement>(null);
  const idCaptureRef = useRef<IdCaptureHandle>(null);
  const addressInputRef = useRef<HTMLInputElement>(null);
  const addressDefaultFocusHandledRef = useRef(false);

  // Load existing application or restore saved draft
  useEffect(() => {
    if (!authSession.loaded) return;

    const currentDraftKey = `owner-application-draft:${authSession.user?.id || 'anonymous'}`;
    let active = true;

    const applicationId = new URLSearchParams(window.location.search).get('applicationId');

    if (applicationId) {
      if (!authSession.user?.id) {
        void Promise.resolve().then(() => {
          if (active) {
            setApplicationLoadError('Sign in to continue your application.');
          }
        });

        return () => {
          active = false;
        };
      }

      fetch(
        `/api/applications/status?edit=true&applicationId=${encodeURIComponent(applicationId)}`,
        { cache: 'no-store' }
      )
        .then(async (response) => {
          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.error || 'Could not load your application.');
          }

          if (!active || !data.application) return;

          const application = data.application;

          setFormData((current) => ({
            ...current,
            applicantfullname: application.applicantfullname || '',
            applicantemail: application.applicantemail || '',
            businessname: application.businessname || '',
            beachname: application.beachname || '',
            beachlocation: application.beachlocation || DEFAULT_BEACH_ADDRESS,
            contact_info: String(application.contactphone || '')
              .replace(/^\+?63\s*/, '')
              .replace(/\D/g, '')
              .slice(-10),
            agreeToTerms: false,
          }));

          setRevisionId(application.id);
          setRevisionVersion(application.statusupdatedat);
          setCurrentStep(2);

          nameWasEditedRef.current = true;
          setDraftReadyFor(currentDraftKey);
        })
        .catch((error: unknown) => {
          if (active) {
            setApplicationLoadError(
              error instanceof Error
                ? error.message
                : 'Could not load your application.'
            );
          }
        });

      return () => {
        active = false;
      };
    }

    let restoredDraft = false;

    try {
      const saved = window.localStorage.getItem(currentDraftKey);

      if (saved && !formWasEditedRef.current) {
        const draft = JSON.parse(saved) as {
          formData?: Partial<typeof formData>;
          currentStep?: number;
        };

        if (draft.formData) {
          restoredDraft = true;

          void Promise.resolve().then(() => {
            if (!active) return;

            setFormData((current) => ({
              ...current,
              ...draft.formData,
            }));

            if (
              typeof draft.currentStep === 'number' &&
              draft.currentStep >= 1 &&
              draft.currentStep <= 4
            ) {
              setCurrentStep(draft.currentStep);
            }

            setDraftReadyFor(currentDraftKey);
          });
        }
      }
    } catch (error) {
      console.error('Could not restore the owner application draft:', error);
    }

    if (restoredDraft) {
      return () => {
        active = false;
      };
    }

    if (!nameWasEditedRef.current) {
      const prefilledName = getApplicationNamePrefill({
        profileName: authSession.user?.account_full_name,
        currentValue: '',
        dirty: nameWasEditedRef.current,
        hasSavedDraft: false,
      });

      if (prefilledName) {
        void Promise.resolve().then(() => {
          if (!active) return;

          setFormData((current) => ({
            ...current,
            applicantfullname: prefilledName,
          }));

          setDraftReadyFor(currentDraftKey);
        });

        return () => {
          active = false;
        };
      }
    }

    void Promise.resolve().then(() => {
      if (active) {
        setDraftReadyFor(currentDraftKey);
      }
    });

    return () => {
      active = false;
    };
  }, [
    authSession.loaded,
    authSession.user?.id,
    authSession.user?.account_full_name,
  ]);

  // Check for an existing pending application
  useEffect(() => {
    if (!authSession.loaded) return;

    let active = true;

    const applicationId = new URLSearchParams(window.location.search).get('applicationId');

    if (!authSession.user?.id || applicationId) {
      void Promise.resolve().then(() => {
        if (active) {
          setPendingApplicationCheck('done');
        }
      });

      return () => {
        active = false;
      };
    }

    void Promise.resolve().then(async () => {
      if (!active) return;

      setPendingApplication(false);
      setPendingApplicationCheck('checking');

      try {
        const response = await fetch('/api/applications/status?pending=true', {
          cache: 'no-store',
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Could not check your application status.');
        }

        if (active) {
          setPendingApplication(Boolean(data.application));
        }
      } catch (error: unknown) {
        console.error('Could not check for a pending owner application:', error);

        if (active) {
          setPendingApplicationCheck('error');
        }
      } finally {
        if (active) {
          setPendingApplicationCheck((current) =>
            current === 'checking' ? 'done' : current
          );
        }
      }
    });

    return () => {
      active = false;
    };
  }, [authSession.loaded, authSession.user?.id]);

  // Save application draft
  useEffect(() => {
    if (
      !authSession.loaded ||
      !draftKey ||
      draftReadyFor !== draftKey
    ) {
      return;
    }

    try {
      window.localStorage.setItem(
        draftKey,
        JSON.stringify({ formData, currentStep })
      );
    } catch (error) {
      console.error('Could not save the owner application draft:', error);
    }
  }, [
    authSession.loaded,
    draftKey,
    draftReadyFor,
    formData,
    currentStep,
  ]);

  // STEP VALIDATION HELPERS
  const isStep2Valid = () => {
    const nameValid =
      validateFullName(formData.applicantfullname).ok &&
      !fullNameInputError;

    const emailVal = formData.applicantemail.trim();
    const mobileVal = formData.contact_info.trim();
    const addressValid = validateBeachAddress(formData.beachlocation).ok;

    if (!nameValid) return false;
    if (!emailVal || !emailVal.includes('@')) return false;

    const emailParts = emailVal.split('@');

    if (!emailParts[1] || !emailParts[1].includes('.')) return false;
    if (!mobileVal || mobileVal.length !== 10) return false;
    if (!addressValid) return false;

    return true;
  };

  const isStep3Valid = () => {
    const businessVal = formData.businessname.trim();
    const beachVal = formData.beachname.trim();

    return Boolean(businessVal && beachVal);
  };

  // INLINE VALIDATION ERROR CHECKERS
  const getFullNameError = () => {
    return (
      fullNameInputError ||
      (
        attemptedStep2 || fullNameTouched
          ? validateFullName(formData.applicantfullname).error
          : null
      )
    );
  };

  const getEmailError = () => {
    if (pendingEmailError) return pendingEmailError;

    const val = formData.applicantemail.trim();

    if (attemptedStep2 && !val) {
      return 'Please enter your email address.';
    }

    if (val.length > 0) {
      if (!val.includes('@')) {
        return "Email address is lacking an '@' symbol (e.g. name@example.com).";
      }

      const parts = val.split('@');

      if (!parts[1] || !parts[1].includes('.')) {
        return "Please enter a complete domain after '@' (e.g. example.com).";
      }
    }

    return null;
  };

  const getMobileError = () => {
    const val = formData.contact_info.trim();

    if (attemptedStep2 && !val) {
      return 'Please enter your 10-digit mobile number.';
    }

    if (val.length > 0 && val.length < 10) {
      return `Mobile number must be exactly 10 digits (${val.length}/10 entered). Numbers only.`;
    }

    return null;
  };

  const getAddressError = () => {
    if (!attemptedStep2 && !addressTouched) return null;

    return validateBeachAddress(formData.beachlocation).error;
  };

  const addressValidation = validateBeachAddress(formData.beachlocation);
  const addressWarning = addressValidation.ok ? addressValidation.warning : null;

  const getBusinessNameError = () => {
    if (attemptedStep3 && !formData.businessname.trim()) {
      return 'Please enter your registered business name.';
    }

    return null;
  };

  const getBeachNameError = () => {
    if (attemptedStep3 && !formData.beachname.trim()) {
      return 'Please enter your beach / resort name.';
    }

    return null;
  };

  // Cleanup object URLs and error timer on unmount
  useEffect(() => {
    return () => {
      if (permitPreview?.url) URL.revokeObjectURL(permitPreview.url);
      if (ownershipPreview?.url) URL.revokeObjectURL(ownershipPreview.url);
      if (idPreview?.url) URL.revokeObjectURL(idPreview.url);

      if (errorTimeoutRef.current) {
        clearTimeout(errorTimeoutRef.current);
      }
    };
  }, [permitPreview, ownershipPreview, idPreview]);

  // Handle file uploads with live preview
  const handleFileSelection = async (
    file: File | null,
    type: 'permit' | 'ownership' | 'id'
  ) => {
    if (!file) return;

    if (file.size < 1 || file.size > 10 * 1024 * 1024) {
      triggerError('Each document must be smaller than 10 MB.');
      return;
    }

    const header = new Uint8Array(
      await file.slice(0, 12).arrayBuffer()
    );

    const isPdf =
      file.type === 'application/pdf' &&
      new TextDecoder().decode(header.subarray(0, 5)) === '%PDF-';

    const imageMime = detectImageMime(header);

    const isImage =
      (imageMime === 'image/jpeg' || imageMime === 'image/webp') &&
      file.type === imageMime;

    if (!isPdf && !isImage) {
      triggerError('Documents must be PDF, JPG, or WebP files.');
      return;
    }

    if (isImage) {
      try {
        await validateImageFile(file, 'resort');
      } catch (error: unknown) {
        triggerError(
          error instanceof Error
            ? error.message
            : 'Only JPG or WebP files are allowed.'
        );
        return;
      }
    }

    const url = isImage ? URL.createObjectURL(file) : '';

    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);

    const sizeStr =
      file.size > 1024 * 1024
        ? `${sizeMb} MB`
        : `${Math.round(file.size / 1024)} KB`;

    const previewData: FilePreviewState = {
      file,
      url,
      isImage,
      name: file.name,
      size: sizeStr,
    };

    if (type === 'permit') {
      if (permitPreview?.url) {
        URL.revokeObjectURL(permitPreview.url);
      }

      setPermitPreview(previewData);
    } else if (type === 'ownership') {
      if (ownershipPreview?.url) {
        URL.revokeObjectURL(ownershipPreview.url);
      }

      setOwnershipPreview(previewData);
    } else {
      if (idPreview?.url) {
        URL.revokeObjectURL(idPreview.url);
      }

      setIdPreview(previewData);
    }
  };

  const removeFile = (type: 'permit' | 'ownership' | 'id') => {
    if (type === 'permit') {
      if (permitPreview?.url) {
        URL.revokeObjectURL(permitPreview.url);
      }

      setPermitPreview(null);

      if (permitInputRef.current) {
        permitInputRef.current.value = '';
      }
    } else if (type === 'ownership') {
      if (ownershipPreview?.url) {
        URL.revokeObjectURL(ownershipPreview.url);
      }

      setOwnershipPreview(null);

      if (ownershipInputRef.current) {
        ownershipInputRef.current.value = '';
      }
    } else {
      if (idPreview?.url) {
        URL.revokeObjectURL(idPreview.url);
      }

      setIdPreview(null);
    }
  };

  // Navigation handlers
  const handleNextStep = () => {
    if (currentStep === 1) {
      setCurrentStep(2);
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }

    if (currentStep === 2) {
      setAttemptedStep2(true);

      if (!isStep2Valid()) {
        triggerError('Please fill out the necessary fields before proceeding.');
        return;
      }

      setCurrentStep(3);
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }

    if (currentStep === 3) {
      setAttemptedStep3(true);

      if (!isStep3Valid()) {
        triggerError('Please fill out the necessary fields before proceeding.');
        return;
      }

      setCurrentStep(4);
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }
  };

  const handlePrevStep = () => {
    if (currentStep === 4) {
      setLivenessNonce(null);
    }

    setCurrentStep((prev) => Math.max(prev - 1, 1));

    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  // Submit application
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (pendingApplication) {
      triggerError(PENDING_APPLICATION_MESSAGE);
      return;
    }

    if (pendingApplicationCheck === 'checking') {
      triggerError('Please wait while we check your application status.');
      return;
    }

    setAttemptedStep4(true);
    setAttemptedStep2(true);

    const nameValidation = validateFullName(formData.applicantfullname);

    if (!fullNameInputError) {
      setFullNameInputError(nameValidation.error);
    }

    if (!nameValidation.ok || fullNameInputError) {
      triggerError(
        fullNameInputError ||
        nameValidation.error ||
        FULL_NAME_MESSAGES.required
      );
      return;
    }

    const addressValidation = validateBeachAddress(formData.beachlocation);

    if (!addressValidation.ok) {
      setAddressTouched(true);
      setCurrentStep(2);
      triggerError(addressValidation.error);
      return;
    }

    if (
      !permitPreview?.file ||
      !ownershipPreview?.file ||
      !idPreview?.file ||
      !livenessNonce ||
      !formData.agreeToTerms
    ) {
      triggerError('Please fill out the necessary fields before proceeding.');
      return;
    }

    setLoading(true);

    try {
      const applicationData = new FormData();

      applicationData.set('applicantfullname', nameValidation.value);
      applicationData.set(
        'applicantemail',
        formData.applicantemail.trim().toLowerCase()
      );
      applicationData.set('businessname', formData.businessname);
      applicationData.set('beachname', formData.beachname);
      applicationData.set('beachlocation', addressValidation.value);
      applicationData.set('contactphone', `+63 ${formData.contact_info}`);
      applicationData.set('agreeToTerms', String(formData.agreeToTerms));
      applicationData.set('liveness_nonce', livenessNonce);

      if (revisionId && revisionVersion) {
        applicationData.set('applicationid', revisionId);
        applicationData.set('expected_status_updated_at', revisionVersion);
      }

      const prepareDocument = async (
        preview: FilePreviewState,
        setPreview: React.Dispatch<
          React.SetStateAction<FilePreviewState | null>
        >
      ) => {
        if (!preview.isImage || preview.compressionSummary) {
          return preview.file;
        }

        const prepared = await prepareImageForUpload(
          preview.file,
          'resort'
        );

        setPreview((current) =>
          current
            ? {
                ...current,
                file: prepared.file,
                compressionSummary: `${formatImageSize(prepared.originalSize)} → ${formatImageSize(prepared.compressedSize)}`,
              }
            : null
        );

        return prepared.file;
      };

      const [permitFile, ownershipFile, idFile] = await Promise.all([
        prepareDocument(permitPreview, setPermitPreview),
        prepareDocument(ownershipPreview, setOwnershipPreview),
        prepareDocument(idPreview, setIdPreview),
      ]);

      applicationData.set('business_permit', permitFile);
      applicationData.set('proof_of_ownership', ownershipFile);
      applicationData.set('valid_id', idFile);

      const res = await fetch('/api/applications', {
        method: 'POST',
        body: applicationData,
      });

      const data = await res.json();

      if (!res.ok) {
        if (
          res.status === 409 &&
          data.error === PENDING_APPLICATION_MESSAGE
        ) {
          setPendingEmailError(PENDING_APPLICATION_MESSAGE);
          setCurrentStep(2);
          setAttemptedStep2(true);

          window.scrollTo({ top: 120, behavior: 'smooth' });
          return;
        }

        throw new Error(
          data.error || 'Failed to submit application. Please try again.'
        );
      }

      // Switch to confirmation view
      notifyRealtimeSync('applications');

      if (authSession.user) {
        const currentDraftKey = `owner-application-draft:${authSession.user.id}`;

        window.localStorage.removeItem(currentDraftKey);
        router.push('/apply/status');
        return;
      }

      setSubmitted(true);
      window.scrollTo({ top: 100, behavior: 'smooth' });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Network error during submission';

      triggerError(msg);
    } finally {
      setLoading(false);
    }
  };

  // Steps definition for progress stepper UI
  const steps = [
    { num: 1, label: 'Step 1' },
    { num: 2, label: 'Step 2' },
    { num: 3, label: 'Step 3' },
    { num: 4, label: 'Step 4' },
  ];

  return (
    <div
      className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)] transition-colors duration-200"
      onChangeCapture={() => {
        formWasEditedRef.current = true;
      }}
    >
      {/* FLOATING ERROR BANNER */}
      {floatingError && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center justify-center gap-2.5 px-6 py-3 bg-rose-700 text-white rounded-full shadow-xl max-w-[90vw] pointer-events-none">
          <AlertCircle className="w-4 h-4 text-white flex-shrink-0" />
          <span className="text-[length:var(--font-feedback)] font-medium text-center">
            {floatingError}
          </span>
        </div>
      )}

      {/* PAGE HEADER */}
      {!submitted && (
        <div className="max-w-4xl mx-auto px-7 sm:px-8 lg:px-8 pt-10 sm:pt-14 pb-8 sm:pb-12 text-center">
          <h1 className="ui-section-title">
            Apply as a Beach Owner
          </h1>
        </div>
      )}

      <div className="max-w-3xl mx-auto px-7 sm:px-8 lg:px-8 pb-16">
        {applicationLoadError && (
          <div
            className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-[length:var(--font-card-body)] text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
            role="alert"
          >
            {applicationLoadError}
          </div>
        )}

        {pendingApplication && (
          <div
            className="mb-6 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-4 text-[length:var(--font-card-body)] text-[var(--color-text)]"
            role="status"
          >
            <p>{PENDING_APPLICATION_MESSAGE}</p>

            <Link
              href="/apply/status"
              className="mt-2 inline-flex font-semibold text-[var(--color-title)] underline underline-offset-2"
            >
              View your application status
            </Link>
          </div>
        )}

        {submitted ? (
          /* POST-SUBMISSION CONFIRMATION SCREEN */
          <div className="py-16 sm:py-24 text-center space-y-6 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full border-2 border-[var(--field-focus)] bg-[var(--color-surface)] text-[var(--color-title)] flex items-center justify-center mx-auto shadow-xs">
              <Check className="w-8 h-8 stroke-[2.5]" />
            </div>

            <div className="space-y-3">
              <h2 className="ui-section-title">
                Application Submitted Successfully!
              </h2>

              <p className="ui-card-body text-[var(--color-text-secondary)] max-w-md mx-auto">
                Your beach owner application is successfully filed under the status{' '}
                <span className="px-2.5 py-0.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] text-[length:var(--font-label)] font-semibold uppercase tracking-wide">
                  Pending Review
                </span>
                . Please check your email within 1 to 3 business days for review updates.
              </p>
            </div>

            <div className="pt-3 flex justify-center">
              <Link
                href="/"
                className="btn-primary rounded-full !px-8"
              >
                Return to Homepage
              </Link>
            </div>
          </div>
        ) : (
          <div>
            {/* STEPPER PROGRESS BAR */}
            <div className="max-w-xl mx-auto px-7 mb-12 sm:mb-14">
              <div className="relative">
                <div className="absolute left-[12.5%] right-[12.5%] top-6 -translate-y-1/2 h-1.5 bg-[var(--color-border)] rounded-full z-0">
                  <div
                    className="h-full bg-[var(--field-focus)] rounded-full transition-all duration-300"
                    style={{
                      width: `${((currentStep - 1) / (steps.length - 1)) * 100}%`,
                    }}
                  />
                </div>

                <div className="grid grid-cols-4 relative z-10">
                  {steps.map((s) => {
                    const isCompleted = currentStep > s.num;
                    const isActive = currentStep === s.num;

                    return (
                      <div
                        key={s.num}
                        className="flex flex-col items-center cursor-pointer"
                        onClick={() => {
                          if (s.num > currentStep) {
                            if (currentStep === 2 && !isStep2Valid()) {
                              setAttemptedStep2(true);
                              triggerError('Please fill out the necessary fields before proceeding.');
                              return;
                            }

                            if (currentStep === 3 && !isStep3Valid()) {
                              setAttemptedStep3(true);
                              triggerError('Please fill out the necessary fields before proceeding.');
                              return;
                            }
                          }

                          if (isCompleted || s.num <= currentStep) {
                            setCurrentStep(s.num);
                            window.scrollTo({ top: 120, behavior: 'smooth' });
                          }
                        }}
                      >
                        <div className="h-12 flex items-center justify-center">
                          <div
                            className={`transition-all duration-300 flex items-center justify-center font-semibold text-[length:var(--font-label)] rounded-full ${
                              isActive
                                ? 'w-11 h-11 sm:w-12 sm:h-12 bg-[var(--field-focus)] text-white dark:text-[#1a1a1a] ring-4 ring-[var(--field-focus)]/25 shadow-md scale-105'
                                : isCompleted
                                  ? 'w-9 h-9 sm:w-10 sm:h-10 bg-[var(--field-focus)] text-white dark:text-[#1a1a1a] shadow-xs'
                                  : 'w-9 h-9 sm:w-10 sm:h-10 bg-[var(--color-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border)]'
                            }`}
                          >
                            {isCompleted ? (
                              <Check className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
                            ) : (
                              <span>{s.num}</span>
                            )}
                          </div>
                        </div>

                        <div className="text-center mt-2 w-full px-1">
                          <span
                            className={`block text-[length:var(--font-label)] font-semibold leading-tight ${
                              isActive || isCompleted
                                ? 'text-[var(--color-title)]'
                                : 'text-[var(--color-text-secondary)]'
                            }`}
                          >
                            {s.label}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* STEP CONTENT */}
            <div className="space-y-6 pt-2 sm:pt-4">
              {/* STEP 1: REQUIREMENTS */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="border-b border-[var(--color-border)] pb-3 mb-6 sm:mb-8">
                    <h2 className="ui-card-title">
                      Application Requirements
                    </h2>

                    <p className="ui-card-body text-[var(--color-text-secondary)] mt-1">
                      Please make sure you have the following information and documents ready:
                    </p>
                  </div>

                  <div className="space-y-3">
                    {[
                      {
                        num: '1',
                        title: 'Mayor’s / Business Permit',
                        desc: 'A valid business permit issued by LGU Catmon for Binongkalan, Catmon in PDF, JPG, or WebP format (up to 10MB).',
                      },
                      {
                        num: '2',
                        title: 'Proof of Ownership or Lease',
                        desc: 'Land Title, Deed of Sale, or notarized lease contract authorizing beach resort operations.',
                      },
                      {
                        num: '3',
                        title: 'Valid ID Verification',
                        desc: 'A government-issued ID (passport, driver’s license, UMID, or PhilSys) matching the applicant’s legal name to verify ownership.',
                      },
                      {
                        num: '4',
                        title: 'Contact Person Information',
                        desc: 'Full legal name, active mobile number, and email address for application status updates.',
                      },
                      {
                        num: '5',
                        title: 'Resort & Business Details',
                        desc: 'Registered business name and official resort name in Barangay Binongkalan.',
                      },
                    ].map((req, i) => (
                      <div
                        key={i}
                        className="ui-card flex items-start gap-3.5 p-4"
                      >
                        <span className="text-[length:var(--font-h3)] font-bold text-[var(--color-title)] leading-none pt-0.5 flex-shrink-0">
                          {req.num}
                        </span>

                        <div className="space-y-0.5 min-w-0">
                          <h3 className="text-[length:var(--font-h3)] font-semibold text-[var(--color-title)]">
                            {req.title}
                          </h3>

                          <p className="ui-card-body text-[var(--color-text-secondary)]">
                            {req.desc}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="btn-primary rounded-full !px-12"
                    >
                      Proceed
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: PERSONAL INFORMATION */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="border-b border-[var(--color-border)] pb-3 mb-6 sm:mb-8">
                    <h2 className="ui-card-title">
                      Personal Information
                    </h2>

                    <p className="ui-card-body text-[var(--color-text-secondary)] mt-1">
                      Fill in the required details to continue with your registration.
                    </p>
                  </div>

                  <div className="space-y-4 max-w-xl mx-auto">
                    {/* Full Name */}
                    <div>
                      <label
                        htmlFor="application-full-name"
                        className="ui-label block mb-1.5"
                      >
                        Full Legal Name <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      <input
                        id="application-full-name"
                        type="text"
                        required
                        maxLength={80}
                        autoComplete="name"
                        inputMode="text"
                        value={formData.applicantfullname}
                        onChange={(e) => {
                          const rawValue = e.target.value;

                          nameWasEditedRef.current = true;

                          const validation = validateFullName(rawValue);

                          setFormData({
                            ...formData,
                            applicantfullname: rawValue,
                          });

                          setFullNameInputError(validation.error);
                          setFullNameTouched(true);
                        }}
                        onBlur={() => {
                          setFullNameTouched(true);

                          const validation = validateFullName(formData.applicantfullname);

                          if (!fullNameInputError) {
                            setFullNameInputError(validation.error);
                          }

                          if (validation.ok && !fullNameInputError) {
                            setFormData((current) => ({
                              ...current,
                              applicantfullname: validation.value,
                            }));
                          }
                        }}
                        aria-invalid={Boolean(getFullNameError())}
                        aria-describedby={
                          getFullNameError()
                            ? 'application-full-name-error'
                            : undefined
                        }
                        placeholder="Ana B. Juan"
                        className={`ui-field rounded-full !px-5 ${
                          getFullNameError() ? '!border-rose-600' : ''
                        }`}
                      />

                      {getFullNameError() && (
                        <p
                          id="application-full-name-error"
                          role="alert"
                          className="mt-1.5 ml-4 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1.5"
                        >
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{getFullNameError()}</span>
                        </p>
                      )}

                      {accountName && formData.applicantfullname === accountName && (
                        <p className="mt-1.5 ml-4 text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                          We filled this in from your account. Please use your full legal name exactly as it appears on your valid ID. You can edit it.
                        </p>
                      )}

                      {accountName && formData.applicantfullname !== accountName && (
                        <button
                          type="button"
                          onClick={() => {
                            nameWasEditedRef.current = true;

                            setFormData((current) => ({
                              ...current,
                              applicantfullname: accountName,
                            }));

                            const validation = validateFullName(accountName);

                            setFullNameInputError(validation.error);
                            setFullNameTouched(true);
                          }}
                          className="mt-1.5 ml-4 text-[length:var(--font-button)] font-semibold text-[var(--color-title)] underline underline-offset-2 cursor-pointer"
                        >
                          Use my account name
                        </button>
                      )}
                    </div>

                    {/* Email */}
                    <div>
                      <label htmlFor="application-email" className="ui-label block mb-1.5">
                        Email Address <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      <input
                        id="application-email"
                        type="email"
                        required
                        value={formData.applicantemail}
                        onChange={(e) => {
                          setFormData({
                            ...formData,
                            applicantemail: e.target.value,
                          });

                          setPendingEmailError(null);
                        }}
                        aria-invalid={Boolean(getEmailError())}
                        placeholder="owner@gmail.com"
                        className={`ui-field rounded-full !px-5 ${
                          getEmailError() ? '!border-rose-600' : ''
                        }`}
                      />

                      {getEmailError() && (
                        <p className="mt-1.5 ml-4 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{getEmailError()}</span>
                        </p>
                      )}
                    </div>

                    {/* Mobile Number */}
                    <div>
                      <label htmlFor="application-phone" className="ui-label block mb-1.5">
                        Mobile Phone Number <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      <div
                        className={`flex items-center w-full bg-[var(--field-bg)] border rounded-full overflow-hidden focus-within:ring-2 transition-all ${
                          getMobileError()
                            ? 'border-rose-600 focus-within:border-rose-600 focus-within:ring-rose-500/20'
                            : 'border-[var(--field-border)] focus-within:border-[var(--field-focus)] focus-within:ring-[var(--field-focus)]/20'
                        }`}
                      >
                        <span className="px-4 py-2.5 bg-[var(--color-surface)] text-[var(--color-title)] font-semibold text-[length:var(--font-card-body)] border-r border-[var(--field-border)] select-none">
                          +63
                        </span>

                        <input
                          id="application-phone"
                          type="tel"
                          required
                          maxLength={10}
                          value={formData.contact_info}
                          onChange={(e) => {
                            let val = e.target.value.replace(/\D/g, '');

                            if (val.startsWith('0')) {
                              val = val.substring(1);
                            }

                            setFormData({
                              ...formData,
                              contact_info: val.slice(0, 10),
                            });
                          }}
                          placeholder="917 123 4567"
                          className="w-full !border-0 !bg-transparent !rounded-none !shadow-none !outline-none px-4 py-2.5 text-[length:var(--font-input)] placeholder:text-[var(--field-placeholder)] text-[var(--field-text)]"
                        />
                      </div>

                      {getMobileError() && (
                        <p className="mt-1.5 ml-4 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{getMobileError()}</span>
                        </p>
                      )}
                    </div>

                    {/* Beach Resort Address */}
                    <div>
                      <label htmlFor="beach-address" className="ui-label block mb-1.5">
                        Beach Resort Address <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      <input
                        ref={addressInputRef}
                        id="beach-address"
                        type="text"
                        required
                        autoComplete="street-address"
                        maxLength={150}
                        value={formData.beachlocation}
                        onFocus={() => {
                          if (addressDefaultFocusHandledRef.current) return;

                          addressDefaultFocusHandledRef.current = true;

                          if (formData.beachlocation === DEFAULT_BEACH_ADDRESS) {
                            addressInputRef.current?.setSelectionRange(0, 0);
                          }
                        }}
                        onBlur={() => setAddressTouched(true)}
                        onChange={(e) =>
                          setFormData((current) => ({
                            ...current,
                            beachlocation: e.target.value,
                          }))
                        }
                        placeholder={BEACH_ADDRESS_MESSAGES.placeholder}
                        aria-invalid={Boolean(getAddressError())}
                        aria-describedby={`beach-address-help${
                          getAddressError()
                            ? ' beach-address-error'
                            : addressWarning
                              ? ' beach-address-warning'
                              : ''
                        }`}
                        className={`ui-field rounded-full !px-5 ${
                          getAddressError() ? '!border-rose-600' : ''
                        }`}
                      />

                      {getAddressError() && (
                        <p
                          id="beach-address-error"
                          role="alert"
                          className="mt-1.5 ml-4 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1.5"
                        >
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{getAddressError()}</span>
                        </p>
                      )}

                      <p
                        id="beach-address-help"
                        className="mt-1.5 ml-4 text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]"
                      >
                        {BEACH_ADDRESS_MESSAGES.helper}
                      </p>

                      {addressWarning && (
                        <p
                          id="beach-address-warning"
                          className="mt-1.5 ml-4 text-[length:var(--font-feedback)] text-amber-700 dark:text-amber-300"
                        >
                          {addressWarning}
                        </p>
                      )}

                      {formData.beachlocation !== DEFAULT_BEACH_ADDRESS && (
                        <button
                          type="button"
                          onClick={() =>
                            setFormData((current) => ({
                              ...current,
                              beachlocation: DEFAULT_BEACH_ADDRESS,
                            }))
                          }
                          className="mt-1.5 ml-4 text-[length:var(--font-button)] font-medium text-[var(--color-title)] hover:underline cursor-pointer"
                        >
                          Reset to default
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Navigation Buttons */}
                  <div className="pt-6 flex items-center justify-between max-w-xl mx-auto">
                    <button
                      type="button"
                      onClick={handlePrevStep}
                      className="btn-secondary rounded-full !px-4"
                      title="Previous"
                      aria-label="Previous step"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleNextStep}
                      disabled={
                        !validateFullName(formData.applicantfullname).ok ||
                        Boolean(fullNameInputError)
                      }
                      className="btn-primary rounded-full !px-4"
                      title="Next"
                      aria-label="Next step"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: ESTABLISHMENT DETAILS */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="border-b border-[var(--color-border)] pb-3 mb-6 sm:mb-8">
                    <h2 className="ui-card-title">
                      Establishment Details
                    </h2>

                    <p className="ui-card-body text-[var(--color-text-secondary)] mt-1">
                      Enter your registered business name and public resort name.
                    </p>
                  </div>

                  <div className="space-y-4 max-w-xl mx-auto">
                    {/* Registered Business Name */}
                    <div>
                      <label htmlFor="application-business-name" className="ui-label block mb-1.5">
                        Registered Business Name <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      <input
                        id="application-business-name"
                        type="text"
                        required
                        value={formData.businessname}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            businessname: e.target.value,
                          })
                        }
                        placeholder="Rañola Beach Resort Inc."
                        className={`ui-field rounded-full !px-5 ${
                          getBusinessNameError() ? '!border-rose-600' : ''
                        }`}
                      />

                      {getBusinessNameError() && (
                        <p className="mt-1.5 ml-4 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{getBusinessNameError()}</span>
                        </p>
                      )}
                    </div>

                    {/* Beach / Resort Name */}
                    <div>
                      <label htmlFor="application-beach-name" className="ui-label block mb-1.5">
                        Beach / Resort Name <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      <input
                        id="application-beach-name"
                        type="text"
                        required
                        value={formData.beachname}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            beachname: e.target.value,
                          })
                        }
                        placeholder="Rañola Beach"
                        className={`ui-field rounded-full !px-5 ${
                          getBeachNameError() ? '!border-rose-600' : ''
                        }`}
                      />

                      {getBeachNameError() && (
                        <p className="mt-1.5 ml-4 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>{getBeachNameError()}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Navigation Buttons */}
                  <div className="pt-6 flex items-center justify-between max-w-xl mx-auto">
                    <button
                      type="button"
                      onClick={handlePrevStep}
                      className="btn-secondary rounded-full !px-4"
                      title="Previous"
                      aria-label="Previous step"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      onClick={handleNextStep}
                      className="btn-primary rounded-full !px-4"
                      title="Next"
                      aria-label="Next step"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4: PERMITS & VERIFICATION */}
              {currentStep === 4 && (
                <form
                  onSubmit={handleSubmit}
                  className="space-y-8"
                >
                  <div className="border-b border-[var(--color-border)] pb-3 mb-6 sm:mb-8">
                    <h2 className="ui-card-title">
                      Permits &amp; Verification
                    </h2>

                    <p className="ui-card-body text-[var(--color-text-secondary)] mt-1">
                      Upload your required permits and complete your live selfie verification.
                    </p>
                  </div>

                  {/* Upload Dropzones */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {/* Document 1: Mayor's / Business Permit */}
                    <div className="space-y-1.5">
                      <label className="ui-label block">
                        Mayor&apos;s / Business Permit <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      {permitPreview ? (
                        <div className="relative ui-card p-3.5 flex flex-col justify-between space-y-2.5 border-2 !border-[var(--field-focus)]">
                          <button
                            type="button"
                            onClick={() => removeFile('permit')}
                            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:text-rose-600 border border-[var(--color-border)] flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                            title="Remove document"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>

                          {permitPreview.isImage ? (
                            <div className="w-full h-32 rounded-xl overflow-hidden bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-center">
                              <img
                                src={permitPreview.url}
                                alt="Permit Preview"
                                className="w-full h-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="w-full h-32 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] flex flex-col items-center justify-center p-3 text-center space-y-1">
                              <div className="w-10 h-10 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-title)] flex items-center justify-center font-bold text-[length:var(--font-label)]">
                                PDF
                              </div>

                              <span className="text-[length:var(--font-label)] font-semibold text-[var(--color-title)] truncate max-w-[180px]">
                                {permitPreview.name}
                              </span>

                              <span className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                                PDF Document
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[length:var(--font-feedback)] pt-1">
                            <div className="min-w-0 pr-2">
                              <div className="font-semibold text-[var(--color-title)] truncate">
                                {permitPreview.name}
                              </div>

                              <div className="text-[length:var(--font-feedback)] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>
                                  Attached ({permitPreview.compressionSummary || permitPreview.size})
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => permitInputRef.current?.click()}
                              className="text-[length:var(--font-button)] font-semibold text-[var(--color-title)] hover:underline flex-shrink-0 cursor-pointer"
                            >
                              Replace
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          onClick={() => permitInputRef.current?.click()}
                          className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all space-y-2.5 group ${
                            attemptedStep4 && !permitPreview
                              ? 'border-rose-600 bg-rose-50/30 dark:bg-rose-950/20'
                              : 'border-[var(--color-border)] hover:border-[var(--field-focus)] bg-[var(--color-surface)]'
                          }`}
                        >
                          <div className="w-11 h-11 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)] flex items-center justify-center mx-auto group-hover:scale-105 transition-transform">
                            <Upload className="w-5 h-5" />
                          </div>

                          <div className="space-y-0.5">
                            <span className="block text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                              Click to upload or drag &amp; drop
                            </span>

                            <span className="block text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                              PDF, JPG, or WebP (max. 10MB)
                            </span>
                          </div>
                        </div>
                      )}

                      {attemptedStep4 && !permitPreview && (
                        <p className="mt-1 ml-2 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>Please upload your Mayor’s / Business Permit.</span>
                        </p>
                      )}

                      <input
                        ref={permitInputRef}
                        type="file"
                        disabled={loading}
                        accept=".pdf,.jpg,.jpeg,.webp,application/pdf,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleFileSelection(e.target.files?.[0] || null, 'permit')
                        }
                      />
                    </div>

                    {/* Document 2: Proof of Ownership / Lease */}
                    <div className="space-y-1.5">
                      <label className="ui-label block">
                        Proof of Ownership / Lease <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      {ownershipPreview ? (
                        <div className="relative ui-card p-3.5 flex flex-col justify-between space-y-2.5 border-2 !border-[var(--field-focus)]">
                          <button
                            type="button"
                            onClick={() => removeFile('ownership')}
                            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:text-rose-600 border border-[var(--color-border)] flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                            title="Remove document"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>

                          {ownershipPreview.isImage ? (
                            <div className="w-full h-32 rounded-xl overflow-hidden bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-center">
                              <img
                                src={ownershipPreview.url}
                                alt="Ownership Proof Preview"
                                className="w-full h-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="w-full h-32 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] flex flex-col items-center justify-center p-3 text-center space-y-1">
                              <div className="w-10 h-10 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-title)] flex items-center justify-center font-bold text-[length:var(--font-label)]">
                                PDF
                              </div>

                              <span className="text-[length:var(--font-label)] font-semibold text-[var(--color-title)] truncate max-w-[180px]">
                                {ownershipPreview.name}
                              </span>

                              <span className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                                PDF Document
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[length:var(--font-feedback)] pt-1">
                            <div className="min-w-0 pr-2">
                              <div className="font-semibold text-[var(--color-title)] truncate">
                                {ownershipPreview.name}
                              </div>

                              <div className="text-[length:var(--font-feedback)] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>
                                  Attached ({ownershipPreview.compressionSummary || ownershipPreview.size})
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => ownershipInputRef.current?.click()}
                              className="text-[length:var(--font-button)] font-semibold text-[var(--color-title)] hover:underline flex-shrink-0 cursor-pointer"
                            >
                              Replace
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          onClick={() => ownershipInputRef.current?.click()}
                          className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all space-y-2.5 group ${
                            attemptedStep4 && !ownershipPreview
                              ? 'border-rose-600 bg-rose-50/30 dark:bg-rose-950/20'
                              : 'border-[var(--color-border)] hover:border-[var(--field-focus)] bg-[var(--color-surface)]'
                          }`}
                        >
                          <div className="w-11 h-11 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)] flex items-center justify-center mx-auto group-hover:scale-105 transition-transform">
                            <Upload className="w-5 h-5" />
                          </div>

                          <div className="space-y-0.5">
                            <span className="block text-[length:var(--font-card-body)] font-semibold text-[var(--color-title)]">
                              Click to upload or drag &amp; drop
                            </span>

                            <span className="block text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                              PDF, JPG, or WebP (max. 10MB)
                            </span>
                          </div>
                        </div>
                      )}

                      {attemptedStep4 && !ownershipPreview && (
                        <p className="mt-1 ml-2 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>Please upload your Proof of Ownership or Lease.</span>
                        </p>
                      )}

                      <input
                        ref={ownershipInputRef}
                        type="file"
                        disabled={loading}
                        accept=".pdf,.jpg,.jpeg,.webp,application/pdf,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) =>
                          handleFileSelection(e.target.files?.[0] || null, 'ownership')
                        }
                      />
                    </div>

                    {/* Document 3: Valid ID */}
                    <div className="space-y-1.5">
                      <label className="ui-label block">
                        Valid ID <span className="text-rose-600 dark:text-rose-400">*</span>
                      </label>

                      {idPreview ? (
                        <div className="relative ui-card p-3.5 flex flex-col justify-between space-y-2.5 border-2 !border-[var(--field-focus)]">
                          <button
                            type="button"
                            onClick={() => removeFile('id')}
                            className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[var(--color-bg)] text-[var(--color-text-secondary)] hover:text-rose-600 border border-[var(--color-border)] flex items-center justify-center shadow-xs transition-colors cursor-pointer"
                            title="Remove document"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>

                          {idPreview.isImage ? (
                            <div className="w-full h-32 rounded-xl overflow-hidden bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-center">
                              <img
                                src={idPreview.url}
                                alt="ID Preview"
                                className="w-full h-full object-contain"
                              />
                            </div>
                          ) : (
                            <div className="w-full h-32 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] flex flex-col items-center justify-center p-3 text-center space-y-1">
                              <div className="w-10 h-10 rounded-lg bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-title)] flex items-center justify-center font-bold text-[length:var(--font-label)]">
                                PDF
                              </div>

                              <span className="text-[length:var(--font-label)] font-semibold text-[var(--color-title)] truncate max-w-[180px]">
                                {idPreview.name}
                              </span>

                              <span className="text-[length:var(--font-feedback)] text-[var(--color-text-secondary)]">
                                PDF Document
                              </span>
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[length:var(--font-feedback)] pt-1">
                            <div className="min-w-0 pr-2">
                              <div className="font-semibold text-[var(--color-title)] truncate">
                                {idPreview.name}
                              </div>

                              <div className="text-[length:var(--font-feedback)] text-emerald-700 dark:text-emerald-400 font-medium flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>
                                  Attached ({idPreview.compressionSummary || idPreview.size})
                                </span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => idCaptureRef.current?.open()}
                              className="text-[length:var(--font-button)] font-semibold text-[var(--color-title)] hover:underline flex-shrink-0 cursor-pointer"
                            >
                              Replace
                            </button>
                          </div>
                        </div>
                      ) : null}

                      <IdCapture
                        ref={idCaptureRef}
                        hasPreview={Boolean(idPreview)}
                        disabled={loading}
                        invalid={Boolean(attemptedStep4 && !idPreview)}
                        onCapture={(file) => {
                          void handleFileSelection(file, 'id');
                        }}
                      />

                      {attemptedStep4 && !idPreview && (
                        <p className="mt-1 ml-2 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                          <span>Please capture your Valid ID.</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <LiveVerification onVerified={setLivenessNonce} />

                  {/* Legal Certification Checkbox */}
                  <div className="pt-1 px-1">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        required
                        checked={formData.agreeToTerms}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            agreeToTerms: e.target.checked,
                          })
                        }
                        className="mt-0.5 w-4 h-4 rounded accent-[var(--field-focus)] border-[var(--field-border)] dark:[color-scheme:dark] cursor-pointer"
                      />

                      <span className="text-[length:var(--font-feedback)] text-[var(--color-text)] leading-relaxed">
                        I certify under penalty of law that all submitted information and uploaded permits are authentic,
                        and I have read and accept the{' '}
                        <Link
                          href="/privacy"
                          target="_blank"
                          className="text-[var(--color-title)] font-semibold underline hover:opacity-80"
                        >
                          Privacy Policy (RA 10173)
                        </Link>{' '}
                        and{' '}
                        <Link
                          href="/terms"
                          target="_blank"
                          className="text-[var(--color-title)] font-semibold underline hover:opacity-80"
                        >
                          Terms of Service
                        </Link>
                        .
                      </span>
                    </label>

                    {attemptedStep4 && !formData.agreeToTerms && (
                      <p className="mt-1.5 ml-7 ui-error text-rose-700 dark:text-rose-400 flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>
                          You must certify your documents and accept the terms of service.
                        </span>
                      </p>
                    )}
                  </div>

                  {/* Navigation Buttons */}
                  <div className="pt-6 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handlePrevStep}
                      className="btn-secondary rounded-full !px-4"
                      title="Previous"
                      aria-label="Previous step"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <button
                      type="submit"
                      disabled={
                        loading ||
                        pendingApplication ||
                        pendingApplicationCheck === 'checking' ||
                        !livenessNonce ||
                        !validateFullName(formData.applicantfullname).ok ||
                        Boolean(fullNameInputError)
                      }
                      className="btn-primary rounded-full !px-8 gap-2"
                    >
                      {loading ? (
                        <>
                          <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                          <span>Submitting Application...</span>
                        </>
                      ) : (
                        <span>Submit Owner Application</span>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
