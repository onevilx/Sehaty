import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

/** Read-only comparison for generic HTTP confirmations; domain events remain authoritative. */
@Injectable()
export class MutationStateService {
  constructor(private readonly prisma: PrismaService) {}

  async fingerprint(
    route: string,
    request: Request & { user?: { sub: string } },
  ) {
    if (route === '/booking/:id/documents') return undefined;
    const id = request.params.id as string;
    const bookingId = (request.params.bookingId ?? request.params.id) as string;
    let value: unknown;
    if (route === '/admin/users/:id') {
      // Profile changes and deletion are independent of role assignments. Only
      // compare editable fields/existence; never copy their values into a notice.
      value = await this.prisma.user.findUnique({
        where: { id },
        select: { id: true, fullName: true, locale: true },
      });
    } else if (route === '/admin/users/:id/roles') {
      value = await this.prisma.userRole.findMany({
        where: { userId: id },
        select: { roleId: true },
        orderBy: { roleId: 'asc' },
      });
    } else if (route.startsWith('/admin/roles/')) {
      value = await this.prisma.rolePermission.findMany({
        where: { roleId: id },
        select: { permissionId: true },
        orderBy: { permissionId: 'asc' },
      });
    } else if (route.startsWith('/clinic/members/')) {
      value = await this.prisma.clinicMember.findUnique({ where: { id } });
    } else if (route === '/clinic') {
      value = await this.prisma.clinic.findUnique({
        where: { id: 'clinic-main' },
      });
    } else if (route.startsWith('/resources/:id')) {
      value = await this.prisma.resource.findUnique({ where: { id } });
    } else if (route.startsWith('/schedules/:id')) {
      value = await this.prisma.schedule.findUnique({ where: { id } });
    } else if (
      route.startsWith('/users/me') ||
      route.startsWith('/auth/2fa/')
    ) {
      if (!request.user) return undefined;
      value = await this.prisma.user.findUnique({
        where: { id: request.user.sub },
        select: {
          fullName: true,
          locale: true,
          avatarUrl: true,
          twofaEnabled: true,
        },
      });
    } else if (route.includes('/documents/:docId')) {
      value = await this.prisma.document.findUnique({
        where: { id: request.params.docId as string },
      });
    } else if (route.startsWith('/doctor/consultations/')) {
      value = await this.prisma.consultation.findUnique({
        where: { bookingId },
      });
    } else if (route.startsWith('/queue/')) {
      value = await this.prisma.queueEntry.findUnique({
        where: { id: request.params.entryId as string },
      });
    } else if (route === '/reviews/:id/queue') {
      value = await this.prisma.queueEntry.findUnique({
        where: { bookingId: id },
      });
    } else if (
      route.startsWith('/booking/:id') ||
      route === '/reviews/:id/action'
    ) {
      value = await this.prisma.booking.findUnique({
        where: { id: bookingId },
        include: route.endsWith('/hold') ? { hold: true } : undefined,
      });
    } else if (route.startsWith('/slots/:id')) {
      value = await this.prisma.slot.findUnique({ where: { id } });
    } else {
      // Creation endpoints return a new entity; slot generation reports actual counts.
      return undefined;
    }
    // Write-only metadata must not turn an unchanged business action into an alert.
    const normalized = JSON.stringify(
      value,
      (key: string, entry: unknown): unknown =>
        ['updatedAt', 'createdAt', 'version', 'reviewedAt'].includes(key)
          ? undefined
          : entry,
    );
    return createHash('sha256').update(normalized).digest('hex');
  }
}
