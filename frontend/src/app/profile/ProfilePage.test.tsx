import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../api/api-client";
import { useAuth } from "../../auth/AuthContext";
import type { AuthUser } from "../../auth/types";
import ProfilePage from "./ProfilePage";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  authenticatedRequest: vi.fn(),
  replaceUser: vi.fn(),
  changeLanguage: vi.fn(),
}));

const translations: Record<string, string> = {
  "account.title": "Settings",
  "account.subtitle": "Your details, your security. Clear and comfortable.",
  "account.backToWorkspace": "Back to workspace",
  "account.navigationLabel": "Account settings",
  "account.tabs.profile": "Profile",
  "account.tabs.security": "Security",
  "account.tabs.preferences": "Preferences",
  "account.profile.title": "Personal details",
  "account.profile.description":
    "Your essential account details, kept clear and private.",
  "account.profile.accountInformation": "Account information",
  "account.profile.emailHelp": "Used to sign in.",
  "account.profile.updated": "Profile updated successfully.",
  "account.profile.updateError": "Unable to update your profile.",
  "account.preferences.title": "Preferences",
  "account.preferences.description":
    "Choose how Sehaty looks and speaks to you.",
  "account.preferences.languageTitle": "Language",
  "account.preferences.languageHelp":
    "The interface will switch to this language after you save.",
  "account.fields.fullName": "Full name",
  "account.fields.email": "Email",
  "account.fields.role": "Role",
  "account.fields.preferredLanguage": "Preferred language",
  "account.actions.editProfile": "Edit profile",
  "account.actions.saveChanges": "Save changes",
  "account.actions.saving": "Saving...",
  "account.actions.cancel": "Cancel",
  "account.avatar.changePhoto": "Change photo",
  "shell.roles.admin": "Admin",
};

vi.mock("../../auth/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.authenticatedRequest,
}));

vi.mock("react-i18next", async () => ({
  ...(await vi.importActual<typeof import("react-i18next")>("react-i18next")),
  useTranslation: () => ({
    t: (key: string, fallback?: string | { defaultValue?: string }) =>
      translations[key] ??
      (typeof fallback === "string" ? fallback : fallback?.defaultValue) ??
      key,
    i18n: {
      changeLanguage: mocks.changeLanguage,
    },
  }),
}));

const user: AuthUser = {
  id: "user-1",
  email: "admin@sehaty.test",
  full_name: "Development Admin",
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  roles: ["admin"],
  created_at: "2026-01-01T00:00:00.000Z",
};

const updatedUser: AuthUser = {
  ...user,
  full_name: "Updated Admin",
};

function renderProfile(path = "/profile") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ProfilePage />
    </MemoryRouter>,
  );
}

describe("ProfilePage", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({
      user,
      replaceUser: mocks.replaceUser,
    } as unknown as ReturnType<typeof useAuth>);
    mocks.changeLanguage.mockResolvedValue(undefined);
  });

  it("displays the authenticated user's profile in view mode", () => {
    renderProfile();

    expect(
      screen.getByRole("heading", { name: "Settings" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Development Admin").length).toBeGreaterThan(0);
    expect(screen.getAllByText("admin@sehaty.test").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Admin").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Edit profile" })).toBeEnabled();
  });

  it("disables save when edit mode has no changes", () => {
    renderProfile();
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));

    expect(screen.getByLabelText("Full name")).toHaveValue("Development Admin");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("updates the profile and auth context", async () => {
    mocks.authenticatedRequest.mockResolvedValue(updatedUser);
    renderProfile();

    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "  Updated Admin  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith("/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          full_name: "Updated Admin",
          locale: "en",
        }),
      });
    });

    expect(mocks.replaceUser).toHaveBeenCalledWith(updatedUser);
    // Editing a name must not reset the language selected in the shared header.
    expect(mocks.changeLanguage).not.toHaveBeenCalled();
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Profile updated successfully.",
    );
  });

  it.each(["ar", "fr"] as const)(
    "updates the preferred language to %s from the Preferences tab",
    async (locale) => {
      const localizedUser = { ...user, locale };
      mocks.authenticatedRequest.mockResolvedValue(localizedUser);
      renderProfile("/profile?section=preferences");

      fireEvent.change(screen.getByLabelText("Preferred language"), {
        target: { value: locale },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => {
        expect(mocks.authenticatedRequest).toHaveBeenCalledWith("/users/me", {
          method: "PATCH",
          body: JSON.stringify({
            full_name: "Development Admin",
            locale,
          }),
        });
      });

      expect(mocks.replaceUser).toHaveBeenCalledWith(localizedUser);
      expect(mocks.changeLanguage).toHaveBeenCalledWith(locale);
    },
  );

  it("shows a loading state and disables the field while saving", async () => {
    let resolveRequest!: (value: AuthUser) => void;
    const pendingRequest = new Promise<AuthUser>((resolve) => {
      resolveRequest = resolve;
    });
    mocks.authenticatedRequest.mockReturnValue(pendingRequest);
    renderProfile();

    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Updated Admin" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    expect(screen.getByLabelText("Full name")).toBeDisabled();

    await act(async () => {
      resolveRequest(updatedUser);
      await pendingRequest;
    });
  });

  it("prevents saving a full name shorter than two characters", () => {
    renderProfile();
    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "A" },
    });

    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(mocks.authenticatedRequest).not.toHaveBeenCalled();
  });

  it("displays backend validation errors", async () => {
    mocks.authenticatedRequest.mockRejectedValue(
      new ApiError("Full name is invalid", 400),
    );
    renderProfile();

    fireEvent.click(screen.getByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Another Admin" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Full name is invalid",
    );
    expect(mocks.replaceUser).not.toHaveBeenCalled();
    expect(mocks.changeLanguage).not.toHaveBeenCalled();
  });

  it("renders nothing when there is no authenticated user", () => {
    mocks.useAuth.mockReturnValue({
      user: null,
      replaceUser: mocks.replaceUser,
    } as unknown as ReturnType<typeof useAuth>);

    const { container } = renderProfile();
    expect(container).toBeEmptyDOMElement();
  });
});
