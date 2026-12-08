export interface AdminPermission {
  id: string;
  action: string;
  resource: string;
}

export interface AdminRole {
  id: string;
  name: string;
  permissions: AdminPermission[];
  permission_ids: string[];
}

export interface AdminRolesResponse {
  roles: AdminRole[];
  permissions: AdminPermission[];
}

