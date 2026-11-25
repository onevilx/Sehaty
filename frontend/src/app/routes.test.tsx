import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  createMemoryRouter,
  RouterProvider,
  type RouteObject,
} from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import { router } from "./routes";

vi.mock("../auth/AuthGuards", async () => {
  const { Outlet } = await import("react-router");
  return {
    RequireAuth: ({ children }: { children?: ReactNode }) =>
      children ?? <Outlet />,
    RequireRole: () => <Outlet />,
  };
});

vi.mock("../components/layout/AppLayout", async () => {
  const { Outlet } = await import("react-router");
  return { AppLayout: () => <Outlet /> };
});

vi.mock("./reception/ReceptionLayout", async () => {
  const { Outlet } = await import("react-router");
  return { ReceptionLayout: () => <Outlet /> };
});

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("initial lazy routes", () => {
  it.each([
    ["/admin/resources", "/admin/resources"],
    ["/admin/schedules", "/admin/schedules"],
    ["/admin/organizations", "/admin/organizations"],
    ["/reception/reviews/:bookingId", "/reception/reviews/test-booking"],
  ])(
    "shows a fallback and then loads %s without warnings",
    async (path, url) => {
      let resolve!: (module: { Component: () => ReactNode }) => void;
      const pending = new Promise<{ Component: () => ReactNode }>((done) => {
        resolve = done;
      });
      function deferredRoutes(routes: RouteObject[]): RouteObject[] {
        return routes.map((route) => ({
          ...route,
          ...(route.path === path ? { lazy: () => pending } : {}),
          ...(route.children
            ? { children: deferredRoutes(route.children) }
            : {}),
        })) as RouteObject[];
      }

      const warn = vi.spyOn(console, "warn");
      const error = vi.spyOn(console, "error");
      const testRouter = createMemoryRouter(deferredRoutes(router.routes), {
        initialEntries: [url],
      });
      try {
        render(<RouterProvider router={testRouter} />);
        expect(screen.getByRole("status")).toHaveTextContent("Loading…");
        resolve({ Component: () => <h1>Loaded page</h1> });
        expect(
          await screen.findByRole("heading", { name: "Loaded page" }),
        ).toBeVisible();
        expect(screen.queryByRole("status")).toBeNull();
        expect(warn).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
      } finally {
        testRouter.dispose();
      }
    },
  );
});
