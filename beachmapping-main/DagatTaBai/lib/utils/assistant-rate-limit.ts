import { detectLanguage } from '@/lib/services/baiknowledge';

export const ASSISTANT_RATE_LIMITS = {
  burstMax: 6,
  burstWindowMs: 60 * 1000, // 6 messages per minute
  hourlyMax: 30,
  hourlyWindowMs: 60 * 60 * 1000, // 30 messages per hour
  dailyMax: 60,
  dailyWindowMs: 24 * 60 * 60 * 1000, // 60 messages per 24 hours
} as const;

export type AssistantLimitReason = 'burst' | 'hourly' | 'daily' | null;

export interface AssistantRateLimitStatus {
  allowed: boolean;
  blockedBy: AssistantLimitReason;
  retryAfterSeconds: number;
  usedBurst: number;
  usedHour: number;
  usedDay: number;
  remainingBurst: number;
  remainingHour: number;
  remainingDay: number;
  resetHourSeconds: number;
  resetDaySeconds: number;
  headers: Record<string, string>;
}

const globalForAssistantRateLimit = globalThis as unknown as {
  __dagatAssistantUserTimestamps?: Map<string, number[]>;
};

const userTimestampsMap =
  globalForAssistantRateLimit.__dagatAssistantUserTimestamps ??
  (globalForAssistantRateLimit.__dagatAssistantUserTimestamps = new Map<string, number[]>());

function pruneOldTimestamps(timestamps: number[], now: number): number[] {
  const cutoff = now - ASSISTANT_RATE_LIMITS.dailyWindowMs;
  let firstValid = 0;
  while (firstValid < timestamps.length && timestamps[firstValid] <= cutoff) {
    firstValid += 1;
  }
  return firstValid === 0 ? timestamps : timestamps.slice(firstValid);
}

function cleanupIdleUsers(now: number) {
  if (userTimestampsMap.size <= 1500) return;
  for (const [key, list] of userTimestampsMap.entries()) {
    const pruned = pruneOldTimestamps(list, now);
    if (pruned.length === 0) {
      userTimestampsMap.delete(key);
    } else if (pruned.length !== list.length) {
      userTimestampsMap.set(key, pruned);
    }
  }
}

function getWindowStats(timestamps: number[], windowMs: number, now: number) {
  const cutoff = now - windowMs;
  let count = 0;
  let oldestInWindow: number | null = null;
  for (const ts of timestamps) {
    if (ts > cutoff) {
      count += 1;
      if (oldestInWindow === null || ts < oldestInWindow) {
        oldestInWindow = ts;
      }
    }
  }
  const resetSeconds =
    oldestInWindow !== null
      ? Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000))
      : Math.ceil(windowMs / 1000);
  return { count, resetSeconds };
}

/**
 * Evaluates a user's current burst (6/min), hourly (30/hr), and daily (60/24h) usage
 * by combining in-memory timestamps (which cannot be bypassed by deleting chat history)
 * with persisted Supabase chatmessages timestamps (which survive restarts/cold starts).
 */
