import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/api-client";
import type { AppLocale } from "../../auth/types";
import i18n from "../../i18n";
import type { AdminUserDetail } from "./admin-users.types";
import AdminUserProfileEditor from "./AdminUserProfileEditor";

const mocks = vi.hoisted(() => ({ request: vi.fn(), onSaved: vi.fn() }));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));

const user: AdminUserDetail = {
  id: "user-1",
  email: "sara@example.test",
  full_name: "Sara Benali",
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  roles: ["patient"],
  created_at: "2026-11-01T10:00:00.000Z",
  connected_accounts: ["google"],
  clinic_memberships: [],
};

function Harness() {
  const [current, setCurrent] = useState(user);
  return (
    <AdminUserProfileEditor
      user={current}
      onSaved={(updated) => {
        mocks.onSaved(updated);
        setCurrent(updated);
      }}
    />
  );
}

describe("AdminUserProfileEditor", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    await i18n.changeLanguage("en");
  });
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
  });

  it("shows the saved profile, supported languages, and disabled unchanged actions", () => {
    render(<Harness />);
    expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue(
      "Sara Benali",
    );
    expect(
      screen.getByRole("combobox", { name: "Preferred language" }),
    ).toHaveValue("en");
    expect(
      screen
        .getAllByRole("option")
        .map((option) => (option as HTMLOptionElement).value),
    ).toEqual(["en", "fr", "ar"]);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(
      screen.queryByRole("textbox", { name: "Email address" }),
    ).not.toBeInTheDocument();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("submits only the trimmed changed name and adopts the server response", async () => {
    const updated = { ...user, full_name: "Sara Server" };
    mocks.request.mockResolvedValue(updated);
    render(<Harness />);
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
      target: { value: "  Sara Updated  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.onSaved).toHaveBeenCalledWith(updated));
    expect(mocks.request).toHaveBeenCalledWith("/admin/users/user-1", {
      method: "PATCH",
      body: JSON.stringify({ full_name: "Sara Updated" }),
    });
    expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue(
      "Sara Server",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "User profile updated successfully.",
    );
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it.each(["fr", "ar"] as AppLocale[])(
    "submits a locale-only update to %s without changing the interface language itself",
    async (locale) => {
      mocks.request.mockResolvedValue({ ...user, locale });
      render(<Harness />);
      fireEvent.change(
        screen.getByRole("combobox", { name: "Preferred language" }),
        { target: { value: locale } },
      );
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      await waitFor(() => expect(mocks.onSaved).toHaveBeenCalledTimes(1));
      expect(mocks.request).toHaveBeenCalledWith("/admin/users/user-1", {
        method: "PATCH",
        body: JSON.stringify({ locale }),
      });
      expect(
        screen.getByRole("combobox", { name: "Preferred language" }),
      ).toHaveValue(locale);
      expect(i18n.resolvedLanguage).toBe("en");
    },
  );

  it("submits both fields when both change", async () => {
    mocks.request.mockResolvedValue({
      ...user,
      full_name: "Sara Updated",
      locale: "fr",
    });
    render(<Harness />);
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
      target: { value: "Sara Updated" },
    });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Preferred language" }),
      { target: { value: "fr" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(mocks.onSaved).toHaveBeenCalledTimes(1));
    expect(mocks.request).toHaveBeenCalledWith("/admin/users/user-1", {
      method: "PATCH",
      body: JSON.stringify({ full_name: "Sara Updated", locale: "fr" }),
    });
  });

  it("does not submit an unchanged name surrounded by whitespace", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
      target: { value: "  Sara Benali  " },
    });
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("form", { name: "Edit user profile" }));
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it.each(["", "   ", "S", "S".repeat(101)])(
    "rejects invalid names before sending a request: %j",
    (name) => {
      render(<Harness />);
      fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
        target: { value: name },
      });
      expect(
        screen.getByText("Enter a full name between 2 and 100 characters."),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("textbox", { name: "Full name" }),
      ).toHaveAttribute("aria-invalid", "true");
      expect(
        screen.getByRole("button", { name: "Save changes" }),
      ).toBeDisabled();
      fireEvent.submit(screen.getByRole("form", { name: "Edit user profile" }));
      expect(mocks.request).not.toHaveBeenCalled();
    },
  );

  it("cancels local edits without calling the API", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
      target: { value: "Draft Name" },
    });
    fireEvent.change(
      screen.getByRole("combobox", { name: "Preferred language" }),
      { target: { value: "fr" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue(
      user.full_name,
    );
    expect(
      screen.getByRole("combobox", { name: "Preferred language" }),
    ).toHaveValue("en");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("disables controls and prevents duplicate submissions while saving", async () => {
    let complete!: (user: AdminUserDetail) => void;
    mocks.request.mockReturnValue(
      new Promise<AdminUserDetail>((resolve) => {
        complete = resolve;
      }),
    );
    render(<Harness />);
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
      target: { value: "Sara Updated" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByRole("textbox", { name: "Full name" })).toBeDisabled();
    expect(
      screen.getByRole("combobox", { name: "Preferred language" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("form", { name: "Edit user profile" }));
    expect(mocks.request).toHaveBeenCalledTimes(1);
    await act(async () => complete({ ...user, full_name: "Sara Updated" }));
    expect(mocks.onSaved).toHaveBeenCalledTimes(1);
  });

  it("reports removed permission and clears the error when the draft changes", async () => {
    mocks.request.mockRejectedValue(
      new ApiError("You do not have the required permissions", 403),
    );
    render(<Harness />);
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
      target: { value: "Sara Updated" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You do not have permission to perform this action.",
    );
    expect(mocks.onSaved).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
      target: { value: "Another Name" },
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    [new ApiError("User not found", 404), "User not found."],
    [
      new Error("Database unavailable"),
      "Unable to update this user's profile.",
    ],
  ])(
    "reports save failure without updating the parent: %s",
    async (error, message) => {
      mocks.request.mockRejectedValue(error);
      render(<Harness />);
      fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
        target: { value: "Sara Updated" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        message as string,
      );
      expect(mocks.onSaved).not.toHaveBeenCalled();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Save changes" }),
      ).toBeEnabled();
    },
  );

  it("preserves a profile draft when only the user's roles change", () => {
    const { rerender } = render(
      <AdminUserProfileEditor user={user} onSaved={mocks.onSaved} />,
    );
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), {
      target: { value: "Unsaved Name" },
    });
    rerender(
      <AdminUserProfileEditor
        user={{ ...user, roles: ["doctor"] }}
        onSaved={mocks.onSaved}
      />,
    );
    expect(screen.getByRole("textbox", { name: "Full name" })).toHaveValue(
      "Unsaved Name",
    );
  });

  it.each(["fr", "ar"])(
    "renders the profile editor in %s",
    async (language) => {
      await i18n.changeLanguage(language);
      render(<Harness />);
      expect(
        screen.getByRole("form", {
          name: i18n.t("interface.userProfileEditor.title"),
        }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("textbox", {
          name: i18n.t("account.fields.fullName"),
        }),
      ).toHaveValue(user.full_name);
      expect(
        screen.getByRole("button", {
          name: i18n.t("account.actions.saveChanges"),
        }),
      ).toBeDisabled();
    },
  );
});
