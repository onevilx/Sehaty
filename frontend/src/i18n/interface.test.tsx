import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryRouter, RouterProvider } from "react-router";
import i18n from "./index";
import { localizeError } from "./errors";
import { ApiError } from "../api/api-client";
import AdminUsersPage from "../app/admin/AdminUsersPage";
import AdminRolesPage from "../app/admin/AdminRolesPage";
import { InlineState } from "../components/ui/InlineState";
import { FormField } from "../components/ui/FormField";
import { SToast } from "../components/ui/SToast";

const request = vi.hoisted(() => vi.fn());
vi.mock("../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => request,
}));
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({
    user: { roles: ["admin"] },
    hasPermission: () => true,
    refreshUser: async () => undefined,
  }),
}));
beforeEach(async () => {
  vi.resetAllMocks();
  await i18n.changeLanguage("en");
});
afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

describe("Translated active screens and shared controls", () => {
  it.each(["en", "fr", "ar"])(
    "localizes session and permission errors while keeping transport errors unchanged in %s",
    async (language) => {
      await i18n.changeLanguage(language);
      const denied = new ApiError(
        "You do not have the required permissions",
        403,
      );
      expect(localizeError(denied)).toBe(
        i18n.t("interface.apiErrors.forbidden"),
      );
      expect(denied.status).toBe(403);
      expect(denied.message).toBe("You do not have the required permissions");
      expect(localizeError(new ApiError("Account no longer exists", 401))).toBe(
        i18n.t("interface.apiErrors.session"),
      );
    },
  );
  it("preserves credential and verification explanations for 401 responses", () => {
    expect(localizeError(new ApiError("Invalid email or password", 401))).toBe(
      i18n.t("interface.apiErrors.credentials"),
    );
    expect(
      localizeError(
        new ApiError("Invalid code", 401),
        "Incorrect code. Please try again.",
      ),
    ).toBe("Incorrect code. Please try again.");
  });
  it("switches the user directory from French to Arabic without another data request", async () => {
    request.mockResolvedValue({
      items: [
        {
          id: "u",
          full_name: "Example Person",
          email: "example@sehaty.test",
          roles: ["patient"],
          locale: "en",
          twofa_enabled: false,
          avatar_url: null,
          created_at: "2026-11-01T10:00:00Z",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });
    await i18n.changeLanguage("fr");
    render(<AdminUsersPage />);
    expect(
      await screen.findByRole("heading", { name: "Gestion des utilisateurs" }),
    ).toBeVisible();
    expect(
      screen.getByRole("searchbox", { name: "Rechercher des utilisateurs" }),
    ).toBeVisible();
    expect(screen.getByText("Désactivée")).toBeVisible();
    await act(() => i18n.changeLanguage("ar"));
    expect(
      screen.getByRole("heading", { name: "إدارة المستخدمين" }),
    ).toBeVisible();
    expect(
      screen.getByRole("searchbox", { name: "البحث عن المستخدمين" }),
    ).toBeVisible();
    expect(screen.getByText("غير مفعّل")).toBeVisible();
    expect(screen.getByText(/مستخدم واحد/)).toBeVisible();
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("translates permission labels without changing the assigned checkbox state", async () => {
    request.mockResolvedValue({
      roles: [{ id: "r", name: "patient", permission_ids: ["p"] }],
      permissions: [{ id: "p", resource: "profile", action: "read" }],
    });
    await i18n.changeLanguage("fr");
    render(
      <RouterProvider
        router={createMemoryRouter(
          [{ path: "/admin/roles", element: <AdminRolesPage /> }],
          { initialEntries: ["/admin/roles"] },
        )}
      />,
    );
    expect(
      await screen.findByRole("checkbox", {
        name: "Patient: Consulter Profil",
      }),
    ).toBeChecked();
    await act(() => i18n.changeLanguage("ar"));
    expect(
      screen.getByRole("checkbox", { name: "المريض: قراءة الملف الشخصي" }),
    ).toBeChecked();
    expect(request).toHaveBeenCalledTimes(1);
  });
  it.each(["en", "fr", "ar"])(
    "localizes loading/errors, required hints and dismiss labels in %s",
    async (language) => {
      await i18n.changeLanguage(language);
      render(
        <>
          <InlineState type="loading" />
          <InlineState type="error" />
          <FormField label="Example" required>
            <input />
          </FormField>
          <SToast type="info" title="Example" onDismiss={() => {}} />
        </>,
      );
      expect(screen.getByText(i18n.t("interface.loading"))).toBeVisible();
      expect(screen.getByText(i18n.t("interface.errorMessage"))).toBeVisible();
      expect(screen.getByText(i18n.t("interface.required"))).toBeVisible();
      expect(
        screen.getByRole("button", { name: i18n.t("interface.dismiss") }),
      ).toBeVisible();
      expect(localizeError(new Error("Email delivery failed"))).toBe(
        i18n.t("interface.apiErrors.delivery"),
      );
      expect(localizeError(new Error("Unrecognized internal diagnostic"))).toBe(
        i18n.t("common.requestFailed"),
      );
    },
  );
});
