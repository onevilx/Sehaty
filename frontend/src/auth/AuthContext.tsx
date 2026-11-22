import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useRef,
  type ReactNode,
} from "react";

import type {
  AppRole,
  AuthResponse,
  AuthUser,
  LoginInput,
  Permission,
  RegisterInput,
  TwoFactorRequiredResponse,
  VerifyTwoFactorCodeInput,
} from "./types";

import {
  getCurrentUser,
  getPermissions,
  login as loginRequest,
  register as registerRequest,
  requestAccessTokenRefresh,
  ApiError,
  logout as logoutRequest,
  verifyTwoFactorLogin as verifyTwoFactorLoginRequest,
} from "./auth-api";

const ACCESS_TOKEN_KEY = "sehaty.access_token";

function readAccessToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  return window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

function saveAccessToken(token: string): void {
  window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
}

function removeAccessToken(): void {
  window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
}

async function fetchSession(accessToken: string) {
  const [user, permissionResponse] = await Promise.all([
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

  login: (input: LoginInput) => Promise<AuthUser | TwoFactorRequiredResponse>;
  verifyTwoFactorLogin: (input: VerifyTwoFactorCodeInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => Promise<void>;

  refreshAccessToken: () => Promise<string>;
  refreshUser: () => Promise<void>;
  replaceUser: (user: AuthUser) => void;

  hasRole: (...requiredRoles: AppRole[]) => boolean;

  hasPermission: (action: string, resource: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);

  const [permissions, setPermissions] = useState<Permission[]>([]);

  const [accessToken, setAccessToken] = useState<string | null>(() =>
    readAccessToken(),
  );

  const [loading, setLoading] = useState(true);

  const refreshPromiseRef = useRef<Promise<string> | null>(null);
  const accessTokenRef = useRef(accessToken);
  const userRefreshRef = useRef<{
    token: string;
    promise: Promise<void>;
  } | null>(null);

  const clearSession = useCallback(() => {
    removeAccessToken();
    accessTokenRef.current = null;
    userRefreshRef.current = null;
    setAccessToken(null);
    setUser(null);
    setPermissions([]);
  }, []);

  const replaceUser = useCallback((updatedUser: AuthUser): void => {
    setUser(updatedUser);
  }, []);

  const refreshAccessToken = useCallback((): Promise<string> => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    const refreshRequest = requestAccessTokenRefresh()
      .then((response) => {
        saveAccessToken(response.access_token);
        accessTokenRef.current = response.access_token;
        setAccessToken(response.access_token);

        return response.access_token;
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) {
          clearSession();
        }
        throw error;
      });

    const sharedRefresh = refreshRequest.finally(() => {
      if (refreshPromiseRef.current === sharedRefresh) {
        refreshPromiseRef.current = null;
      }
    });

    refreshPromiseRef.current = sharedRefresh;

    return sharedRefresh;
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function restoreSession(): Promise<void> {
      const storedToken = readAccessToken();

      try {
        let sessionToken: string;
        let session: Awaited<ReturnType<typeof fetchSession>>;

        if (storedToken) {
          try {
            session = await fetchSession(storedToken);

            sessionToken = storedToken;
          } catch (error) {
            const accessTokenExpired =
              error instanceof ApiError && error.status === 401;

            if (!accessTokenExpired) {
              throw error;
            }

            sessionToken = await refreshAccessToken();

            session = await fetchSession(sessionToken);
          }
        } else {
          sessionToken = await refreshAccessToken();

          session = await fetchSession(sessionToken);
        }

        if (!active) {
          return;
        }

        accessTokenRef.current = sessionToken;
        setAccessToken(sessionToken);
        setUser(session.user);
        setPermissions(session.permissions);
      } catch {
        if (active) {
          clearSession();
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void restoreSession();

    return () => {
      active = false;
    };
  }, [clearSession, refreshAccessToken]);

  const establishSession = useCallback(
    async (response: AuthResponse): Promise<AuthUser> => {
      saveAccessToken(response.access_token);
      accessTokenRef.current = response.access_token;
      userRefreshRef.current = null;

      try {
        const session = await fetchSession(response.access_token);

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
  ): Promise<AuthUser | TwoFactorRequiredResponse> {
    const response = await loginRequest(input);

    if ("twofa_required" in response) {
      return response;
    }

    return establishSession(response);
  }

  async function verifyTwoFactorLogin(
    input: VerifyTwoFactorCodeInput,
  ): Promise<AuthUser> {
    const response = await verifyTwoFactorLoginRequest(input);

    return establishSession(response);
  }

  async function register(input: RegisterInput): Promise<AuthUser> {
    const response = await registerRequest(input);

    return establishSession(response);
  }

  const logout = useCallback(async (): Promise<void> => {
    try {
      const activeRefresh = refreshPromiseRef.current;

      if (activeRefresh) {
        await activeRefresh.catch(() => undefined);
      }

      await logoutRequest();
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback((): Promise<void> => {
    const token = accessTokenRef.current;
    if (!token) return Promise.resolve();
    if (userRefreshRef.current?.token === token) {
      return userRefreshRef.current.promise;
    }

    const reload = async (): Promise<void> => {
      let checkedToken = token;

      try {
        let session: Awaited<ReturnType<typeof fetchSession>>;

        try {
          session = await fetchSession(checkedToken);
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 401)) {
            throw error;
          }

          // A late response from a previous session must not renew this one.
          if (accessTokenRef.current !== checkedToken) return;

          checkedToken = await refreshAccessToken();
          session = await fetchSession(checkedToken);
        }

        // Logout or a different login may have happened while these reads ran.
        if (accessTokenRef.current !== checkedToken) return;

        setAccessToken(checkedToken);
        setUser(session.user);
        setPermissions(session.permissions);
      } catch (error) {
        if (
          accessTokenRef.current === checkedToken &&
          error instanceof ApiError &&
          error.status === 401
        ) {
          clearSession();
        }
        throw error;
      }
    };

    const sharedReload = reload().finally(() => {
      if (userRefreshRef.current?.promise === sharedReload) {
        userRefreshRef.current = null;
      }
    });
    userRefreshRef.current = { token, promise: sharedReload };
    return sharedReload;
  }, [clearSession, refreshAccessToken]);

  const roles = user?.roles ?? [];

  function hasRole(...requiredRoles: AppRole[]): boolean {
    return requiredRoles.some((role) => roles.includes(role));
  }

  function hasPermission(action: string, resource: string): boolean {
    return permissions.some(
      (permission) =>
        permission.action === action && permission.resource === resource,
    );
  }

  const value: AuthContextValue = {
    user,
    roles,
    permissions,
    accessToken,
    loading,
    isAuthenticated: user !== null && accessToken !== null,
    login,
    verifyTwoFactorLogin,
    register,
    logout,
    refreshAccessToken,
    refreshUser,
    replaceUser,
    hasRole,
    hasPermission,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
