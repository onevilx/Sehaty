import { Module } from '@nestjs/common';
import { ReceptionService } from './reception.service';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ReceptionController } from './reception.controller';
import { BookingFsmService } from './booking-fsm.service';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { QueueService } from './queue.service';


@Module({
  imports: [AuthModule, PrismaModule],
  providers: [ReceptionService, BookingFsmService, ChatGateway, ChatService, QueueService],
  controllers: [ReceptionController],
})
export class ReceptionModule {}
