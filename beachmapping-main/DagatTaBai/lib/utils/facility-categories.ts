export const FACILITY_CATEGORY_CONFIG = {
  comfort_room: {
    label: 'Comfort Rooms & Showers',
    className: 'bg-brand-teal-100 text-brand-teal-700',
    textColor: 'text-teal-700 dark:text-teal-300',
  },
  parking: {
    label: 'Parking',
    className: 'bg-brand-sun-100 text-brand-navy-700',
    textColor: 'text-amber-700 dark:text-amber-300',
  },
  cottages: {
    label: 'Cottages',
    className: 'bg-brand-navy-100 text-brand-navy-700',
    textColor: 'text-sky-700 dark:text-sky-300',
    selectable: false,
  },
  amenity: {
    label: 'Amenity',
    className: 'bg-brand-teal-100 text-brand-teal-700',
    textColor: 'text-teal-700 dark:text-teal-300',
    selectable: false,
  },
  room: {
    label: 'Room',
    className: 'bg-brand-teal-100 text-brand-teal-700',
    textColor: 'text-cyan-700 dark:text-cyan-300',
  },
  grilling_area: {
    label: 'Grilling Area',
    className: 'bg-brand-sun-100 text-brand-navy-700',
    textColor: 'text-orange-700 dark:text-orange-300',
  },
  equipment: {
    label: 'Water Equipment / Life Vests',
    className: 'bg-slate-100 text-slate-800',
    textColor: 'text-indigo-700 dark:text-indigo-300',
  },
  water_activities: {
    label: 'Water Activities',
    className: 'bg-brand-sun-100 text-brand-navy-700',
    textColor: 'text-sky-700 dark:text-sky-300',
  },
  safety: {
    label: 'Lifeguard & Safety Station',
    className: 'bg-brand-sun-100 text-brand-navy-700',
    textColor: 'text-emerald-700 dark:text-emerald-300',
  },
} as const;

export type FacilityCategory = keyof typeof FACILITY_CATEGORY_CONFIG;

const FALLBACK_CATEGORY_STYLE = 'bg-slate-100 text-slate-800';

export function getFacilityCategoryLabel(category: string): string {
  const normalizedCategory = category.trim().toLowerCase();
  const config = FACILITY_CATEGORY_CONFIG[normalizedCategory as FacilityCategory];
  if (config) return config.label;

  return category
    .replace(/_/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`)
    .join(' ');
}

export function getFacilityCategoryStyle(category: string): string {
  const normalizedCategory = category.trim().toLowerCase();
  return FACILITY_CATEGORY_CONFIG[normalizedCategory as FacilityCategory]?.className
    || FALLBACK_CATEGORY_STYLE;
}

export function getFacilityCategoryTextColor(category: string): string {
  const normalizedCategory = category.trim().toLowerCase();
  return FACILITY_CATEGORY_CONFIG[normalizedCategory as FacilityCategory]?.textColor
    || 'text-sky-700 dark:text-sky-300';
}

export function isFacilityCategory(value: unknown): value is FacilityCategory {
  return typeof value === 'string'
    && Object.prototype.hasOwnProperty.call(FACILITY_CATEGORY_CONFIG, value);
}