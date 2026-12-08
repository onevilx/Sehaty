import { Navigate, Outlet, useLocation } from "react-router";

import type { ReactNode } from "react";

import { useAuth } from "./AuthContext";
import type { AppRole } from "./types";
import { useTranslation } from "react-i18next";

interface GuardChildrenProps {
  children?: ReactNode;
}

function AuthLoading() {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite">
      {t("interface.sessionLoading")}
    </div>
  );
}

export function RequireAuth({ children }: GuardChildrenProps) {
  const { loading, isAuthenticated } = useAuth();

  const location = useLocation();

  if (loading) {
    return <AuthLoading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children ?? <Outlet />;
}

interface RequireRoleProps extends GuardChildrenProps {
  role: AppRole | AppRole[];
}

export function RequireRole({ role, children }: RequireRoleProps) {
  const { loading, isAuthenticated, hasRole } = useAuth();

  const location = useLocation();

  if (loading) {
    return <AuthLoading />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const requiredRoles = Array.isArray(role) ? role : [role];

  if (!hasRole(...requiredRoles)) {
    return <Navigate to="/403" replace state={{ from: location }} />;
  }

  return children ?? <Outlet />;
}

