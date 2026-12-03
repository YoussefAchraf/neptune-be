import { authTestKit } from '../helpers/authTestKit';

describe('LoginUseCase (command)', () => {
  it('opens a session: access token for the user, refresh token stored only as a hash', async () => {
    const kit = authTestKit();
    const user = await kit.addUser({ email: 'ada@example.com' });

    const { tokens } = await kit.login.execute({ email: '  ADA@example.com ', password: 'secret' });

    expect(kit.accessTokens.verify(tokens.accessToken)).toEqual({ userId: user.id, platformRole: 'waterman' });
    expect(tokens.csrfToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const stored = kit.refreshTokens.all();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.tokenHash).toBe(kit.secureTokens.hash(tokens.refreshToken));
    expect(stored[0]?.tokenHash).not.toBe(tokens.refreshToken);
  });

  it('answers the same INVALID_CREDENTIALS for an unknown email and a wrong password', async () => {
    const kit = authTestKit();
    await kit.addUser({ email: 'ada@example.com' });
    const expected = { code: 'INVALID_CREDENTIALS', status: 401, message: 'Invalid email or password' };
    await expect(kit.login.execute({ email: 'nobody@example.com', password: 'secret' })).rejects.toMatchObject(expected);
    await expect(kit.login.execute({ email: 'ada@example.com', password: 'wrong' })).rejects.toMatchObject(expected);
    expect(kit.refreshTokens.all()).toHaveLength(0);
  });

  it('reveals the account state only after a correct password', async () => {
    const kit = authTestKit();
    await kit.addUser({ email: 'new@example.com', verified: false });
    await kit.addUser({ email: 'off@example.com', disabled: true });
    await expect(kit.login.execute({ email: 'new@example.com', password: 'secret' })).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED', status: 403 });
    await expect(kit.login.execute({ email: 'off@example.com', password: 'secret' })).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
    await expect(kit.login.execute({ email: 'new@example.com', password: 'wrong' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });
});
