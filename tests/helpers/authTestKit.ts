/**
 * TEST HELPER  Builds the auth use cases over in-memory stores and the real pure adapters (JWT, token
 * generator), with a fixed clock - one place so every auth unit test wires them identically.
 */
import { InMemoryRefreshTokenStore } from './inMemoryRefreshTokenStore';
import { InMemoryUserStore } from './inMemoryUserStore';
import { FixedClock, SequenceIds, fakeHasher, noMemberships, silentLogger } from './testDoubles';
import type { User } from '../../src/domain/entities/User';
import { CryptoSecureTokenGenerator } from '../../src/infrastructure/security/CryptoSecureTokenGenerator';
import { JwtAccessTokenService } from '../../src/infrastructure/security/JwtAccessTokenService';
import { IssueSessionUseCase } from '../../src/use-cases/auth/commands/IssueSessionUseCase';
import { LoginUseCase } from '../../src/use-cases/auth/commands/LoginUseCase';
import { LogoutUseCase } from '../../src/use-cases/auth/commands/LogoutUseCase';
import { RefreshSessionUseCase } from '../../src/use-cases/auth/commands/RefreshSessionUseCase';
import { makeUser } from '../fixtures/makeUser';

export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface IAuthTestKit {
  users: InMemoryUserStore;
  refreshTokens: InMemoryRefreshTokenStore;
  clock: FixedClock;
  accessTokens: JwtAccessTokenService;
  secureTokens: CryptoSecureTokenGenerator;
  login: LoginUseCase;
  refresh: RefreshSessionUseCase;
  logout: LogoutUseCase;
  /** Saves a user whose password is "secret" (fakeHasher), verified unless told otherwise. */
  addUser: (overrides?: { email?: string; verified?: boolean; disabled?: boolean }) => Promise<User>;
}

export function authTestKit(): IAuthTestKit {
  const users = new InMemoryUserStore();
  const refreshTokens = new InMemoryRefreshTokenStore();
  const clock = new FixedClock();
  const accessTokens = new JwtAccessTokenService('unit-test-only-secret-0123456789abcdef', 900);
  const secureTokens = new CryptoSecureTokenGenerator();
  const issue = new IssueSessionUseCase(refreshTokens, accessTokens, secureTokens, clock, new SequenceIds(), REFRESH_TTL_MS);
  return {
    users,
    refreshTokens,
    clock,
    accessTokens,
    secureTokens,
    login: new LoginUseCase(users, fakeHasher, issue, silentLogger, noMemberships),
    refresh: new RefreshSessionUseCase(refreshTokens, users, secureTokens, issue, clock, silentLogger),
    logout: new LogoutUseCase(refreshTokens, secureTokens, clock, silentLogger),
    addUser: async (overrides = {}) => {
      const user = makeUser({ email: overrides.email, passwordHash: 'hashed:secret' });
      if (overrides.verified !== false) user.markEmailVerified(clock.now());
      if (overrides.disabled) user.disable(clock.now());
      await users.save(user);
      return user;
    },
  };
}
