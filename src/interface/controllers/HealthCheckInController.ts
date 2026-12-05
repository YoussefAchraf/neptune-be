/**
 * LAYER    interface/controllers
 * ROLE     Health check-in HTTP adapter (task 009): consent, pending follow-ups, follow-up upsert, public feature
 *          flags and the internal daily jobs trigger. Thin: input from validated res.locals, output via presenters.
 */
import type { Request, Response } from 'express';
import { HEALTH_CONSENT_VERSION } from '../../domain/constants/health';
import type { GrantHealthConsentUseCase } from '../../use-cases/account/commands/GrantHealthConsentUseCase';
import type { WithdrawHealthConsentUseCase } from '../../use-cases/account/commands/WithdrawHealthConsentUseCase';
import type { SubmitFollowUpUseCase } from '../../use-cases/health/commands/SubmitFollowUpUseCase';
import type { ListPendingFollowUpsUseCase } from '../../use-cases/health/queries/ListPendingFollowUpsUseCase';
import type { RunDailyJobsUseCase } from '../../use-cases/jobs/commands/RunDailyJobsUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentCurrentUser } from '../presenters/CurrentUserPresenter';
import type { FollowUpBody, HealthConsentBody } from '../validation/healthSchemas';

export interface IHealthUseCases {
  grantConsent: GrantHealthConsentUseCase;
  withdrawConsent: WithdrawHealthConsentUseCase;
  listPending: ListPendingFollowUpsUseCase;
  submitFollowUp: SubmitFollowUpUseCase;
  runDailyJobs: RunDailyJobsUseCase;
}

export class HealthCheckInController {
  constructor(private readonly useCases: IHealthUseCases, private readonly features: { health: boolean }) {}

  async listFeatures(_req: Request, res: Response): Promise<void> {
    res.json({ health: this.features.health, healthConsentVersion: this.features.health ? HEALTH_CONSENT_VERSION : null });
  }

  async grantConsent(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const { consentVersion } = validatedInput<HealthConsentBody>(res, 'body');
    res.json(presentCurrentUser(await this.useCases.grantConsent.execute({ userId, consentVersion })));
  }

  async withdrawConsent(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    await this.useCases.withdrawConsent.execute({ userId });
    res.status(204).end();
  }

  async pending(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const { consented, items } = await this.useCases.listPending.execute(userId);
    res.json({
      consented,
      items: items.map((item) => ({ surfSessionId: item.surfSessionId, spotId: item.spotId, spotName: item.spotName,
        startedAt: item.startedAt.toISOString(), endedAt: item.endedAt.toISOString() })),
    });
  }

  async submit(_req: Request, res: Response): Promise<void> {
    const { userId } = authenticatedUser(res);
    const { surfSessionId } = validatedInput<{ surfSessionId: string }>(res, 'params');
    const { symptoms } = validatedInput<FollowUpBody>(res, 'body');
    const followUp = await this.useCases.submitFollowUp.execute({ userId, surfSessionId, symptoms });
    res.json({ followUp: { surfSessionId: followUp.props.surfSessionId, symptoms: followUp.props.symptoms, reportedAt: followUp.props.reportedAt.toISOString() } });
  }

  async runDailyJobs(_req: Request, res: Response): Promise<void> {
    res.json({ report: await this.useCases.runDailyJobs.execute() });
  }
}
