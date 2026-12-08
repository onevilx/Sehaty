import { Global, Module } from '@nestjs/common';
import { AppGateway, CirclePresenceAccess } from './app.gateway';
import { BookingUpdatesService } from './booking-updates.service';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { PrismaCirclePresenceAccess } from './circle-presence-access.service';

@Global()
@Module({
  imports: [AuthModule, PrismaModule],
  providers: [
    AppGateway,
    BookingUpdatesService,
    { provide: CirclePresenceAccess, useClass: PrismaCirclePresenceAccess },
  ],
  exports: [AppGateway, BookingUpdatesService],
})
export class GatewayModule {}
