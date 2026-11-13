import { Controller, Get, Res, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { Response } from 'express';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class AnalyticsController {
  constructor(private readonly service: AnalyticsService) {}

  /** GET /analytics/summary */
  @Get('summary')
  async getSummary() {
    return this.service.getSummary();
  }

  /** GET /analytics/export — download as JSON */
  @Get('export')
  async getExport(@Res() res: Response) {
    const data = await this.service.getExport();
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="Sehaty-analytics.json"',
    );
    res.json(data);
  }
}
