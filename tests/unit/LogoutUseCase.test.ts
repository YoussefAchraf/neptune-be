import { authTestKit } from '../helpers/authTestKit';

describe('LogoutUseCase (command)', () => {
  it('revokes the family of the presented token', async () => {
    const kit = authTestKit();
    await kit.addUser({ email: 'ada@example.com' });
    const { tokens } = await kit.login.execute({ email: 'ada@example.com', password: 'secret' });
    await kit.logout.execute({ refreshToken: tokens.refreshToken });
    await expect(kit.refresh.execute({ refreshToken: tokens.refreshToken })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('is idempotent: missing, unknown or already revoked tokens succeed', async () => {
    const kit = authTestKit();
    await expect(kit.logout.execute({ refreshToken: undefined })).resolves.toBeUndefined();
    await expect(kit.logout.execute({ refreshToken: 'unknown' })).resolves.toBeUndefined();
    await kit.addUser({ email: 'ada@example.com' });
    const { tokens } = await kit.login.execute({ email: 'ada@example.com', password: 'secret' });
    await kit.logout.execute({ refreshToken: tokens.refreshToken });
    await expect(kit.logout.execute({ refreshToken: tokens.refreshToken })).resolves.toBeUndefined();
  });
});
