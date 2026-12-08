import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
  Delete,
  Param,
  Patch,
} from '@nestjs/common';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ClinicMemberService } from './clinic-members.service';
import { CreateClinicMemberDto } from './dto/create-clinic-member.dto';
import { UpdateClinicMemberDto } from './dto/update-clinic-member.dto';

@Controller('clinic/members')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('admin')
export class ClinicMembersController {
  constructor(private readonly clinicMemberService: ClinicMemberService) {}

  @Get()
  @RequirePermissions({ action: 'read', resource: 'clinic_member' })
  listMembers() {
    return this.clinicMemberService.listMembers();
  }

  @Post()
  @RequirePermissions({ action: 'create', resource: 'clinic_member' })
  addMember(@Body() dto: CreateClinicMemberDto) {
    return this.clinicMemberService.addMember(dto);
  }

  @Patch(':id')
  @RequirePermissions({ action: 'update', resource: 'clinic_member' })
  updateMemberRole(
    @Param('id') id: string,
    @Body() dto: UpdateClinicMemberDto,
  ) {
    return this.clinicMemberService.updateMemberRole(id, dto);
  }

  @Delete(':id')
  @RequirePermissions({ action: 'delete', resource: 'clinic_member' })
  removeMember(@Param('id') id: string) {
    return this.clinicMemberService.removeMember(id);
  }
}
