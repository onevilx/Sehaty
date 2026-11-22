import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { Request, Response } from 'express';
import { AnalyticsService } from './analytics.service';
import { AdminOverviewService } from './admin-overview.service';
import { AdminAnalyticsQuery } from './admin-overview.dto';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AnalyticsController {
  constructor(
    private readonly service: AnalyticsService,
    private readonly overview: AdminOverviewService,
  ) {}

  @Get('operations')
  operations(@Req() req: Request & { user: JwtPayload }) {
    return this.overview.operations(req.user.sub);
  }

  @Get('overview')
  overviewMetrics(
    @Req() req: Request & { user: JwtPayload },
    @Query() query: AdminAnalyticsQuery,
  ) {
    return this.overview.analytics(req.user.sub, query);
  }

  /** GET /analytics/summary */
  @Get('summary')
  async getSummary(@Req() req: Request & { user: JwtPayload }) {
    await this.overview.assertAccess(req.user.sub);
    return this.service.getSummary();
  }

  /** GET /analytics/export — download as JSON */
  @Get('export')
  async getExport(
    @Req() req: Request & { user: JwtPayload },
    @Query() query: AdminAnalyticsQuery,
    @Res() res: Response,
  ) {
    // Reuse the dashboard's current membership/permission checks and filters.
    const data = await this.overview.analytics(req.user.sub, query);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Sehaty-analytics.json"',
    );
    res.json(data);
  }
}
