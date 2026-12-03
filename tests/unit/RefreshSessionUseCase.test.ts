import { REFRESH_TTL_MS, authTestKit } from '../helpers/authTestKit';

describe('RefreshSessionUseCase (command)', () => {
  it('rotates: the old token is consumed, a new one in the same family is issued', async () => {
    const kit = authTestKit();
    await kit.addUser({ email: 'ada@example.com' });
    const first = (await kit.login.execute({ email: 'ada@example.com', password: 'secret' })).tokens;

    const second = await kit.refresh.execute({ refreshToken: first.refreshToken });

    expect(second.refreshToken).not.toBe(first.refreshToken);
    const rows = kit.refreshTokens.all();
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.familyId)).size).toBe(1);
    expect(rows.find((r) => r.tokenHash === kit.secureTokens.hash(first.refreshToken))?.rotatedAt).not.toBeNull();
  });

  it('detects reuse of a rotated token and revokes the whole family', async () => {
    const kit = authTestKit();
    await kit.addUser({ email: 'ada@example.com' });
    const first = (await kit.login.execute({ email: 'ada@example.com', password: 'secret' })).tokens;
    const second = await kit.refresh.execute({ refreshToken: first.refreshToken });

    await expect(kit.refresh.execute({ refreshToken: first.refreshToken })).rejects.toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });
    await expect(kit.refresh.execute({ refreshToken: second.refreshToken })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(kit.refreshTokens.all().every((r) => r.revokedAt !== null)).toBe(true);
  });

  it('rejects a missing, unknown or expired token with 401', async () => {
    const kit = authTestKit();
    await kit.addUser({ email: 'ada@example.com' });
    const { tokens } = await kit.login.execute({ email: 'ada@example.com', password: 'secret' });
    await expect(kit.refresh.execute({ refreshToken: undefined })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    await expect(kit.refresh.execute({ refreshToken: 'unknown' })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    kit.clock.advance(REFRESH_TTL_MS);
    await expect(kit.refresh.execute({ refreshToken: tokens.refreshToken })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('ends the session of a user disabled after sign-in', async () => {
    const kit = authTestKit();
    const user = await kit.addUser({ email: 'ada@example.com' });
    const { tokens } = await kit.login.execute({ email: 'ada@example.com', password: 'secret' });
    user.disable(kit.clock.now());
    await kit.users.save(user);
    await expect(kit.refresh.execute({ refreshToken: tokens.refreshToken })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(kit.refreshTokens.all().every((r) => r.revokedAt !== null)).toBe(true);
  });
});
