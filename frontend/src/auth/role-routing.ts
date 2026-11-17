import type { AppRole } from "./types";

interface RequestedLocation {
  pathname?: string;
  search?: string;
  hash?: string;
}

interface LoginRouteState {
  from?: RequestedLocation;
}

const PATIENT_PATHS = [
  "/dashboard",
  "/book",
  "/appointments",
  "/visits",
  "/documents",
  "/search",
  "/queue",
  "/chat",
];

const SHARED_AUTHENTICATED_PATHS = [
  "/profile",
  "/settings",
  "/notifications",
];

function matchesPath(pathname: string, basePath: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

export function getDefaultWorkspace(roles: readonly string[]): string {
  if (roles.includes("admin")) return "/admin";
  if (roles.includes("receptionist")) return "/reception";
  if (roles.includes("doctor")) return "/doctor";
  return "/dashboard";
}

export function canAccessRequestedPath(
  roles: readonly string[],
  pathname: string,
): boolean {
  if (
    SHARED_AUTHENTICATED_PATHS.some((path) => matchesPath(pathname, path))
  ) {
    return true;
  }

  if (matchesPath(pathname, "/admin")) return roles.includes("admin");
  if (matchesPath(pathname, "/reception")) {
    return roles.includes("receptionist") || roles.includes("admin");
  }
  if (matchesPath(pathname, "/doctor")) return roles.includes("doctor");
  if (PATIENT_PATHS.some((path) => matchesPath(pathname, path))) {
    return roles.includes("patient");
  }

  return false;
}

export function getPostLoginDestination(
  roles: readonly string[],
  locationState: unknown,
): string {
  const requested = (locationState as LoginRouteState | null)?.from;

  if (
    requested?.pathname &&
    canAccessRequestedPath(roles, requested.pathname)
  ) {
    return `${requested.pathname}${requested.search ?? ""}${requested.hash ?? ""}`;
  }

  return getDefaultWorkspace(roles);
}

export function getWorkspaceRoleForPath(
  roles: readonly AppRole[],
  pathname: string,
): AppRole {
  if (matchesPath(pathname, "/admin")) return "admin";
  if (matchesPath(pathname, "/reception")) return "receptionist";
  if (matchesPath(pathname, "/doctor")) return "doctor";
  if (PATIENT_PATHS.some((path) => matchesPath(pathname, path))) {
    return "patient";
  }

  if (roles.includes("admin")) return "admin";
  if (roles.includes("receptionist")) return "receptionist";
  if (roles.includes("doctor")) return "doctor";
  return "patient";
}
