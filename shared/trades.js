// Trade taxonomy. The slug is stored on profiles and requests; the label is shown in the UI.
// Order here is the order of the trades grid on the home page.

export const TRADES = [
  { slug: 'electrician', label: 'Electrician', group: 'home' },
  { slug: 'plumber', label: 'Plumber', group: 'home' },
  { slug: 'heating-engineer', label: 'Heating engineer', group: 'home' },
  { slug: 'gas-fitter', label: 'Gas fitter', group: 'home' },
  { slug: 'builder', label: 'Builder / bricklayer', group: 'build' },
  { slug: 'carpenter', label: 'Carpenter', group: 'build' },
  { slug: 'roofer', label: 'Roofer', group: 'build' },
  { slug: 'insulation', label: 'Insulation installer', group: 'build' },
  { slug: 'painter', label: 'Painter and decorator', group: 'finish' },
  { slug: 'tiler', label: 'Tiler', group: 'finish' },
  { slug: 'flooring', label: 'Flooring fitter', group: 'finish' },
  { slug: 'drywall', label: 'Drywall installer', group: 'finish' },
  { slug: 'hvac', label: 'Air conditioning / HVAC', group: 'home' },
  { slug: 'windows-doors', label: 'Windows and doors fitter', group: 'build' },
  { slug: 'glazier', label: 'Glazier', group: 'finish' },
  { slug: 'furniture', label: 'Furniture maker', group: 'finish' },
  { slug: 'landscaper', label: 'Landscaper / gardener', group: 'outdoor' },
  { slug: 'paver', label: 'Paving installer', group: 'outdoor' },
  { slug: 'welder', label: 'Welder', group: 'other' },
  { slug: 'locksmith', label: 'Locksmith', group: 'other' },
  { slug: 'cleaning', label: 'Cleaning specialist', group: 'other' },
  { slug: 'car-mechanic', label: 'Car mechanic', group: 'auto' },
  { slug: 'tyre-service', label: 'Tyre service', group: 'auto' },
  { slug: 'other', label: 'Other services', group: 'other' },
];

const BY_SLUG = new Map(TRADES.map((t) => [t.slug, t]));

export function isTrade(slug) {
  return BY_SLUG.has(slug);
}

export function tradeLabel(slug) {
  return BY_SLUG.get(slug)?.label ?? slug;
}

export const PROPERTY_TYPES = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'house', label: 'House' },
  { value: 'commercial', label: 'Shop / office' },
  { value: 'industrial', label: 'Industrial unit' },
  { value: 'land', label: 'Land / garden' },
  { value: 'other', label: 'Other' },
];

export const SIZE_BANDS = [
  { value: '15-30', label: '15 - 30 m²' },
  { value: '31-50', label: '31 - 50 m²' },
  { value: '51-100', label: '51 - 100 m²' },
  { value: '101-200', label: '101 - 200 m²' },
  { value: '201-500', label: '201 - 500 m²' },
  { value: '500+', label: 'Over 500 m²' },
];

export const URGENCY = [
  { value: 'urgent', label: 'As soon as possible' },
  { value: 'week', label: 'Within a week' },
  { value: 'month', label: 'Within a month' },
  { value: 'flexible', label: 'Flexible' },
];

export function optionLabel(list, value) {
  return list.find((o) => o.value === value)?.label ?? value;
}
