import { Controller, Body, Param, Post, UseGuards, Get} from '@nestjs/common';
import {Roles} from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {RolesGuard} from '../auth/guards/roles.guard';
import {ReceptionService} from './reception.service';
import {ReviewActionDto} from './dto/review-action.dto';

@Controller('reviews')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ReceptionController {
  constructor(private readonly receptionService: ReceptionService) {}

  @Post(':id/action')
  @Roles('receptionist', 'admin')
  reviewAction(
    @Param('id') bookingId: string,
    @Body() dto: ReviewActionDto,
  ) {
    return this.receptionService.reviewAction(bookingId, dto);
  }


  @Get('next')
  @Roles('receptionist', 'admin')
  getNextBookingForReview() {
    return this.receptionService.getNextBookingForReview();
  }
}