export function evaluateAssistantRateLimit(
  subjectKey: string,
  persistedUserMessageTimestampsMs: number[] = [],
  now: number = Date.now()
): AssistantRateLimitStatus {
  const rawMem = userTimestampsMap.get(subjectKey) ?? [];
  const memTimestamps = pruneOldTimestamps(rawMem, now);
  if (memTimestamps.length !== rawMem.length) {
    if (memTimestamps.length === 0) {
      userTimestampsMap.delete(subjectKey);
    } else {
      userTimestampsMap.set(subjectKey, memTimestamps);
    }
  }

  const dbTimestamps = pruneOldTimestamps(
    persistedUserMessageTimestampsMs.filter((ts) => Number.isFinite(ts) && ts <= now + 60_000),
    now
  ).sort((a, b) => a - b);

  // Rehydrate in-memory window from persisted DB timestamps after server restarts/cold starts
  if (memTimestamps.length === 0 && dbTimestamps.length > 0) {
    cleanupIdleUsers(now);
    userTimestampsMap.set(subjectKey, [...dbTimestamps]);
  }

  const memBurst = getWindowStats(memTimestamps, ASSISTANT_RATE_LIMITS.burstWindowMs, now);
  const dbBurst = getWindowStats(dbTimestamps, ASSISTANT_RATE_LIMITS.burstWindowMs, now);

  const memHour = getWindowStats(memTimestamps, ASSISTANT_RATE_LIMITS.hourlyWindowMs, now);
  const dbHour = getWindowStats(dbTimestamps, ASSISTANT_RATE_LIMITS.hourlyWindowMs, now);

  const memDay = getWindowStats(memTimestamps, ASSISTANT_RATE_LIMITS.dailyWindowMs, now);
  const dbDay = getWindowStats(dbTimestamps, ASSISTANT_RATE_LIMITS.dailyWindowMs, now);

  // Use the higher count between in-memory and DB so neither server restarts nor chat deletion bypasses the limit
  const usedBurst = Math.max(memBurst.count, dbBurst.count);
  const resetBurstSeconds =
    dbBurst.count > memBurst.count ? dbBurst.resetSeconds : memBurst.resetSeconds;

  const usedHour = Math.max(memHour.count, dbHour.count);
  const resetHourSeconds =
    dbHour.count > memHour.count ? dbHour.resetSeconds : memHour.resetSeconds;

  const usedDay = Math.max(memDay.count, dbDay.count);
  const resetDaySeconds =
    dbDay.count > memDay.count ? dbDay.resetSeconds : memDay.resetSeconds;

  const remainingBurst = Math.max(0, ASSISTANT_RATE_LIMITS.burstMax - usedBurst);
  const remainingHour = Math.max(0, ASSISTANT_RATE_LIMITS.hourlyMax - usedHour);
  const remainingDay = Math.max(0, ASSISTANT_RATE_LIMITS.dailyMax - usedDay);

  let blockedBy: AssistantLimitReason = null;
  let retryAfterSeconds = 0;

  if (usedDay >= ASSISTANT_RATE_LIMITS.dailyMax) {
    blockedBy = 'daily';
    retryAfterSeconds = resetDaySeconds;
  } else if (usedHour >= ASSISTANT_RATE_LIMITS.hourlyMax) {
    blockedBy = 'hourly';
    retryAfterSeconds = resetHourSeconds;
  } else if (usedBurst >= ASSISTANT_RATE_LIMITS.burstMax) {
    blockedBy = 'burst';
    retryAfterSeconds = resetBurstSeconds;
  }

  const allowed = blockedBy === null;
  const effectiveRemaining = Math.min(remainingHour, remainingDay);
  const effectiveReset = blockedBy ? retryAfterSeconds : Math.min(resetHourSeconds, resetDaySeconds);

  const headers: Record<string, string> = {
    'X-RateLimit-Limit': String(ASSISTANT_RATE_LIMITS.hourlyMax),
    'X-RateLimit-Remaining': String(effectiveRemaining),
    'X-RateLimit-Reset': String(effectiveReset),
    'X-RateLimit-Limit-Hour': String(ASSISTANT_RATE_LIMITS.hourlyMax),
    'X-RateLimit-Remaining-Hour': String(remainingHour),
    'X-RateLimit-Reset-Hour': String(resetHourSeconds),
    'X-RateLimit-Limit-Day': String(ASSISTANT_RATE_LIMITS.dailyMax),
    'X-RateLimit-Remaining-Day': String(remainingDay),
    'X-RateLimit-Reset-Day': String(resetDaySeconds),
    ...(allowed ? {} : { 'Retry-After': String(retryAfterSeconds) }),
  };

  return {
    allowed,
    blockedBy,
    retryAfterSeconds,
    usedBurst,
    usedHour,
    usedDay,
    remainingBurst,
    remainingHour,
    remainingDay,
    resetHourSeconds,
    resetDaySeconds,
    headers,
  };
}

/**
 * Records a new user message in the in-memory sliding window and returns updated status headers.
 */
export function recordAssistantMessageHit(
  subjectKey: string,
  persistedUserMessageTimestampsMs: number[] = [],
  now: number = Date.now()
): AssistantRateLimitStatus {
  cleanupIdleUsers(now);
  const existing = pruneOldTimestamps(userTimestampsMap.get(subjectKey) ?? [], now);
  existing.push(now);
  userTimestampsMap.set(subjectKey, existing);

  // Include the just-sent timestamp in the persisted snapshot view too so headers reflect the post-send remaining count
  return evaluateAssistantRateLimit(
    subjectKey,
    [...persistedUserMessageTimestampsMs, now],
    now
  );
}

