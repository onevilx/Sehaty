import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router";

import type { ReactNode } from "react";

import { useAuth } from "./AuthContext";
import type { AppRole } from "./types";

interface GuardChildrenProps {
  children?: ReactNode;
}

function AuthLoading() {
  return (
    <div role="status" aria-live="polite">
      Checking your session...
    </div>
  );
}

export function RequireAuth({
  children,
}: GuardChildrenProps) {
  const {
    loading,
    isAuthenticated,
  } = useAuth();

  const location = useLocation();

  if (loading) {
    return <AuthLoading />;
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  return children ?? <Outlet />;
}

interface RequireRoleProps
  extends GuardChildrenProps {
  role: AppRole | AppRole[];
  redirectTo?: string;
}

export function RequireRole({
  role,
  redirectTo = "/",
  children,
}: RequireRoleProps) {
  const {
    loading,
    isAuthenticated,
    hasRole,
  } = useAuth();

  const location = useLocation();

  if (loading) {
    return <AuthLoading />;
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  const requiredRoles = Array.isArray(role)
    ? role
    : [role];

  if (!hasRole(...requiredRoles)) {
    return (
      <Navigate
        to={redirectTo}
        replace
      />
    );
  }

  return children ?? <Outlet />;
}