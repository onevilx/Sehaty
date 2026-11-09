import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ResourcesModule } from '../resources/resources.module';
import {
  DoctorController,
  PatientSummaryController,
} from './doctor.controller';
import { DoctorService } from './doctor.service';

@Module({
  imports: [AuthModule, ResourcesModule],
  controllers: [DoctorController, PatientSummaryController],
  providers: [DoctorService],
})
export class DoctorModule {}
