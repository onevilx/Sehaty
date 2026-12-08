import { Module } from '@nestjs/common';
import { ClinicsController } from './clinics.controller';
import { ClinicsService } from './clinics.service';
import { AuthModule } from '../auth/auth.module';
import { ClinicMemberService } from './clinic-members.service';
import { ClinicMembersController } from './clinic-members.controller';
@Module({
  imports: [AuthModule],
  controllers: [ClinicsController, ClinicMembersController],
  providers: [ClinicsService, ClinicMemberService],
  exports: [ClinicsService],
})
export class ClinicsModule {}
