import { describe, expect, it } from "vitest";

import {
  canAccessRequestedPath,
  getDefaultWorkspace,
  getPostLoginDestination,
  getWorkspaceRoleForPath,
} from "./role-routing";

describe("role routing", () => {
  it.each([
    [["admin"], "/admin"],
    [["receptionist"], "/reception"],
    [["doctor"], "/doctor"],
    [["patient"], "/dashboard"],
  ])("selects the default workspace for %j", (roles, expected) => {
    expect(getDefaultWorkspace(roles)).toBe(expected);
  });

  it("keeps an allowed admin destination", () => {
    expect(
      getPostLoginDestination(["admin"], {
        from: { pathname: "/admin/users", search: "?page=2" },
      }),
    ).toBe("/admin/users?page=2");
  });

  it("replaces a patient destination for an admin", () => {
    expect(
      getPostLoginDestination(["admin"], {
        from: { pathname: "/dashboard" },
      }),
    ).toBe("/admin");
  });

  it.each(["/login", "/401", "/403", "/404", "/500"])(
    "does not restore the system route %s",
    (pathname) => {
      expect(
        getPostLoginDestination(["admin"], { from: { pathname } }),
      ).toBe("/admin");
    },
  );

  it("allows shared authenticated pages for every role", () => {
    expect(canAccessRequestedPath(["admin"], "/profile")).toBe(true);
    expect(canAccessRequestedPath(["doctor"], "/settings")).toBe(true);
    expect(canAccessRequestedPath(["patient"], "/notifications")).toBe(true);
  });

  it("uses the admin shell for an admin on shared account pages", () => {
    expect(getWorkspaceRoleForPath(["admin"], "/profile")).toBe("admin");
    expect(getWorkspaceRoleForPath(["admin"], "/settings")).toBe("admin");
  });

  it("uses the requested workspace for a multi-role user", () => {
    expect(
      getWorkspaceRoleForPath(["admin", "patient"], "/appointments"),
    ).toBe("patient");
  });
});
