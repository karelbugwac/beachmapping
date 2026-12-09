export function maskReviewerName(name?: string | null): string {
  const trimmed = name?.trim();
  if (
    !trimmed
    || /^(dagat ta bai user|verified visitor|verified tourist|community member)$/i.test(trimmed)
  ) {
    return 'Community member';
  }

  const maskPart = (part: string) => `${part[0]}${'*'.repeat(Math.max(part.length - 1, 1))}`;
  const parts = trimmed.replace(/,/g, '').split(/\s+/);
  if (parts.length === 1) {
    return maskPart(parts[0]);
  }

  return `${maskPart(parts[0])} ${maskPart(parts[parts.length - 1])}`;
}
