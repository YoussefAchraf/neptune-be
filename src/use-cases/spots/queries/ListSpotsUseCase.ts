/**
 * LAYER    use-cases/spots/queries
 * ROLE     Returns a bounded verified spot list and its truncation state.
 */
import type { Spot } from '../../../domain/entities/Spot';
import type { ISpotReadRepository, SpotFilter } from '../../../domain/interfaces/ISpotReadRepository';

export class ListSpotsUseCase {
  constructor(private readonly spots: ISpotReadRepository) {}

  async execute(filter: SpotFilter, limit: number): Promise<{ items: Spot[]; truncated: boolean }> {
    const spots = await this.spots.listVerified(filter, limit + 1);
    return { items: spots.slice(0, limit), truncated: spots.length > limit };
  }
}
