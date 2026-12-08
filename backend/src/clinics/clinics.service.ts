import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IANAZone } from 'luxon';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateClinicDto } from './dto/update-clinic.dto';

@Injectable()
export class ClinicsService {
  private readonly clinicId = 'clinic-main';
  constructor(private readonly prisma: PrismaService) {}

  async findCurrent() {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id: this.clinicId },
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        contactEmail: true,
        timezone: true,
        defaultLanguage: true,
      },
    });

    if (!clinic) {
      throw new NotFoundException('Clinic not found');
    }

    return clinic;
  }

  async updateCurrent(dto: UpdateClinicDto) {
    const hasChanges = Object.values(dto).some((value) => value !== undefined);

    if (!hasChanges) {
      throw new BadRequestException('At least one field must be provided');
    }

    if (dto.timezone !== undefined && !IANAZone.isValidZone(dto.timezone)) {
      throw new BadRequestException('Invalid clinic timezone');
    }

    await this.findCurrent();

    return this.prisma.clinic.update({
      where: { id: this.clinicId },
      data: {
        name: dto.name,
        address: dto.address,
        phone: dto.phone,
        contactEmail: dto.contactEmail,
        timezone: dto.timezone,
        defaultLanguage: dto.defaultLanguage,
      },
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        contactEmail: true,
        timezone: true,
        defaultLanguage: true,
      },
    });
  }
}
