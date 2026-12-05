/**
 * LAYER    domain/entities
 * ROLE     One symptom report about one surf session (task 009, GDPR Art. 9 special-category data).
 * RULES    symptoms: non-empty, distinct, known values, `none` alone. The report window (12 h - 7 days after the
 *          session ended) and the consent are checked by the use case, which knows the session and the user.
 *          No I/O, no clock: time is passed in.
 */
import { HEALTH_SYMPTOMS } from '../constants/health';
import type { HealthSymptom } from '../constants/health';
import { AppError } from '../errors/AppError';

export interface IHealthFollowUpProps {
  id: string;
  surfSessionId: string;
  userId: string;
  symptoms: HealthSymptom[];
  reportedAt: Date;
}

export class HealthFollowUp {
  private constructor(readonly props: IHealthFollowUpProps) {}

  static create(input: IHealthFollowUpProps): HealthFollowUp {
    const symptoms = [...new Set(input.symptoms)];
    const valid = symptoms.length > 0
      && symptoms.every((symptom) => (HEALTH_SYMPTOMS as readonly string[]).includes(symptom))
      && (!symptoms.includes('none') || symptoms.length === 1);
    if (!valid || symptoms.length !== input.symptoms.length) throw AppError.validation({ symptoms: 'validation.symptoms' });
    return new HealthFollowUp({ ...input, symptoms });
  }

  static fromPersistence(props: IHealthFollowUpProps): HealthFollowUp {
    return new HealthFollowUp({ ...props, symptoms: [...props.symptoms] });
  }
}
