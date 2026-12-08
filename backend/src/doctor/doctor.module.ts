import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ResourcesModule } from '../resources/resources.module';
import {
  DoctorController,
  PatientSummaryController,
} from './doctor.controller';
import { DoctorService } from './doctor.service';
import { ReceptionModule } from '../reception/reception.module';

@Module({
  imports: [AuthModule, ResourcesModule, ReceptionModule],
  controllers: [DoctorController, PatientSummaryController],
  providers: [DoctorService],
})
export class DoctorModule {}
