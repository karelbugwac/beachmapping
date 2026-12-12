export function resolveWeatherPlace(
  place: string
): { latitude: number; longitude: number } | null {
  const normalizedPlace = place.trim().toLowerCase();
  if (!normalizedPlace) return null;
  if (normalizedPlace === 'binongkalan') {
    return { latitude: 10.6865, longitude: 124.0152 };
  }
  return null;
}
