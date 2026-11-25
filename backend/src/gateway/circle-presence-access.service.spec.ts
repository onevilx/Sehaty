import { PrismaCirclePresenceAccess } from './circle-presence-access.service';

describe('Prisma accepted-friend presence authorization', () => {
  const friendship = { findMany: jest.fn(), findFirst: jest.fn() };
  let access: PrismaCirclePresenceAccess;

  beforeEach(() => {
    jest.resetAllMocks();
    access = new PrismaCirclePresenceAccess({ friendship } as never);
  });

  it('looks up accepted peers in either request direction and deduplicates IDs', async () => {
    friendship.findMany.mockResolvedValue([
      { requesterId: 'alice', addresseeId: 'bob' },
      { requesterId: 'charlie', addresseeId: 'alice' },
      { requesterId: 'alice', addresseeId: 'bob' },
    ]);
    await expect(access.findAcceptedFriendIds('alice')).resolves.toEqual([
      'bob',
      'charlie',
    ]);
    expect(friendship.findMany).toHaveBeenCalledWith({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: 'alice' }, { addresseeId: 'alice' }],
      },
      select: { requesterId: true, addresseeId: true },
    });
  });

  it('rechecks the current accepted pair without reading private profile data', async () => {
    friendship.findFirst.mockResolvedValue({ id: 'friendship' });
    await expect(access.isAcceptedFriend('alice', 'bob')).resolves.toBe(true);
    expect(friendship.findFirst).toHaveBeenCalledWith({
      where: {
        status: 'ACCEPTED',
        OR: [
          { requesterId: 'alice', addresseeId: 'bob' },
          { requesterId: 'bob', addresseeId: 'alice' },
        ],
      },
      select: { id: true },
    });
    friendship.findFirst.mockResolvedValue(null);
    await expect(access.isAcceptedFriend('alice', 'bob')).resolves.toBe(false);
  });

  it('denies self without querying the database', async () => {
    await expect(access.isAcceptedFriend('alice', 'alice')).resolves.toBe(
      false,
    );
    expect(friendship.findFirst).not.toHaveBeenCalled();
  });

  it('propagates database failure so delivery fails closed', async () => {
    friendship.findMany.mockRejectedValue(new Error('DB unavailable'));
    friendship.findFirst.mockRejectedValue(new Error('DB unavailable'));
    await expect(access.findAcceptedFriendIds('alice')).rejects.toThrow(
      'DB unavailable',
    );
    await expect(access.isAcceptedFriend('alice', 'bob')).rejects.toThrow(
      'DB unavailable',
    );
  });
});
