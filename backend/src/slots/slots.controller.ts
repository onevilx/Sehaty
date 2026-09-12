import { Body, Controller, Post, Req, Param, UseGuards } from '@nestjs/common';
import { SlotsService } from './slots.service';
import { Request } from 'express';
import { ReleaseSlotDto } from './dto/release-slot.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { BookSlotDto } from './dto/book-slot.dto';

@Controller('slots')
export class SlotsController {
  constructor(private readonly slotsService: SlotsService) {}

  @Post(':id/hold')
  @UseGuards(JwtAuthGuard)
  hold(
    @Param('id') id: string,
    @Req() request: Request & { user: JwtPayload },
  ) {
    return this.slotsService.hold(id, request.user.sub);
  }

  @Post(':id/release')
  @UseGuards(JwtAuthGuard)
  release(
    @Param('id') id: string,
    @Body() dto: ReleaseSlotDto,
    @Req() request: Request & { user: JwtPayload },
  ) {
    return this.slotsService.release(id, request.user.sub, dto.holdToken);
  }

  @Post(':id/book')
  @UseGuards(JwtAuthGuard)
  book(
    @Param('id') id: string,
    @Body() dto: BookSlotDto,
    @Req() request: Request & { user: JwtPayload },
  ) {
    return this.slotsService.book(id, request.user.sub, dto.holdToken);
  }
}
