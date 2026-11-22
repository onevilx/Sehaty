import { Global, Module } from '@nestjs/common';
import { AppGateway } from './app.gateway';
import { BookingUpdatesService } from './booking-updates.service';

@Global()
@Module({
  providers: [AppGateway, BookingUpdatesService],
  exports: [AppGateway],
})
export class GatewayModule {}
