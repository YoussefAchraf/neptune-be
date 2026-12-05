import { EMAIL_TOKEN_TTL_MS } from '../../src/domain/entities/EmailToken';
import { CryptoSecureTokenGenerator } from '../../src/infrastructure/security/CryptoSecureTokenGenerator';
import { JwtAccessTokenService } from '../../src/infrastructure/security/JwtAccessTokenService';
import { ChangePasswordUseCase } from '../../src/use-cases/account/commands/ChangePasswordUseCase';
import { ConfirmEmailVerificationUseCase } from '../../src/use-cases/account/commands/ConfirmEmailVerificationUseCase';
import { ConfirmPasswordResetUseCase } from '../../src/use-cases/account/commands/ConfirmPasswordResetUseCase';
import { IssueEmailTokenUseCase } from '../../src/use-cases/account/commands/IssueEmailTokenUseCase';
import { RegisterUseCase } from '../../src/use-cases/account/commands/RegisterUseCase';
import { RequestPasswordResetUseCase } from '../../src/use-cases/account/commands/RequestPasswordResetUseCase';
import { ResendEmailVerificationUseCase } from '../../src/use-cases/account/commands/ResendEmailVerificationUseCase';
import { UpdateProfileUseCase } from '../../src/use-cases/account/commands/UpdateProfileUseCase';
import { IssueSessionUseCase } from '../../src/use-cases/auth/commands/IssueSessionUseCase';
import { makeUser } from '../fixtures/makeUser';
import { FakeAccountMailer } from '../helpers/fakeAccountMailer';
import { InMemoryEmailTokenStore } from '../helpers/inMemoryEmailTokenStore';
import { InMemoryRefreshTokenStore } from '../helpers/inMemoryRefreshTokenStore';
import { InMemoryUserStore } from '../helpers/inMemoryUserStore';
import { FixedClock, SequenceIds, fakeHasher, noMemberships, silentLogger } from '../helpers/testDoubles';

const PASSWORD = 'long-enough-pass';

function kit() {
  const users = new InMemoryUserStore();
  const emailTokens = new InMemoryEmailTokenStore();
  const refreshTokens = new InMemoryRefreshTokenStore();
  const mailer = new FakeAccountMailer();
  const clock = new FixedClock();
  const ids = new SequenceIds();
  const secureTokens = new CryptoSecureTokenGenerator();
  const issueEmailToken = new IssueEmailTokenUseCase(emailTokens, secureTokens, clock, ids);
  const issueSession = new IssueSessionUseCase(
    refreshTokens,
    new JwtAccessTokenService('unit-test-only-secret-0123456789abcdef', 900),
    secureTokens,
    clock,
    ids,
    30 * 24 * 60 * 60 * 1000,
  );
  return {
    users,
    emailTokens,
    refreshTokens,
    mailer,
    clock,
    issueSession,
    register: new RegisterUseCase(users, fakeHasher, issueEmailToken, mailer, clock, ids, silentLogger),
    resend: new ResendEmailVerificationUseCase(users, issueEmailToken, mailer, silentLogger),
    confirmEmail: new ConfirmEmailVerificationUseCase(emailTokens, users, secureTokens, issueSession, clock, silentLogger),
    requestReset: new RequestPasswordResetUseCase(users, issueEmailToken, mailer, silentLogger),
    confirmReset: new ConfirmPasswordResetUseCase(emailTokens, users, refreshTokens, secureTokens, fakeHasher, clock, silentLogger),
    updateProfile: new UpdateProfileUseCase(users, clock, noMemberships),
    changePassword: new ChangePasswordUseCase(users, refreshTokens, fakeHasher, issueSession, clock, silentLogger),
  };
}

