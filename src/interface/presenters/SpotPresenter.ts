/**
 * LAYER    interface/presenters
 * ROLE     Whitelists the public spot views.
 */
import type { Spot } from '../../domain/entities/Spot';

type SpotSummary = Pick<Spot, 'id' | 'name' | 'city' | 'countryCode' | 'lat' | 'lng'>;
type SpotDetail = SpotSummary & Pick<Spot, 'timezone' | 'seabed' | 'breakType'>;

export function presentSpotSummary({ id, name, city, countryCode, lat, lng }: Spot): SpotSummary {
  return { id, name, city, countryCode, lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}

export function presentSpot(spot: Spot): SpotDetail {
  return { ...presentSpotSummary(spot), timezone: spot.timezone, seabed: spot.seabed, breakType: spot.breakType };
}
