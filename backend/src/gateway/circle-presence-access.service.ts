import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CirclePresenceAccess } from './app.gateway';

@Injectable()
export class PrismaCirclePresenceAccess extends CirclePresenceAccess {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async findAcceptedFriendIds(userId: string): Promise<string[]> {
    const friendships = await this.prisma.friendship.findMany({
      where: {
        status: 'ACCEPTED',
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      select: { requesterId: true, addresseeId: true },
    });
    return [
      ...new Set(
        friendships.map(({ requesterId, addresseeId }) =>
          requesterId === userId ? addresseeId : requesterId,
        ),
      ),
    ];
  }

  async isAcceptedFriend(userId: string, friendId: string): Promise<boolean> {
    if (userId === friendId) return false;
    return Boolean(
      await this.prisma.friendship.findFirst({
        where: {
          status: 'ACCEPTED',
          OR: [
            { requesterId: userId, addresseeId: friendId },
            { requesterId: friendId, addresseeId: userId },
          ],
        },
        select: { id: true },
      }),
    );
  }
}
