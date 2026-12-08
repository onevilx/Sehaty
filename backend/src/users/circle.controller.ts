import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { CircleService } from './circle.service';
import { AcceptCircleRequestDto, SendCircleRequestDto } from './dto/circle.dto';

type AuthenticatedRequest = Request & { user: JwtPayload };

@Controller('users')
@UseGuards(JwtAuthGuard)
export class CircleController {
  constructor(private readonly circle: CircleService) {}

  @Get('me/circle')
  getCircle(@Req() request: AuthenticatedRequest) {
    return this.circle.getCircle(request.user.sub);
  }

  @Post('me/circle')
  async sendRequest(
    @Req() request: AuthenticatedRequest,
    @Body() dto: SendCircleRequestDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.circle.sendRequest(
      request.user.sub,
      dto.target_user_id,
    );
    response.status(result.created ? HttpStatus.CREATED : HttpStatus.OK);
    return result.relationship;
  }

  @Patch('me/circle/:id')
  acceptRequest(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() _dto: AcceptCircleRequestDto,
  ) {
    return this.circle.acceptRequest(request.user.sub, id);
  }

  @Delete('me/circle/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteRelationship(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.circle.deleteRelationship(request.user.sub, id);
  }

  @Get(':id/profile')
  getProfile(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.circle.getProfile(request.user.sub, id);
  }
}
