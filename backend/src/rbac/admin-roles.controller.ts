import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { RequirePermissions } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import { RolesService } from './roles.service';

@Controller('admin/roles')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles('admin')
export class AdminRolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions(
    { action: 'read', resource: 'role' },
    { action: 'read', resource: 'permission' },
  )
  listRoles() {
    return this.rolesService.listRoles();
  }

  @Patch(':id/permissions')
  @RequirePermissions({
    action: 'update',
    resource: 'role',
  })
  updateRolePermissions(
    @Param('id', ParseUUIDPipe) roleId: string,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    return this.rolesService.updateRolePermissions(roleId, dto);
  }
}
