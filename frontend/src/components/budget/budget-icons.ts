import { Ionicons } from '@expo/vector-icons';

import type { BudgetIcon } from '@/lib/db/budget';

export const BUDGET_ICON_OPTIONS = [
  'restaurant-outline',
  'home-outline',
  'water-outline',
  'flash-outline',
  'wifi-outline',
  'bus-outline',
  'cart-outline',
  'film-outline',
  'musical-notes-outline',
  'play-circle-outline',
  'briefcase-outline',
  'cash-outline',
  'business-outline',
  'wallet-outline',
  'trending-up-outline',
  'school-outline',
  'medkit-outline',
  'shirt-outline',
  'gift-outline',
  'airplane-outline',
  'paw-outline',
  'cafe-outline',
  'phone-portrait-outline',
  'receipt-outline',
] satisfies readonly BudgetIcon[];

function isBudgetIcon(value: string): value is BudgetIcon {
  return Object.prototype.hasOwnProperty.call(Ionicons.glyphMap, value);
}

const LEGACY_EMOJI_ICONS: Record<string, BudgetIcon> = {
  '🍽️': 'restaurant-outline',
  '🏠': 'home-outline',
  '💧': 'water-outline',
  '⚡': 'flash-outline',
  '📶': 'wifi-outline',
  '🚌': 'bus-outline',
  '🛒': 'cart-outline',
  '🎬': 'film-outline',
  '🎵': 'musical-notes-outline',
  '▶️': 'play-circle-outline',
  '💼': 'briefcase-outline',
  '💰': 'cash-outline',
  '🏛️': 'business-outline',
  '🐷': 'wallet-outline',
  '📈': 'trending-up-outline',
  '🏦': 'business-outline',
  '🎓': 'school-outline',
  '🏥': 'medkit-outline',
  '👕': 'shirt-outline',
  '🎁': 'gift-outline',
  '✈️': 'airplane-outline',
  '🐶': 'paw-outline',
  '☕': 'cafe-outline',
  '📱': 'phone-portrait-outline',
};

export function getBudgetIcon(value: string): BudgetIcon {
  if (isBudgetIcon(value)) return value;
  return LEGACY_EMOJI_ICONS[value] ?? 'wallet-outline';
}