describe('Register + email verification', () => {
  it('creates an unverified account, mails a link, and the link verifies and signs in once', async () => {
    const k = kit();
    await k.register.execute({ email: ' Ada@Example.com ', password: PASSWORD, displayName: 'Ada', locale: 'fr' });

    const user = await k.users.findByEmail('ada@example.com');
    expect(user?.isEmailVerified).toBe(false);
    const mail = k.mailer.last();
    expect(mail).toMatchObject({ kind: 'verification', to: 'ada@example.com', locale: 'fr' });
    expect(k.emailTokens.all()[0]?.tokenHash).not.toBe(mail?.token);

    const { user: view, tokens } = await k.confirmEmail.execute({ token: mail?.token ?? '' });
    expect(view.emailVerifiedAt).not.toBeNull();
    expect(tokens.refreshToken).toBeTruthy();
    await expect(k.confirmEmail.execute({ token: mail?.token ?? '' })).rejects.toMatchObject({ code: 'TOKEN_INVALID', status: 400 });
  });

  it('an existing address gets an "already registered" email and no second account', async () => {
    const k = kit();
    await k.users.save(makeUser({ email: 'ada@example.com' }));
    await expect(k.register.execute({ email: 'ada@example.com', password: PASSWORD, displayName: 'Other', locale: 'en' })).resolves.toBeUndefined();
    expect(k.mailer.sent).toEqual([{ kind: 'alreadyRegistered', to: 'ada@example.com', locale: 'en' }]);
    expect(k.emailTokens.all()).toHaveLength(0);
  });

  it('refuses a password equal to the email', async () => {
    const k = kit();
    await expect(k.register.execute({ email: 'ada@example.com', password: 'ADA@example.com', displayName: 'Ada', locale: 'en' })).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
      details: { fields: { password: 'validation.passwordWeak' } },
    });
  });

  it('rejects an expired or unknown verification token', async () => {
    const k = kit();
    await k.register.execute({ email: 'ada@example.com', password: PASSWORD, displayName: 'Ada', locale: 'en' });
    const token = k.mailer.last()?.token ?? '';
    await expect(k.confirmEmail.execute({ token: 'x'.repeat(43) })).rejects.toMatchObject({ code: 'TOKEN_INVALID' });
    k.clock.advance(EMAIL_TOKEN_TTL_MS.verify_email);
    await expect(k.confirmEmail.execute({ token })).rejects.toMatchObject({ code: 'TOKEN_INVALID' });
  });

  it('a resent link replaces the previous one; verified or unknown addresses get nothing', async () => {
    const k = kit();
    await k.register.execute({ email: 'ada@example.com', password: PASSWORD, displayName: 'Ada', locale: 'en' });
    const first = k.mailer.last()?.token ?? '';
    await k.resend.execute({ email: 'ada@example.com', locale: 'en' });
    const second = k.mailer.last()?.token ?? '';
    await expect(k.confirmEmail.execute({ token: first })).rejects.toMatchObject({ code: 'TOKEN_INVALID' });
    await k.confirmEmail.execute({ token: second });

    const sentBefore = k.mailer.sent.length;
    await k.resend.execute({ email: 'ada@example.com', locale: 'en' });
    await k.resend.execute({ email: 'nobody@example.com', locale: 'en' });
    expect(k.mailer.sent).toHaveLength(sentBefore);
  });

  it('a disabled account cannot confirm (403) and the link is used up', async () => {
    const k = kit();
    await k.register.execute({ email: 'ada@example.com', password: PASSWORD, displayName: 'Ada', locale: 'en' });
    const user = await k.users.findByEmail('ada@example.com');
    user?.disable(k.clock.now());
    if (user) await k.users.save(user);
    const token = k.mailer.last()?.token ?? '';
    await expect(k.confirmEmail.execute({ token })).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
    expect(k.refreshTokens.all()).toHaveLength(0);
    await expect(k.confirmEmail.execute({ token })).rejects.toMatchObject({ code: 'TOKEN_INVALID' });
  });
});