export function clearAssistantRateLimitForTest(subjectKey: string): void {
  userTimestampsMap.delete(subjectKey);
}

function formatWaitDuration(seconds: number, lang: 'ceb' | 'tl' | 'en'): string {
  if (seconds < 60) {
    const s = Math.max(1, Math.ceil(seconds));
    if (lang === 'ceb') return `${s} ka segundo`;
    if (lang === 'tl') return `${s} segundo`;
    return `${s} second${s === 1 ? '' : 's'}`;
  }

  const totalMinutes = Math.max(1, Math.ceil(seconds / 60));
  if (totalMinutes < 60) {
    if (lang === 'ceb') return `${totalMinutes} ka minuto`;
    if (lang === 'tl') return `${totalMinutes} minuto`;
    return `${totalMinutes} minute${totalMinutes === 1 ? '' : 's'}`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (lang === 'ceb') {
    return mins > 0
      ? `${hours} ka oras ug ${mins} ka minuto`
      : `${hours} ka oras`;
  }
  if (lang === 'tl') {
    return mins > 0
      ? `${hours} oras at ${mins} minuto`
      : `${hours} oras`;
  }
  const hPart = `${hours} hour${hours === 1 ? '' : 's'}`;
  const mPart = mins > 0 ? ` and ${mins} minute${mins === 1 ? '' : 's'}` : '';
  return `${hPart}${mPart}`;
}

export function formatAssistantRateLimitMessage(
  status: AssistantRateLimitStatus,
  userMessage: string = ''
): string {
  const lang = detectLanguage(userMessage);
  const waitText = formatWaitDuration(status.retryAfterSeconds, lang);

  if (status.blockedBy === 'daily') {
    if (lang === 'ceb') {
      return `Naabot na nimo ang imong daily limit nga **${ASSISTANT_RATE_LIMITS.dailyMax} messages sulod sa 24 ka oras**. Palihug balik human sa mga **${waitText}** para maka-chat balik ni Bai!`;
    }
    if (lang === 'tl') {
      return `Naabot mo na ang daily limit mo na **${ASSISTANT_RATE_LIMITS.dailyMax} messages sa loob ng 24 oras**. Bumalik ka na lang makalipas ang mga **${waitText}** para makapag-chat ulit kay Bai!`;
    }
    return `You've reached your daily limit of **${ASSISTANT_RATE_LIMITS.dailyMax} messages per 24 hours**. Please check back in about **${waitText}** to chat with Bai again!`;
  }

  if (status.blockedBy === 'hourly') {
    if (lang === 'ceb') {
      return `Naabot na nimo ang imong limit nga **${ASSISTANT_RATE_LIMITS.hourlyMax} messages kada oras**. Palihug huwat og mga **${waitText}** usa ka maka-chat balik ni Bai.`;
    }
    if (lang === 'tl') {
      return `Naabot mo na ang limit mo na **${ASSISTANT_RATE_LIMITS.hourlyMax} messages kada oras**. Maghintay muna ng mga **${waitText}** bago makapag-chat ulit kay Bai.`;
    }
    return `You've reached your limit of **${ASSISTANT_RATE_LIMITS.hourlyMax} messages per hour**. Please wait about **${waitText}** before chatting with Bai again.`;
  }

  // Burst limit
  if (lang === 'ceb') {
    return `Paspas ra kaayo imong pag-send og messages! Kutob ra sa **${ASSISTANT_RATE_LIMITS.burstMax} messages kada minuto**. Palihug huwat og mga **${waitText}** usa ka mangutana balik.`;
  }
  if (lang === 'tl') {
    return `Medyo mabilis ang pag-send mo ng messages! Hanggang **${ASSISTANT_RATE_LIMITS.burstMax} messages kada minuto** lang ang pwede. Maghintay muna ng mga **${waitText}** bago magtanong ulit.`;
  }
  return `You're sending messages a bit too quickly! You can send up to **${ASSISTANT_RATE_LIMITS.burstMax} messages per minute**. Please wait about **${waitText}** before asking again.`;
}
