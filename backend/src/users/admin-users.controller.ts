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
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { Roles } from '../auth/decorators/roles.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserRolesDto } from './dto/update-user-roles.dto';
import { UsersService } from './users.service';
import { UpdateMeDto } from './dto/update-me.dto';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('admin')
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions({
    action: 'read',
    resource: 'user',
  })
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.usersService.listUsers(query);
  }

  @Get(':id')
  @RequirePermissions({
    action: 'read',
    resource: 'user',
  })
  findUser(@Param('id', ParseUUIDPipe) userId: string) {
    return this.usersService.findUserById(userId);
  }

  @Patch(':id')
  @RequirePermissions({
    action: 'update',
    resource: 'user',
  })
  updateUser(
    @Param('id', ParseUUIDPipe) targetUserId: string,
    @Body() dto: UpdateMeDto,
  ) {
    return this.usersService.updateUserByAdmin(targetUserId, dto);
  }

  @Patch(':id/roles')
  @RequirePermissions(
    { action: 'update', resource: 'user' },
    { action: 'update', resource: 'role' },
  )
  updateUserRoles(
    @Param('id', ParseUUIDPipe) targetUserId: string,
    @Body() dto: UpdateUserRolesDto,
    @Req() request: Request & { user: JwtPayload },
  ) {
    return this.usersService.updateUserRoles(
      request.user.sub,
      targetUserId,
      dto,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions({
    action: 'delete',
    resource: 'user',
  })
  async deleteUser(
    @Param('id', ParseUUIDPipe) targetUserId: string,
    @Req() request: Request & { user: JwtPayload },
  ): Promise<void> {
    await this.usersService.deleteUserByAdmin(request.user.sub, targetUserId);
  }
}
