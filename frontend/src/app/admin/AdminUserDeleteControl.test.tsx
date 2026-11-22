import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/api-client";
import i18n from "../../i18n";
import type { AdminUserDetail } from "./admin-users.types";
import AdminUserDeleteControl from "./AdminUserDeleteControl";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  onDeleted: vi.fn(),
  allowed: true,
  actorId: "admin-actor",
  signedIn: true,
}));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: mocks.signedIn ? { id: mocks.actorId } : null,
    hasPermission: (action: string, resource: string) =>
      mocks.allowed && action === "delete" && resource === "user",
  }),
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
  connected_accounts: [],
  clinic_memberships: [],
};
const renderControl = () =>
  render(<AdminUserDeleteControl user={user} onDeleted={mocks.onDeleted} />);
async function openDialog() {
  fireEvent.click(
    screen.getByRole("button", {
      name: i18n.t("interface.userDeletion.trigger"),
    }),
  );
  return screen.findByRole("alertdialog");
}

describe("AdminUserDeleteControl", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    await i18n.changeLanguage("en");
    mocks.allowed = true;
    mocks.signedIn = true;
    mocks.actorId = "admin-actor";
    mocks.request.mockResolvedValue(undefined);
  });
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
  });

  it("requires confirmation naming the exact account and focuses Cancel", async () => {
    renderControl();
    const dialog = await openDialog();
    expect(dialog).toHaveAccessibleName("Delete this account?");
    expect(dialog).toHaveTextContent(user.full_name);
    expect(dialog).toHaveTextContent(user.email);
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Cancel" }),
      ).toHaveFocus(),
    );
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("cancels without sending a deletion and returns focus to the trigger", async () => {
    renderControl();
    const dialog = await openDialog();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Delete account" }),
      ).toHaveFocus(),
    );
    expect(mocks.request).not.toHaveBeenCalled();
    expect(mocks.onDeleted).not.toHaveBeenCalled();
  });

  it("sends DELETE only after confirmation and reports the deleted target after an empty response", async () => {
    renderControl();
    const dialog = await openDialog();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    );
    await waitFor(() => expect(mocks.onDeleted).toHaveBeenCalledWith(user.id));
    expect(mocks.request).toHaveBeenCalledWith("/admin/users/user-1", {
      method: "DELETE",
    });
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it.each(["missing permission", "own account", "signed out"])(
    "hides deletion for %s",
    (reason) => {
      if (reason === "missing permission") mocks.allowed = false;
      if (reason === "own account") mocks.actorId = user.id;
      if (reason === "signed out") mocks.signedIn = false;
      renderControl();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(mocks.request).not.toHaveBeenCalled();
    },
  );

  it("removes an open confirmation when permission is removed", async () => {
    const view = renderControl();
    await openDialog();
    mocks.allowed = false;
    view.rerender(
      <AdminUserDeleteControl user={user} onDeleted={mocks.onDeleted} />,
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete account" }),
    ).not.toBeInTheDocument();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("prevents duplicate confirmations and closing the dialog while a request is pending", async () => {
    let complete!: () => void;
    mocks.request.mockReturnValue(
      new Promise<void>((resolve) => {
        complete = resolve;
      }),
    );
    renderControl();
    const dialog = await openDialog();
    const confirm = within(dialog).getByRole("button", {
      name: "Delete account",
    });
    act(() => {
      confirm.click();
      confirm.click();
    });
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(confirm).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Cancel" }),
    ).toBeDisabled();
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await act(async () => complete());
    expect(mocks.onDeleted).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      new ApiError(
        "User has linked clinic or workflow records and cannot be deleted",
        409,
      ),
      "This account is linked to clinic or workflow records and cannot be deleted.",
    ],
    [
      new ApiError("User has linked records and cannot be deleted", 409),
      "This account is linked to clinic or workflow records and cannot be deleted.",
    ],
    [
      new ApiError("Cannot delete the final application admin", 409),
      "The final application administrator cannot be deleted.",
    ],
    [
      new ApiError("User data changed concurrently. Please retry", 409),
      "Account data changed. Refresh the list and try again.",
    ],
    [
      new ApiError("You do not have the required permissions", 403),
      "You do not have permission to perform this action.",
    ],
    [new ApiError("User not found", 404), "User not found."],
    [new Error("Server unavailable"), "Unable to delete this account."],
  ])(
    "keeps failed deletions open and explains the failure: %s",
    async (error, message) => {
      mocks.request.mockRejectedValue(error);
      renderControl();
      const dialog = await openDialog();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Delete account" }),
      );
      expect(await screen.findByRole("alert")).toHaveTextContent(
        message as string,
      );
      expect(screen.getByRole("alertdialog")).toBeInTheDocument();
      expect(mocks.onDeleted).not.toHaveBeenCalled();
      expect(
        within(dialog).getByRole("button", { name: "Delete account" }),
      ).toBeEnabled();
    },
  );

  it("clears an old failure when a confirmation is reopened", async () => {
    mocks.request.mockRejectedValueOnce(
      new ApiError("Cannot delete the final application admin", 409),
    );
    renderControl();
    let dialog = await openDialog();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Delete account" }),
    );
    await screen.findByRole("alert");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    dialog = await openDialog();
    expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
    expect(mocks.onDeleted).not.toHaveBeenCalled();
  });

  it.each(["fr", "ar"])(
    "translates the confirmation and account identity in %s",
    async (language) => {
      await i18n.changeLanguage(language);
      renderControl();
      const dialog = await openDialog();
      expect(dialog).toHaveAccessibleName(
        i18n.t("interface.userDeletion.title"),
      );
      expect(dialog).toHaveTextContent(user.full_name);
      expect(dialog).toHaveTextContent(user.email);
      expect(dialog).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
      expect(
        within(dialog).getByRole("button", {
          name: i18n.t("account.actions.cancel"),
        }),
      ).toBeInTheDocument();
    },
  );
});
