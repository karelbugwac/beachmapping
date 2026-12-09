export const ID_CAPTURE_THRESHOLDS = {
  sampleWidth: 320,
  sampleHeight: 180,
  detectionIntervalMs: 150,
  readyHoldMs: 800,
  idAspectRatio: 1.586,
  guideWidthRatio: 0.72,
  guideVerticalMarginRatio: 0.08,
  minMeanLuminance: 45,
  maxMeanLuminance: 215,
  minLaplacianVariance: 60,
  edgeGradientThreshold: 28,
  edgeBorderTolerancePx: 5,
  minEdgeCoverage: 0.5,
  moveCloserCoverage: 0.22,
} as const;

export type IdGuidance =
  | 'searching'
  | 'move-closer'
  | 'align'
  | 'too-dark'
  | 'too-bright'
  | 'hold-steady'
  | 'ready';

export interface IdFrameAnalysis {
  meanLuminance: number;
  laplacianVariance: number;
  edgeCoverage: { top: number; right: number; bottom: number; left: number };
  minEdgeCoverage: number;
  guidance: IdGuidance;
  ready: boolean;
}

export interface NormalizedRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getIdGuideRect(videoWidth: number, videoHeight: number): NormalizedRect {
  const t = ID_CAPTURE_THRESHOLDS;
  const videoAspect = videoWidth / Math.max(1, videoHeight);
  const w = t.guideWidthRatio;
  const h = (w * videoAspect) / t.idAspectRatio;
  return {
    x: (1 - w) / 2,
    y: Math.max(
      t.guideVerticalMarginRatio,
      Math.min((1 - h) / 2, 1 - h - t.guideVerticalMarginRatio)
    ),
    w,
    h,
  };
}

export function analyzeIdFrame(
  imageData: ImageData,
  rect: NormalizedRect
): IdFrameAnalysis {
  const t = ID_CAPTURE_THRESHOLDS;
  const { width, height, data } = imageData;

  const gray = new Float32Array(width * height);
  let luminanceSum = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = y;
    luminanceSum += y;
  }
  const meanLuminance = luminanceSum / (width * height);

  const grad = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const p = y * width + x;
      const gx = gray[p + 1] - gray[p - 1];
      const gy = gray[p + width] - gray[p - width];
      grad[p] = Math.abs(gx) + Math.abs(gy);
    }
  }

  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const p = y * width + x;
      const lap =
        gray[p - width] + gray[p + width] + gray[p - 1] + gray[p + 1] - 4 * gray[p];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount += 1;
    }
  }
  const lapMean = lapCount ? lapSum / lapCount : 0;
  const laplacianVariance = lapCount
    ? Math.max(0, lapSqSum / lapCount - lapMean * lapMean)
    : 0;

  const rx = Math.round(rect.x * width);
  const ry = Math.round(rect.y * height);
  const rw = Math.max(2, Math.round(rect.w * width));
  const rh = Math.max(2, Math.round(rect.h * height));
  const x1 = Math.min(width - 1, rx + rw);
  const y1 = Math.min(height - 1, ry + rh);
  const tol = Math.max(1, Math.round((t.edgeBorderTolerancePx / t.sampleWidth) * width));

  const coverageAlong = (
    horizontal: boolean,
    fixed: number,
    from: number,
    to: number
  ): number => {
    let hits = 0;
    let total = 0;
    const step = Math.max(1, Math.floor((to - from) / 120));
    for (let i = from; i <= to; i += step) {
      let best = 0;
      for (let d = -tol; d <= tol; d += 1) {
        const x = horizontal ? i : fixed + d;
        const y = horizontal ? fixed + d : i;
        if (x < 1 || x >= width - 1 || y < 1 || y >= height - 1) continue;
        best = Math.max(best, grad[y * width + x]);
      }
      total += 1;
      if (best >= t.edgeGradientThreshold) hits += 1;
    }
    return total ? hits / total : 0;
  };

  const edgeCoverage = {
    top: coverageAlong(true, ry, rx, x1),
    bottom: coverageAlong(true, y1, rx, x1),
    left: coverageAlong(false, rx, ry, y1),
    right: coverageAlong(false, x1, ry, y1),
  };
  const minEdgeCoverage = Math.min(
    edgeCoverage.top,
    edgeCoverage.right,
    edgeCoverage.bottom,
    edgeCoverage.left
  );

  let guidance: IdGuidance;
  if (meanLuminance < t.minMeanLuminance) guidance = 'too-dark';
  else if (meanLuminance > t.maxMeanLuminance) guidance = 'too-bright';
  else if (laplacianVariance < t.minLaplacianVariance) guidance = 'hold-steady';
  else if (minEdgeCoverage >= t.minEdgeCoverage) guidance = 'ready';
  else if (minEdgeCoverage < t.moveCloserCoverage) guidance = 'move-closer';
  else guidance = 'align';

  return {
    meanLuminance,
    laplacianVariance,
    edgeCoverage,
    minEdgeCoverage,
    guidance,
    ready: guidance === 'ready',
  };
}

export const ID_GUIDANCE_MESSAGES: Record<IdGuidance, string> = {
  searching: 'Position the ID inside the frame',
  'move-closer': 'Move closer',
  align: 'Align the ID edges with the frame',
  'too-dark': 'Too dark, find more light',
  'too-bright': 'Too bright, reduce the light',
  'hold-steady': 'Hold steady',
  ready: 'Perfect, capturing...',
};
