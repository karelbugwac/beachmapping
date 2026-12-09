'use client';

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Camera, Check, Loader2, RotateCcw, SwitchCamera, X } from 'lucide-react';
import {
  analyzeIdFrame,
  getIdGuideRect,
  ID_CAPTURE_THRESHOLDS,
  ID_GUIDANCE_MESSAGES,
  type IdGuidance,
} from '@/lib/verification/idCaptureQuality';

export interface IdCaptureHandle {
  open: () => void;
}

interface IdCaptureProps {
  hasPreview: boolean;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  onCapture: (file: File) => void;
}

type CameraStatus = 'idle' | 'starting' | 'active' | 'error';

const GUIDANCE_FRAME_CLASSES: Record<IdGuidance, string> = {
  searching: 'border-white/80',
  'move-closer': 'border-amber-300',
  align: 'border-amber-300',
  'too-dark': 'border-amber-300',
  'too-bright': 'border-amber-300',
  'hold-steady': 'border-amber-300',
  ready: 'border-emerald-400',
};

const IdCapture = forwardRef<IdCaptureHandle, IdCaptureProps>(function IdCapture(
  { hasPreview, disabled, invalid, className, onCapture },
  ref
) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [guidance, setGuidance] = useState<IdGuidance>('searching');
  const [captured, setCaptured] = useState<{ file: File; url: string } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const readySinceRef = useRef(0);
  const capturingRef = useRef(false);
  const guidanceRef = useRef<IdGuidance>('searching');
  const [guideRect, setGuideRect] = useState({ x: 14, y: 10, w: 72, h: 80 });

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const openCamera = useCallback(() => {
    if (disabled) return;
    setCaptured(null);
    setOpen(true);
  }, [disabled]);

  useImperativeHandle(ref, () => ({ open: openCamera }), [openCamera]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setStatus('starting');
    setErrorMessage(null);
    setGuidance('searching');
    guidanceRef.current = 'searching';
    readySinceRef.current = 0;
    capturingRef.current = false;
    stopCamera();
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setErrorMessage('Camera needs a secure (HTTPS) connection. Reopen this page to try again.');
      return;
    }
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
        setStatus('active');
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
          setErrorMessage('Camera unavailable. Please allow camera access and try again.');
        }
      });
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facingMode, stopCamera]);

  const captureFrame = useCallback(async (): Promise<File | null> => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.95)
    );
    return blob ? new File([blob], 'valid-id.jpg', { type: 'image/jpeg' }) : null;
  }, []);

  const doCapture = useCallback(() => {
    if (capturingRef.current) return;
    capturingRef.current = true;
    void captureFrame().then((file) => {
      capturingRef.current = false;
      if (file) setCaptured({ file, url: URL.createObjectURL(file) });
    });
  }, [captureFrame]);

  useEffect(() => {
    if (!open || status !== 'active' || captured) return;
    const t = ID_CAPTURE_THRESHOLDS;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth) return;

      const rect = getIdGuideRect(video.videoWidth, video.videoHeight);
      setGuideRect({
        x: rect.x * 100,
        y: rect.y * 100,
        w: rect.w * 100,
        h: rect.h * 100,
      });

      if (!sampleCanvasRef.current) {
        sampleCanvasRef.current = document.createElement('canvas');
      }
      const canvas = sampleCanvasRef.current;
      canvas.width = t.sampleWidth;
      canvas.height = t.sampleHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const analysis = analyzeIdFrame(
        ctx.getImageData(0, 0, canvas.width, canvas.height),
        rect
      );

      if (analysis.guidance !== guidanceRef.current) {
        guidanceRef.current = analysis.guidance;
        setGuidance(analysis.guidance);
      }

      const now = performance.now();
      if (analysis.ready) {
        if (!readySinceRef.current) readySinceRef.current = now;
        if (now - readySinceRef.current >= t.readyHoldMs) {
          doCapture();
        }
      } else {
        readySinceRef.current = 0;
      }
    }, t.detectionIntervalMs);
    return () => window.clearInterval(timer);
  }, [open, status, captured, doCapture]);

  const retake = useCallback(() => {
    setCaptured((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
    readySinceRef.current = 0;
    capturingRef.current = false;
    guidanceRef.current = 'searching';
    setGuidance('searching');
  }, []);

  const useCapture = useCallback(() => {
    if (!captured) return;
    const { file, url } = captured;
    onCapture(file);
    URL.revokeObjectURL(url);
    setOpen(false);
  }, [captured, onCapture]);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (captured) URL.revokeObjectURL(captured.url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (open) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4 backdrop-blur-sm">
        <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-neutral-900 p-4 shadow-2xl space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="font-display text-[length:var(--font-h3)] font-bold text-brand-navy-500 dark:text-brand-teal-300">
              Capture Valid ID
            </h3>
            <button
              type="button"
              onClick={close}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-neutral-800 text-slate-500 hover:text-red-500 flex items-center justify-center transition-colors cursor-pointer"
              title="Close camera"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {captured ? (
            <div className="space-y-3">
              <div className="rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={captured.url} alt="Captured ID preview" className="w-full h-full object-contain" />
              </div>
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={retake}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-5 py-2.5 text-[length:var(--font-button)] font-semibold text-[var(--color-title)] cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  Retake
                </button>
                <button type="button" onClick={useCapture} className="btn-primary">
                  <Check className="w-4 h-4" aria-hidden="true" />
                  Use this ID
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="relative rounded-2xl overflow-hidden bg-black aspect-video w-full">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div
                    className={`rounded-xl border-2 ${GUIDANCE_FRAME_CLASSES[guidance]} transition-colors duration-200 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]`}
                    style={{ width: `${guideRect.w}%`, height: `${guideRect.h}%` }}
                  />
                </div>
                {status === 'active' && (
                  <div
                    className={`absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-1 text-[10px] font-semibold text-white transition-colors duration-200 ${
                      guidance === 'ready' ? 'bg-emerald-600' : 'bg-black/70'
                    }`}
                  >
                    {ID_GUIDANCE_MESSAGES[guidance]}
                  </div>
                )}
              </div>

              {status === 'error' && (
                <p className="font-display text-center text-[length:var(--font-feedback)] text-red-600 dark:text-red-400">{errorMessage}</p>
              )}

              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={close}
                  className="px-5 py-2.5 rounded-full bg-slate-200 dark:bg-neutral-800 text-slate-700 dark:text-slate-200 text-[length:var(--font-button)] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={doCapture}
                  disabled={status !== 'active' || guidance !== 'ready'}
                  className="btn-primary disabled:opacity-50"
                >
                  {status === 'starting' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Camera className="w-4 h-4" aria-hidden="true" />}
                  Capture
                </button>
                <button
                  type="button"
                  onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                  disabled={status !== 'active'}
                  className="min-h-11 min-w-11 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-title)] flex items-center justify-center disabled:opacity-50 cursor-pointer"
                  title="Switch camera"
                  aria-label="Switch camera"
                >
                  <SwitchCamera className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (hasPreview) return null;

  return (
    <div
      onClick={openCamera}
      role="button"
      tabIndex={disabled ? -1 : 0}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          openCamera();
        }
      }}
      className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors space-y-2.5 group ${
        invalid
          ? 'border-[var(--color-danger)] bg-[var(--color-danger-bg)]'
          : 'border-[var(--color-border)] hover:border-[var(--field-focus)] bg-[var(--color-surface)]'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'} ${className ?? ''}`}
    >
      <div className="w-11 h-11 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-title)] flex items-center justify-center mx-auto">
        <Camera className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="space-y-0.5">
        <span className="block text-xs font-semibold text-[var(--color-title)]">
          Tap to capture your ID
        </span>
        <span className="block text-[10px] font-normal text-[var(--color-text-secondary)]">Position ID inside the frame</span>
      </div>
    </div>
  );
});

export default IdCapture;
