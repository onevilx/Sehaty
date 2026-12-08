import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { ResourcesService } from './resources.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { GetResourceSlotsQueryDto } from './dto/get-resource-slots-query.dto';
import { FindResourcesQueryDto } from './dto/find-resources-query.dto';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import type { Request } from 'express';

@Controller('resources')
export class ResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles('admin')
  @RequirePermissions({ action: 'create', resource: 'resource' })
  create(@Body() createResourceDto: CreateResourceDto) {
    return this.resourcesService.create(createResourceDto);
  }

  @Get()
  findAll(@Query() query: FindResourcesQueryDto) {
    return this.resourcesService.findAll(query);
  }

  @Get(':id/slots')
  getSlots(@Param('id') id: string, @Query() query: GetResourceSlotsQueryDto) {
    return this.resourcesService.getSlots(id, query.date);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles('doctor')
  @RequirePermissions({ action: 'read', resource: 'resource' })
  findMyResource(@Req() req: Request & { user: JwtPayload }) {
    return this.resourcesService.findDoctorResourceByUserId(req.user.sub);
  }

  @Get('me/schedule')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles('doctor')
  @RequirePermissions({ action: 'read', resource: 'schedule' })
  findMySchedule(@Req() req: Request & { user: JwtPayload }) {
    return this.resourcesService.findMySchedule(req.user.sub);
  }
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.resourcesService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles('admin')
  @RequirePermissions({ action: 'update', resource: 'resource' })
  update(
    @Param('id') id: string,
    @Body() updateResourceDto: UpdateResourceDto,
  ) {
    return this.resourcesService.update(id, updateResourceDto);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles('admin')
  @RequirePermissions({ action: 'delete', resource: 'resource' })
  remove(@Param('id') id: string) {
    return this.resourcesService.remove(id);
  }
}
