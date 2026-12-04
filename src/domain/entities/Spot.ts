/**
 * LAYER    domain/entities
 * ROLE     A surf spot and its catalog state.
 */
export const SPOT_SEABEDS = ['sand', 'rock', 'reef', 'mixed', 'unknown'] as const;
export const SPOT_BREAK_TYPES = ['beach', 'reef', 'point', 'rivermouth', 'other'] as const;
export const SPOT_STATUSES = ['pending', 'verified', 'rejected'] as const;

export type Spot = {
  id: string;
  name: string;
  city: string;
  countryCode: string;
  adminAreaCode: string;
  lat: number;
  lng: number;
  timezone: string;
  seabed: (typeof SPOT_SEABEDS)[number];
  breakType: (typeof SPOT_BREAK_TYPES)[number];
  status: (typeof SPOT_STATUSES)[number];
  submittedBy: string | null;
  verifiedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
};
