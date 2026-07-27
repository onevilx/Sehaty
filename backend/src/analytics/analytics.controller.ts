import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AnalyticsService } from './analytics.service';

@Controller('analytics')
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
    res.setHeader('Content-Disposition', 'attachment; filename="sihaty-analytics.json"');
    res.json(data);
  }
}
