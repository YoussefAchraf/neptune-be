import { GetCurrentUserUseCase } from '../../src/use-cases/auth/queries/GetCurrentUserUseCase';
import { makeUser } from '../fixtures/makeUser';
import { InMemoryUserStore } from '../helpers/inMemoryUserStore';

describe('GetCurrentUserUseCase (query)', () => {
  it('returns the whoami view with no organization yet (task 010)', async () => {
    const store = new InMemoryUserStore();
    const user = makeUser({ email: 'ada@example.com', displayName: 'Ada', preferredSport: 'kitesurf' });
    await store.save(user);
    const view = await new GetCurrentUserUseCase(store).execute({ userId: user.id });
    expect(view).toMatchObject({ id: user.id, email: 'ada@example.com', displayName: 'Ada', preferredSport: 'kitesurf', organization: null });
    expect(view).not.toHaveProperty('passwordHash');
  });

  it('treats a deleted or disabled user as not authenticated', async () => {
    const store = new InMemoryUserStore();
    const useCase = new GetCurrentUserUseCase(store);
    await expect(useCase.execute({ userId: '00000000-0000-4000-8000-0000000000ff' })).rejects.toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });
    const user = makeUser();
    user.disable(new Date('2026-01-02T00:00:00Z'));
    await store.save(user);
    await expect(useCase.execute({ userId: user.id })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
