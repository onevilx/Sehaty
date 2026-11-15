import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import SystemErrorPage, {
  RouteErrorPage,
  type ErrorStatus,
} from "./SystemErrorPage";
import { RequireRole } from "../../auth/AuthGuards";

const auth = vi.hoisted(() => ({
  logout: vi.fn(),
  isAuthenticated: true,
  hasRole: vi.fn(),
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ ...auth, loading: false }),
}));
function LoginDestination() {
  const location = useLocation();
  return <p>Sign in for {location.state?.from?.pathname}</p>;
}
function view(status: ErrorStatus, retry?: () => void) {
  return createMemoryRouter(
    [
      { path: "/", element: <p>Home</p> },
      { path: "/login", element: <LoginDestination /> },
      {
        path: "/error",
        element: <SystemErrorPage status={status} onRetry={retry} />,
      },
    ],
    {
      initialEntries: [
        { pathname: "/error", state: { from: { pathname: "/admin" } } },
      ],
    },
  );
}
beforeEach(async () => {
  vi.clearAllMocks();
  auth.isAuthenticated = true;
  auth.logout.mockResolvedValue(undefined);
  auth.hasRole.mockReturnValue(false);
  await i18n.changeLanguage("en");
});
afterEach(cleanup);

describe("Full-page error recovery", () => {
  it("sends a 401 visitor to sign-in with the original destination", async () => {
    auth.isAuthenticated = false;
    render(<RouterProvider router={view(401)} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in", exact: true }),
    );
    await screen.findByText("Sign in for /admin");
    expect(auth.logout).not.toHaveBeenCalled();
  });
  it("clears a stale session before sign-in to avoid redirecting back with it", async () => {
    let release!: () => void;
    auth.logout.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const router = view(401);
    render(<RouterProvider router={router} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in", exact: true }),
    );
    expect(
      screen.getByRole("button", { name: "Opening sign-in…" }),
    ).toBeDisabled();
    expect(router.state.location.pathname).toBe("/error");
    release();
    await screen.findByText("Sign in for /admin");
    expect(auth.logout).toHaveBeenCalledOnce();
  });
  it("allows retry when stale-session cleanup fails on 401", async () => {
    auth.logout.mockRejectedValueOnce(new Error("private response"));
    render(<RouterProvider router={view(401)} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in", exact: true }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to open sign-in",
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in", exact: true }),
    );
    await screen.findByText("Sign in for /admin");
  });
  it("preserves a route that threw 401 as the sign-in destination", async () => {
    auth.isAuthenticated = false;
    const router = createMemoryRouter(
      [
        {
          path: "/protected",
          loader: () => {
            throw new Response(null, { status: 401 });
          },
          ErrorBoundary: RouteErrorPage,
        },
        { path: "/login", element: <LoginDestination /> },
      ],
      { initialEntries: ["/protected?day=today"] },
    );
    render(<RouterProvider router={router} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign in", exact: true }),
    );
    await screen.findByText("Sign in for /protected");
    expect(router.state.location.state.from.search).toBe("?day=today");
  });
  it("clears the current session before switching accounts and preserves the requested page", async () => {
    let release!: () => void;
    auth.logout.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const router = view(403);
    render(<RouterProvider router={router} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch account" }));
    expect(screen.getByRole("button", { name: "Signing out…" })).toBeDisabled();
    expect(router.state.location.pathname).toBe("/error");
    release();
    await screen.findByText("Sign in for /admin");
    expect(auth.logout).toHaveBeenCalledOnce();
  });
  it("keeps denied access visible when sign-out fails and permits retry", async () => {
    auth.logout.mockRejectedValueOnce(new Error("private server details"));
    render(<RouterProvider router={view(403)} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to sign out",
    );
    expect(screen.queryByText("private server details")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Switch account" }));
    await screen.findByText("Sign in for /admin");
  });
  it("switches anonymous visitors to sign-in without signing out", async () => {
    auth.isAuthenticated = false;
    render(<RouterProvider router={view(403)} />);
    fireEvent.click(screen.getByRole("button", { name: "Switch account" }));
    await screen.findByText("Sign in for /admin");
    expect(auth.logout).not.toHaveBeenCalled();
  });
  it("retries through the supplied recovery callback", () => {
    const retry = vi.fn();
    render(<RouterProvider router={view(500, retry)} />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
  it("handles direct unknown URLs with a home fallback for Go back", async () => {
    window.history.replaceState({ idx: 0 }, "");
    render(<RouterProvider router={view(404)} />);
    fireEvent.click(screen.getByRole("button", { name: "Go back" }));
    await screen.findByText("Home");
  });
  it("renders Arabic status and recovery copy with RTL document direction", async () => {
    await i18n.changeLanguage("ar");
    render(<RouterProvider router={view(404)} />);
    expect(
      screen.getByRole("heading", { name: "لم نعثر على هذه الصفحة." }),
    ).toBeVisible();
    expect(document.documentElement.dir).toBe("rtl");
    expect(screen.getByRole("button", { name: "الرجوع" })).toBeVisible();
  });
  it.each([401, 403, 404, 500])(
    "maps router response %i to its recovery page without exposing the response body",
    async (status) => {
      const router = createMemoryRouter([
        {
          path: "/",
          loader: () => {
            throw new Response("private response", { status });
          },
          ErrorBoundary: RouteErrorPage,
        },
      ]);
      render(<RouterProvider router={router} />);
      await screen.findByText(String(status));
      expect(screen.queryByText("private response")).toBeNull();
    },
  );
  it("uses the 500 page for unexpected rendering errors", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    function Broken() {
      throw new Error("private stack context");
    }
    try {
      const router = createMemoryRouter([
        { path: "/", Component: Broken, ErrorBoundary: RouteErrorPage },
      ]);
      render(<RouterProvider router={router} />);
      await screen.findByText("500");
      expect(screen.queryByText("private stack context")).toBeNull();
    } finally {
      spy.mockRestore();
    }
  });
  it("routes an authenticated user without the required role to 403", async () => {
    const router = createMemoryRouter(
      [
        {
          path: "/admin",
          element: (
            <RequireRole role="admin">
              <p>Private admin data</p>
            </RequireRole>
          ),
        },
        { path: "/403", element: <SystemErrorPage status={403} /> },
      ],
      { initialEntries: ["/admin"] },
    );
    render(<RouterProvider router={router} />);
    await waitFor(() => expect(router.state.location.pathname).toBe("/403"));
    expect(router.state.location.state.from.pathname).toBe("/admin");
    expect(screen.queryByText("Private admin data")).toBeNull();
  });
});
