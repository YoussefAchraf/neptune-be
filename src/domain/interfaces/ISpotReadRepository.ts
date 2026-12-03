/**
 * LAYER    domain/interfaces
 * ROLE     Public spot catalog reads.
 */
import type { Spot } from '../entities/Spot';

export interface ISpotBounds {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

export type SpotFilter = { bounds: ISpotBounds } | { query: string };

export interface ISpotReadRepository {
  listVerified(filter: SpotFilter, limit: number): Promise<Spot[]>;
  findVerifiedById(id: string): Promise<Spot | null>;
}
