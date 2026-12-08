import { PrismaService } from '../prisma/prisma.service';
import { ClinicsService } from './clinics.service';
import { CreateClinicMemberDto } from './dto/create-clinic-member.dto';
import { Prisma, StaffRole } from '@prisma/client';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { UpdateClinicMemberDto } from './dto/update-clinic-member.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  CLINIC_MEMBER_ACCESS_CHANGED_EVENT,
  ClinicMemberAccessChangedEvent,
} from './clinic-member.events';

@Injectable()
export class ClinicMemberService {
  private readonly logger = new Logger(ClinicMemberService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly clinicsService: ClinicsService,
    private readonly events: EventEmitter2,
  ) {}

  async listMembers() {
    const clinic = await this.clinicsService.findCurrent();

    return this.prisma.clinicMember.findMany({
      where: {
        clinicId: clinic.id,
      },
      select: {
        id: true,
        staffRole: true,
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            email: true,
          },
        },
      },
      orderBy: {
        user: {
          fullName: 'asc',
        },
      },
    });
  }

  async addMember(dto: CreateClinicMemberDto) {
    const clinic = await this.clinicsService.findCurrent();

    const roleNameMap = {
      ADMIN: 'admin',
      DOCTOR: 'doctor',
      RECEPTIONIST: 'receptionist',
    };

    try {
      const member = await this.prisma.$transaction(
        async (tx) => {
          const user = await tx.user.findUnique({
            where: { email: dto.email },
            select: { id: true },
          });
          if (!user) {
            throw new NotFoundException('User not found');
          }

          const existing = await tx.clinicMember.findUnique({
            where: {
              clinicId_userId: {
                clinicId: clinic.id,
                userId: user.id,
              },
            },
          });

          if (existing) {
            throw new ConflictException('Already a clinic member');
          }

          const role = await tx.role.findUnique({
            where: { name: roleNameMap[dto.staffRole] },
            select: { id: true },
          });

          if (!role) {
            throw new ConflictException(
              'Required application role is not configured',
            );
          }

          const member = await tx.clinicMember.create({
            data: {
              clinicId: clinic.id,
              userId: user.id,
              staffRole: dto.staffRole,
            },
            select: {
              id: true,
              staffRole: true,
              user: {
                select: {
                  id: true,
                  fullName: true,
                  avatarUrl: true,
                  email: true,
                },
              },
            },
          });

          await tx.userRole.deleteMany({
            where: {
              userId: user.id,
              role: {
                name: {
                  in: ['patient', 'doctor', 'receptionist', 'admin'],
                },
              },
            },
          });

          await tx.userRole.create({
            data: {
              userId: user.id,
              roleId: role.id,
            },
          });

          return member;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
      await this.emitAccessChangedAfterCommit({
        clinicId: clinic.id,
        userId: member.user.id,
      });

      return member;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('Membership or role already exists');
        }
        if (error.code === 'P2034') {
          throw new ConflictException(
            'Membership changed concurrently. Please retry',
          );
        }
      }
      throw error;
    }
  }

  async updateMemberRole(id: string, dto: UpdateClinicMemberDto) {
    const clinic = await this.clinicsService.findCurrent();
    const result = await this.runMemberWrite(async (tx) => {
      const member = await tx.clinicMember.findFirst({
        where: { id, clinicId: clinic.id },
        include: {
          user: {
            select: { id: true, fullName: true, avatarUrl: true, email: true },
          },
        },
      });
      if (!member) throw new NotFoundException('Clinic member not found');
      const roles = await tx.userRole.findMany({
        where: {
          userId: member.userId,
          role: {
            name: { in: ['patient', 'doctor', 'receptionist', 'admin'] },
          },
        },
        select: { role: { select: { name: true } } },
      });
      const nextRole = dto.staffRole.toLowerCase();
      const changed =
        member.staffRole !== dto.staffRole ||
        roles.length !== 1 ||
        roles[0].role.name !== nextRole;
      if (!changed)
        return {
          member: {
            id: member.id,
            staffRole: member.staffRole,
            user: member.user,
          },
          changed: false,
        };
      await this.protectFinalAdmin(
        tx,
        clinic.id,
        member.staffRole,
        dto.staffRole,
      );
      await this.syncApplicationRole(tx, member.userId, nextRole);
      const updated = await tx.clinicMember.update({
        where: { id, clinicId: clinic.id },
        data: { staffRole: dto.staffRole },
        select: {
          id: true,
          staffRole: true,
          user: {
            select: { id: true, fullName: true, avatarUrl: true, email: true },
          },
        },
      });
      return { member: updated, changed: true };
    });
    if (result.changed) {
      await this.emitAccessChangedAfterCommit({
        clinicId: clinic.id,
        userId: result.member.user.id,
      });
    }
    return result.member;
  }

  async removeMember(id: string) {
    const clinic = await this.clinicsService.findCurrent();

    const result = await this.runMemberWrite(async (tx) => {
      const member = await tx.clinicMember.findFirst({
        where: {
          id,
          clinicId: clinic.id,
        },
      });

      if (!member) {
        throw new NotFoundException('Clinic member not found');
      }

      await this.protectFinalAdmin(tx, clinic.id, member.staffRole);
      await this.syncApplicationRole(tx, member.userId, 'patient');
      await tx.clinicMember.delete({
        where: {
          id,
          clinicId: clinic.id,
        },
      });
      return {
        response: { id: member.id, removed: true },
        userId: member.userId,
      };
    });
    await this.emitAccessChangedAfterCommit({
      clinicId: clinic.id,
      userId: result.userId,
    });

    return result.response;
  }

  private async emitAccessChangedAfterCommit(
    event: ClinicMemberAccessChangedEvent,
  ) {
    try {
      await this.events.emitAsync(CLINIC_MEMBER_ACCESS_CHANGED_EVENT, event);
    } catch (error) {
      this.logger.error(
        `Membership changed but socket revocation failed for user ${event.userId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  private async runMemberWrite<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(operation, {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException('Membership or role already exists');
        }
        if (error.code === 'P2034') {
          throw new ConflictException(
            'Membership changed concurrently. Please retry',
          );
        }

        if (error.code === 'P2025') {
          throw new NotFoundException('Clinic member not found');
        }
      }
      throw error;
    }
  }

  private async syncApplicationRole(
    tx: Prisma.TransactionClient,
    userId: string,
    roleName: string,
  ) {
    const role = await tx.role.findUnique({
      where: { name: roleName },
      select: { id: true },
    });

    if (!role) {
      throw new ConflictException(
        'Required application role is not configured',
      );
    }

    await tx.userRole.deleteMany({
      where: {
        userId,
        role: {
          name: {
            in: ['patient', 'doctor', 'receptionist', 'admin'],
          },
        },
      },
    });

    await tx.userRole.create({
      data: {
        userId,
        roleId: role.id,
      },
    });
  }
  private async protectFinalAdmin(
    tx: Prisma.TransactionClient,
    clinicId: string,
    currentRole: StaffRole,
    nextRole?: StaffRole,
  ) {
    if (currentRole !== StaffRole.ADMIN || nextRole === StaffRole.ADMIN) {
      return;
    }
    const adminCount = await tx.clinicMember.count({
      where: {
        clinicId,
        staffRole: StaffRole.ADMIN,
      },
    });

    if (adminCount <= 1) {
      throw new ConflictException(
        'Cannot remove or demote the final clinic admin',
      );
    }
  }
}
