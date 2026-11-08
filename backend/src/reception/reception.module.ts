import { Module } from '@nestjs/common';
import { ReceptionService } from './reception.service';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ReceptionController } from './reception.controller';
import { BookingFsmService } from './booking-fsm.service';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { QueueService } from './queue.service';
import { QueueController } from './queue.controller';
import { ResourcesModule } from '../resources/resources.module';
import { PatientQueueController } from './patient-queue.controller';

@Module({
  imports: [AuthModule, PrismaModule, ResourcesModule],
  providers: [
    ReceptionService,
    BookingFsmService,
    ChatGateway,
    ChatService,
    QueueService,
  ],
  controllers: [ReceptionController, QueueController, PatientQueueController],

})
export class ReceptionModule {}
