import { Module } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { AuthModule } from '../auth/auth.module';
import { AdminOverviewService } from './admin-overview.service';
import { AnalyticsUpdatesService } from './analytics-updates.service';

@Module({
  imports: [AuthModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService, AdminOverviewService, AnalyticsUpdatesService],
})
export class AnalyticsModule {}
