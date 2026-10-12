import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import type {
  AppRole,
  AuthResponse,
  AuthUser,
  LoginInput,
  Permission,
  RegisterInput,
} from "./types";

import {
  getCurrentUser,
  getPermissions,
  login as loginRequest,
  register as registerRequest,
} from "./auth-api";

const ACCESS_TOKEN_KEY = "sehaty.access_token";

function readAccessToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.sessionStorage.getItem(
    ACCESS_TOKEN_KEY,
  );
}

function saveAccessToken(token: string): void {
  window.sessionStorage.setItem(
    ACCESS_TOKEN_KEY,
    token,
  );
}

function removeAccessToken(): void {
  window.sessionStorage.removeItem(
    ACCESS_TOKEN_KEY,
  );
}

async function fetchSession(accessToken: string) {
  const [user, permissionResponse] =
    await Promise.all([
      getCurrentUser(accessToken),
      getPermissions(accessToken),
    ]);

  return {
    user,
    permissions: permissionResponse.permissions,
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  roles: AppRole[];
  permissions: Permission[];
  accessToken: string | null;

  loading: boolean;
  isAuthenticated: boolean;

  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => void;

  refreshUser: () => Promise<void>;

  hasRole: (...requiredRoles: AppRole[]) => boolean;

  hasPermission: (
    action: string,
    resource: string,
  ) => boolean;
}

const AuthContext = createContext<
  AuthContextValue | undefined
>(undefined);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] =
    useState<AuthUser | null>(null);

  const [permissions, setPermissions] =
    useState<Permission[]>([]);

  const [accessToken, setAccessToken] =
    useState<string | null>(() =>
      readAccessToken(),
    );

  const [loading, setLoading] =
    useState(true);

  const clearSession = useCallback(() => {
    removeAccessToken();
    setAccessToken(null);
    setUser(null);
    setPermissions([]);
  }, []);

  useEffect(() => {
    let active = true;
    const storedToken = readAccessToken();

    if (!storedToken) {
      setLoading(false);
      return;
    }

    fetchSession(storedToken)
      .then((session) => {
        if (!active) {
          return;
        }

        setAccessToken(storedToken);
        setUser(session.user);
        setPermissions(session.permissions);
      })
      .catch(() => {
        if (!active) {
          return;
        }

        clearSession();
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [clearSession]);

  const establishSession = useCallback(
    async (
      response: AuthResponse,
    ): Promise<AuthUser> => {
      saveAccessToken(response.access_token);

      try {
        const session = await fetchSession(
          response.access_token,
        );

        setAccessToken(response.access_token);
        setUser(session.user);
        setPermissions(session.permissions);

        return session.user;
      } catch (error) {
        clearSession();
        throw error;
      }
    },
    [clearSession],
  );

  async function login(
    input: LoginInput,
  ): Promise<AuthUser> {
    const response = await loginRequest(input);

    return establishSession(response);
  }

  async function register(
    input: RegisterInput,
  ): Promise<AuthUser> {
    const response = await registerRequest(input);

    return establishSession(response);
  }

  function logout(): void {
    clearSession();
  }

  async function refreshUser(): Promise<void> {
    if (!accessToken) {
      return;
    }

    try {
      const session = await fetchSession(
        accessToken,
      );

      setUser(session.user);
      setPermissions(session.permissions);
    } catch (error) {
      clearSession();
      throw error;
    }
  }

  const roles = user?.roles ?? [];

  function hasRole(
    ...requiredRoles: AppRole[]
  ): boolean {
    return requiredRoles.some((role) =>
      roles.includes(role),
    );
  }

  function hasPermission(
    action: string,
    resource: string,
  ): boolean {
    return permissions.some(
      (permission) =>
        permission.action === action &&
        permission.resource === resource,
    );
  }

  const value: AuthContextValue = {
    user,
    roles,
    permissions,
    accessToken,
    loading,
    isAuthenticated:
      user !== null && accessToken !== null,
    login,
    register,
    logout,
    refreshUser,
    hasRole,
    hasPermission,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider",
    );
  }

  return context;
}