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
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { ClinicMemberService } from './clinic-members.service';
import { CreateClinicMemberDto } from './dto/create-clinic-member.dto';
import { UpdateClinicMemberDto } from './dto/update-clinic-member.dto';

@Controller('clinic/members')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class ClinicMembersController {
  constructor(private readonly clinicMemberService: ClinicMemberService) {}

  @Get()
  listMembers() {
    return this.clinicMemberService.listMembers();
  }

  @Post()
  addMember(@Body() dto: CreateClinicMemberDto) {
    return this.clinicMemberService.addMember(dto);
  }

  @Patch(':id')
  updateMemberRole(
    @Param('id') id: string,
    @Body() dto: UpdateClinicMemberDto,
  ) {
    return this.clinicMemberService.updateMemberRole(id, dto);
  }

  @Delete(':id')
  removeMember(@Param('id') id: string) {
    return this.clinicMemberService.removeMember(id);
  }
}
