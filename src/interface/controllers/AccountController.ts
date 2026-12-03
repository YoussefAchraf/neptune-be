/**
 * LAYER    interface/controllers
 * ROLE     Connects validated account requests to the account use cases.
 * RULES    Session tokens go in cookies. Public email requests share one response.
 */
import type { Request, Response } from 'express';
import type { ChangePasswordUseCase } from '../../use-cases/account/commands/ChangePasswordUseCase';
import type { ConfirmEmailVerificationUseCase } from '../../use-cases/account/commands/ConfirmEmailVerificationUseCase';
import type { ConfirmPasswordResetUseCase } from '../../use-cases/account/commands/ConfirmPasswordResetUseCase';
import type { RegisterUseCase } from '../../use-cases/account/commands/RegisterUseCase';
import type { RequestPasswordResetUseCase } from '../../use-cases/account/commands/RequestPasswordResetUseCase';
import type { ResendEmailVerificationUseCase } from '../../use-cases/account/commands/ResendEmailVerificationUseCase';
import type { UpdateProfileUseCase } from '../../use-cases/account/commands/UpdateProfileUseCase';
import { authenticatedUser } from '../middlewares/authenticateMiddleware';
import { validatedInput } from '../middlewares/validateRequestMiddleware';
import { presentCurrentUser } from '../presenters/CurrentUserPresenter';
import { setSessionCookies } from '../sessionCookies';
import type { IAuthCookieSettings } from '../sessionCookies';
import type { ChangePasswordBody, ConfirmPasswordResetBody, EmailRequestBody, RegisterBody, TokenBody, UpdateProfileBody } from '../validation/accountSchemas';

interface IAccountCommands {
  register: RegisterUseCase;
  resendEmailVerification: ResendEmailVerificationUseCase;
  confirmEmailVerification: ConfirmEmailVerificationUseCase;
  requestPasswordReset: RequestPasswordResetUseCase;
  confirmPasswordReset: ConfirmPasswordResetUseCase;
  updateProfile: UpdateProfileUseCase;
  changePassword: ChangePasswordUseCase;
}

const ACCEPTED = { status: 'accepted' } as const;

export class AccountController {
  constructor(private readonly commands: IAccountCommands, private readonly cookies: IAuthCookieSettings) {}

  async register(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<RegisterBody>(res, 'body');
    await this.commands.register.execute(body);
    res.status(202).json(ACCEPTED);
  }

  async resendEmailVerification(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<EmailRequestBody>(res, 'body');
    await this.commands.resendEmailVerification.execute(body);
    res.status(202).json(ACCEPTED);
  }

  async confirmEmailVerification(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<TokenBody>(res, 'body');
    const { user, tokens } = await this.commands.confirmEmailVerification.execute(body);
    setSessionCookies(res, tokens, this.cookies);
    res.status(200).json(presentCurrentUser(user));
  }

  async requestPasswordReset(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<EmailRequestBody>(res, 'body');
    await this.commands.requestPasswordReset.execute(body);
    res.status(202).json(ACCEPTED);
  }

  async confirmPasswordReset(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<ConfirmPasswordResetBody>(res, 'body');
    await this.commands.confirmPasswordReset.execute(body);
    res.status(204).end();
  }

  async updateProfile(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<UpdateProfileBody>(res, 'body');
    const { userId } = authenticatedUser(res);
    const user = await this.commands.updateProfile.execute({ userId, changes: body });
    res.status(200).json(presentCurrentUser(user));
  }

  async changePassword(_req: Request, res: Response): Promise<void> {
    const body = validatedInput<ChangePasswordBody>(res, 'body');
    const { userId } = authenticatedUser(res);
    const tokens = await this.commands.changePassword.execute({ userId, ...body });
    setSessionCookies(res, tokens, this.cookies);
    res.status(204).end();
  }
}
