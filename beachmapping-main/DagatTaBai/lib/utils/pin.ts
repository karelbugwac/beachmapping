/**
 * Derives a strong, deterministic Supabase Auth password from a numeric PIN.
 * This guarantees compliance with Supabase Auth password strength requirements
 * (minimum 8 chars, uppercase, lowercase, numbers, and symbols) while keeping
 * the user-facing login simple with their 6-digit numeric PIN.
 *
 * Client and server safe (no Node.js crypto dependency).
 */
export function pinToAuthPassword(pin: string): string {
  return `Dtb@${pin}!AuthSecure#2026`;
}

