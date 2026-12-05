/**
 * LAYER    domain/constants
 * ROLE     The official bathing season used to measure "off-season" exposure (tasks 022, 023).
 * RULES    EU Directive 2006/7/EC lets each member state set its own season (France: mid-June to mid-September in
 *          most departments). Neptune uses whole UTC calendar months June to September as one Europe-wide
 *          approximation - documented wherever a number is shown. Change it here only.
 */
export const BATHING_SEASON_FIRST_MONTH = 6;
export const BATHING_SEASON_LAST_MONTH = 9;

/** month: 1-12 (UTC). */
export function isBathingSeasonMonth(month: number): boolean {
  return month >= BATHING_SEASON_FIRST_MONTH && month <= BATHING_SEASON_LAST_MONTH;
}
