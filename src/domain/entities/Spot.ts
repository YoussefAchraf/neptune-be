/**
 * LAYER    domain/entities
 * ROLE     A surf spot and its catalog state.
 */
export type Spot = {
  id: string;
  name: string;
  city: string;
  countryCode: string;
  adminAreaCode: string;
  lat: number;
  lng: number;
  timezone: string;
  seabed: 'sand' | 'rock' | 'reef' | 'mixed' | 'unknown';
  breakType: 'beach' | 'reef' | 'point' | 'rivermouth' | 'other';
  status: 'pending' | 'verified' | 'rejected';
  submittedBy: string | null;
  verifiedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
};
