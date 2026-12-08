import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppGateway } from '../gateway/app.gateway';
import { PrismaService } from '../prisma/prisma.service';

const safeUser = { id: true, fullName: true, avatarUrl: true } as const;
const profileUser = { ...safeUser, createdAt: true } as const;

const relationshipSelect = {
  id: true,
  requesterId: true,
  status: true,
  createdAt: true,
  requester: { select: safeUser },
  addressee: { select: safeUser },
} satisfies Prisma.FriendshipSelect;

type Relationship = Prisma.FriendshipGetPayload<{
  select: typeof relationshipSelect;
}>;

type CircleGateway = AppGateway & {
  getOnlineUserIds?(userIds: string[]): Promise<string[]>;
};

function participant(userId: string) {
  return { OR: [{ requesterId: userId }, { addresseeId: userId }] };
}

function pair(a: string, b: string): Prisma.FriendshipWhereInput {
  return {
    OR: [
      { requesterId: a, addresseeId: b },
      { requesterId: b, addresseeId: a },
    ],
  };
}

function safeProfile(user: {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}) {
  return { id: user.id, full_name: user.fullName, avatar_url: user.avatarUrl };
}

function relationshipResponse(row: Relationship, viewerId: string) {
  const other = row.requesterId === viewerId ? row.addressee : row.requester;
  return {
    id: row.id,
    status: row.status,
    created_at: row.createdAt,
    user: safeProfile(other),
  };
}

@Injectable()
export class CircleService {
  private readonly logger = new Logger(CircleService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AppGateway) private readonly gateway: CircleGateway,
  ) {}

  async getCircle(userId: string) {
    const rows = await this.prisma.friendship.findMany({
      where: participant(userId),
      select: relationshipSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    });
    const friends = [];
    const incoming = [];
    const outgoing = [];
    for (const row of rows) {
      const dto = relationshipResponse(row, userId);
      if (row.status === 'ACCEPTED') friends.push(dto);
      else if (row.requesterId === userId) outgoing.push(dto);
      else incoming.push(dto);
    }

    const online = await this.onlineUsers(friends.map(({ user }) => user.id));
    return {
      friends: friends.map((friend) =>
        online ? { ...friend, online: online.has(friend.user.id) } : friend,
      ),
      incoming,
      outgoing,
    };
  }

  async sendRequest(userId: string, targetId: string) {
    if (userId === targetId) {
      throw new BadRequestException('You cannot invite yourself');
    }

    let row: Relationship;
    try {
      row = await this.prisma.friendship.create({
        data: { requesterId: userId, addresseeId: targetId },
        select: relationshipSelect,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2003') {
          throw new NotFoundException('Account not found');
        }
        if (error.code === 'P2002') {
          const existing = await this.prisma.friendship.findFirst({
            where: pair(userId, targetId),
            select: relationshipSelect,
          });
          if (
            existing?.status === 'PENDING' &&
            existing.requesterId === userId
          ) {
            return {
              created: false,
              relationship: relationshipResponse(existing, userId),
            };
          }
          throw new ConflictException(
            existing?.status === 'ACCEPTED'
              ? 'Already connected'
              : 'Circle request already exists or changed',
          );
        }
      }
      throw error;
    }

    await this.publishChanged([userId, targetId]);
    return { created: true, relationship: relationshipResponse(row, userId) };
  }

  async acceptRequest(userId: string, id: string) {
    let row: Relationship;
    try {
      row = await this.prisma.friendship.update({
        where: { id, addresseeId: userId, status: 'PENDING' },
        data: { status: 'ACCEPTED' },
        select: relationshipSelect,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        const existing = await this.prisma.friendship.findFirst({
          where: { id, addresseeId: userId },
          select: { id: true },
        });
        if (existing)
          throw new ConflictException('Circle request is no longer pending');
        throw new NotFoundException('Circle request not found');
      }
      throw error;
    }

    await this.publishChanged([row.requesterId, userId]);
    return relationshipResponse(row, userId);
  }

  async deleteRelationship(userId: string, id: string) {
    let row: { requesterId: string; addresseeId: string };
    try {
      row = await this.prisma.friendship.delete({
        where: { id, ...participant(userId) },
        select: { requesterId: true, addresseeId: true },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Circle relationship not found');
      }
      throw error;
    }

    await this.publishChanged([row.requesterId, row.addresseeId]);
  }

  async getProfile(userId: string, targetId: string) {
    if (userId === targetId) {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: profileUser,
      });
      if (!user) throw new NotFoundException('Profile not found');
      return { ...safeProfile(user), member_since: user.createdAt };
    }

    const row = await this.prisma.friendship.findFirst({
      where: { status: 'ACCEPTED', ...pair(userId, targetId) },
      select: {
        requesterId: true,
        updatedAt: true,
        requester: { select: profileUser },
        addressee: { select: profileUser },
      },
    });
    if (!row) throw new NotFoundException('Profile not found');

    const user = row.requesterId === targetId ? row.requester : row.addressee;
    const online = await this.onlineUsers([targetId]);
    return {
      ...safeProfile(user),
      member_since: user.createdAt,
      connected_since: row.updatedAt,
      ...(online ? { online: online.has(targetId) } : {}),
    };
  }

  async publishChanged(userIds: string[]) {
    const results = await Promise.allSettled(
      [...new Set(userIds)].map(async (id) =>
        this.gateway.emitToUser(id, 'circle.changed', {}),
      ),
    );
    if (results.some(({ status }) => status === 'rejected')) {
      this.logger.warn(
        'Committed Circle change could not reach every participant',
      );
    }
  }

  private async onlineUsers(userIds: string[]) {
    if (!this.gateway.getOnlineUserIds || !userIds.length) return undefined;
    try {
      return new Set(await this.gateway.getOnlineUserIds(userIds));
    } catch {
      this.logger.warn('Circle presence snapshot unavailable');
      return undefined;
    }
  }
}
