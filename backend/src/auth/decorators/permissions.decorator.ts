import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'required_permissions';

export type PermissionAction = 'create' | 'read' | 'update' | 'delete';

export interface RequiredPermission {
  action: PermissionAction;
  resource: string;
}

export const RequirePermissions = (...permissions: RequiredPermission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
