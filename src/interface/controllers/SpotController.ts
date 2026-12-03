/**
 * LAYER    interface/controllers
 * ROLE     Adapts validated spot reads to HTTP responses.
 */
import type { Request, Response } from 'express';
import type { GetSpotForecastUseCase } from '../../use-cases/spots/queries/GetSpotForecastUseCase';
import type { GetSpotUseCase } from '../../use-cases/spots/queries/GetSpotUseCase';
import type { ListSpotsUseCase } from '../../use-cases/spots/queries/ListSpotsUseCase';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentSpot, presentSpotSummary } from '../presenters/SpotPresenter';
import type { SpotParams, SpotsQuery } from '../validation/spotSchemas';

export class SpotController {
  constructor(private readonly listSpots: ListSpotsUseCase, private readonly getSpot: GetSpotUseCase,
    private readonly getForecast: GetSpotForecastUseCase) {}

  async list(_req: Request, res: Response): Promise<void> {
    const { bbox, q, limit = 300 } = validatedInput<SpotsQuery>(res, 'query');
    const { items, truncated } = await this.listSpots.execute(bbox ? { bounds: bbox } : { query: q ?? '' }, limit);
    res.set('Cache-Control', 'public, max-age=300').json({ items: items.map(presentSpotSummary), truncated });
  }

  async forecast(_req: Request, res: Response): Promise<void> {
    const { spotId } = validatedInput<SpotParams>(res, 'params');
    const { forecast, stale } = await this.getForecast.execute(spotId);
    res.set('Cache-Control', 'public, max-age=600').json({
      ...forecast,
      fetchedAt: forecast.fetchedAt.toISOString(),
      attribution: 'Weather data by Open-Meteo.com',
      stale,
    });
  }

  async detail(_req: Request, res: Response): Promise<void> {
    const { spotId } = validatedInput<SpotParams>(res, 'params');
    res.json({ spot: presentSpot(await this.getSpot.execute(spotId)) });
  }
}
