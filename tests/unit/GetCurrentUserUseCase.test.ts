import { GetCurrentUserUseCase } from '../../src/use-cases/auth/queries/GetCurrentUserUseCase';
import { makeUser } from '../fixtures/makeUser';
import { InMemoryUserStore } from '../helpers/inMemoryUserStore';
import { noMemberships } from '../helpers/testDoubles';

describe('GetCurrentUserUseCase (query)', () => {
  it('returns the whoami view without an organization when the user has none', async () => {
    const store = new InMemoryUserStore();
    const user = makeUser({ email: 'ada@example.com', displayName: 'Ada', preferredSport: 'kitesurf' });
    await store.save(user);
    const view = await new GetCurrentUserUseCase(store, noMemberships).execute({ userId: user.id });
    expect(view).toMatchObject({ id: user.id, email: 'ada@example.com', displayName: 'Ada', preferredSport: 'kitesurf', organization: null });
    expect(view).not.toHaveProperty('passwordHash');
  });

  it('treats a deleted or disabled user as not authenticated', async () => {
    const store = new InMemoryUserStore();
    const useCase = new GetCurrentUserUseCase(store, noMemberships);
    await expect(useCase.execute({ userId: '00000000-0000-4000-8000-0000000000ff' })).rejects.toMatchObject({ code: 'UNAUTHENTICATED', status: 401 });
    const user = makeUser();
    user.disable(new Date('2026-01-02T00:00:00Z'));
    await store.save(user);
    await expect(useCase.execute({ userId: user.id })).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});