describe('Password reset', () => {
  it('sets the new password, verifies the email and revokes every session', async () => {
    const k = kit();
    const user = makeUser({ email: 'ada@example.com', passwordHash: 'hashed:old-password' });
    await k.users.save(user);
    await k.issueSession.execute({ userId: user.id, platformRole: 'waterman' });

    await k.requestReset.execute({ email: 'ada@example.com', locale: 'en' });
    const mail = k.mailer.last();
    expect(mail?.kind).toBe('passwordReset');
    await k.confirmReset.execute({ token: mail?.token ?? '', newPassword: 'brand-new-password' });

    const saved = await k.users.findById(user.id);
    expect(saved?.passwordHash).toBe('hashed:brand-new-password');
    expect(saved?.isEmailVerified).toBe(true);
    expect(k.refreshTokens.all().every((r) => r.revokedAt !== null)).toBe(true);
    await expect(k.confirmReset.execute({ token: mail?.token ?? '', newPassword: 'another-password' })).rejects.toMatchObject({ code: 'TOKEN_INVALID' });
  });

  it('sends nothing for an unknown address and expires after one hour', async () => {
    const k = kit();
    await k.requestReset.execute({ email: 'nobody@example.com', locale: 'en' });
    expect(k.mailer.sent).toHaveLength(0);

    await k.users.save(makeUser({ email: 'ada@example.com' }));
    await k.requestReset.execute({ email: 'ada@example.com', locale: 'en' });
    k.clock.advance(EMAIL_TOKEN_TTL_MS.reset_password);
    await expect(k.confirmReset.execute({ token: k.mailer.last()?.token ?? '', newPassword: 'brand-new-password' })).rejects.toMatchObject({ code: 'TOKEN_INVALID' });
  });

  it('a verification token cannot reset a password', async () => {
    const k = kit();
    await k.register.execute({ email: 'ada@example.com', password: PASSWORD, displayName: 'Ada', locale: 'en' });
    await expect(k.confirmReset.execute({ token: k.mailer.last()?.token ?? '', newPassword: 'brand-new-password' })).rejects.toMatchObject({ code: 'TOKEN_INVALID' });
  });
});

describe('Profile and password change', () => {
  it('updates only the given fields; null clears; invalid values are 422', async () => {
    const k = kit();
    const user = makeUser({ displayName: 'Ada', preferredSport: 'surf', homeRegion: 'Pays basque' });
    await k.users.save(user);
    const view = await k.updateProfile.execute({ userId: user.id, changes: { displayName: '  Ada L. ', homeRegion: null } });
    expect(view).toMatchObject({ displayName: 'Ada L.', preferredSport: 'surf', homeRegion: null });
    await expect(k.updateProfile.execute({ userId: user.id, changes: { displayName: '' } })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
  });

  it('changes the password with the right current one, revokes old sessions and issues a new one', async () => {
    const k = kit();
    const user = makeUser({ passwordHash: 'hashed:old-password' });
    await k.users.save(user);
    const old = await k.issueSession.execute({ userId: user.id, platformRole: 'waterman' });

    await expect(k.changePassword.execute({ userId: user.id, currentPassword: 'wrong', newPassword: 'brand-new-password' })).rejects.toMatchObject({
      details: { fields: { currentPassword: 'validation.currentPassword' } },
    });
    const fresh = await k.changePassword.execute({ userId: user.id, currentPassword: 'old-password', newPassword: 'brand-new-password' });

    const rows = k.refreshTokens.all();
    expect(rows.find((r) => r.tokenHash === new CryptoSecureTokenGenerator().hash(old.refreshToken))?.revokedAt).not.toBeNull();
    expect(rows.find((r) => r.tokenHash === new CryptoSecureTokenGenerator().hash(fresh.refreshToken))?.revokedAt).toBeNull();
    expect((await k.users.findById(user.id))?.passwordHash).toBe('hashed:brand-new-password');
  });
});
