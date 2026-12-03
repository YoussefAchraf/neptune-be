/**
 * LAYER    use-cases/spots/queries
 * ROLE     Reads one public spot.
 */
import type { Spot } from '../../../domain/entities/Spot';
import { AppError } from '../../../domain/errors/AppError';
import type { ISpotReadRepository } from '../../../domain/interfaces/ISpotReadRepository';

export class GetSpotUseCase {
  constructor(private readonly spots: ISpotReadRepository) {}

  async execute(id: string): Promise<Spot> {
    const spot = await this.spots.findVerifiedById(id);
    if (!spot) throw AppError.notFound('Spot');
    return spot;
  }
}
