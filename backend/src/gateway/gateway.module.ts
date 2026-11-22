import { Global, Module } from '@nestjs/common';
import { AppGateway } from './app.gateway';
import { BookingUpdatesService } from './booking-updates.service';
import { AuthModule } from '../auth/auth.module';

@Global()
@Module({
  imports: [AuthModule],
  providers: [AppGateway, BookingUpdatesService],
  exports: [AppGateway, BookingUpdatesService],
})
export class GatewayModule {}
