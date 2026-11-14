import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { ApiError } from "../../api/api-client";
import { useAuth } from "../../auth/AuthContext";
import type { AuthUser } from "../../auth/types";
import i18n from "../../i18n";
import SettingsPage from "./SettingsPage";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  authenticatedRequest: vi.fn(),
  replaceUser: vi.fn(),
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.authenticatedRequest,
}));

const user: AuthUser = {
  id: "user-1",
  email: "patient@sehaty.test",
  full_name: "Test Patient",
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  roles: ["patient"],
  created_at: "2026-01-01T00:00:00.000Z",
};

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={["/settings"]}>
      <SettingsPage />
    </MemoryRouter>,
  );
}

describe("SettingsPage two-factor authentication", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");

    mocks.useAuth.mockReturnValue({
      user,
      replaceUser: mocks.replaceUser,
    } as unknown as ReturnType<typeof useAuth>);
  });

  it("shows the current 2FA status", () => {
    renderSettings();

    expect(screen.getByText("Disabled")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Enable 2FA" }),
    ).toBeEnabled();
  });

  it("requests an enable code and displays the verification form", async () => {
    mocks.authenticatedRequest.mockResolvedValue({
      message: "Verification code sent",
      challenge_id: "challenge-1",
      expires_at: "2026-11-08T12:05:00.000Z",
    });

    renderSettings();

    fireEvent.click(
      screen.getByRole("button", { name: "Enable 2FA" }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/auth/2fa/enable",
        { method: "POST" },
      );
    });

    expect(
      await screen.findByLabelText("Six-digit verification code"),
    ).toBeInTheDocument();
  });

  it("verifies the code and updates the auth user", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce({
        message: "Verification code sent",
        challenge_id: "challenge-1",
        expires_at: "2026-11-08T12:05:00.000Z",
      })
      .mockResolvedValueOnce({
        message: "Two-factor authentication enabled",
        twofa_enabled: true,
      });

    renderSettings();

    fireEvent.click(
      screen.getByRole("button", { name: "Enable 2FA" }),
    );

    const codeInput = await screen.findByLabelText(
      "Six-digit verification code",
    );

    fireEvent.change(codeInput, {
      target: { value: "12a34-56" },
    });

    expect(codeInput).toHaveValue("123456");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Confirm enabling 2FA",
      }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenLastCalledWith(
        "/auth/2fa/enable/verify",
        {
          method: "POST",
          body: JSON.stringify({
            challenge_id: "challenge-1",
            code: "123456",
          }),
        },
      );
    });

    expect(mocks.replaceUser).toHaveBeenCalledWith({
      ...user,
      twofa_enabled: true,
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Two-factor authentication enabled",
    );
  });

  it("uses the disable endpoints when 2FA is enabled", async () => {
    mocks.useAuth.mockReturnValue({
      user: { ...user, twofa_enabled: true },
      replaceUser: mocks.replaceUser,
    } as unknown as ReturnType<typeof useAuth>);

    mocks.authenticatedRequest.mockResolvedValue({
      message: "Verification code sent",
      challenge_id: "challenge-2",
      expires_at: "2026-11-08T12:05:00.000Z",
    });

    renderSettings();

    fireEvent.click(
      screen.getByRole("button", { name: "Disable 2FA" }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/auth/2fa/disable",
        { method: "POST" },
      );
    });

    expect(
      screen.getByRole("button", {
        name: "Confirm disabling 2FA",
      }),
    ).toBeDisabled();
  });

  it("displays backend errors", async () => {
    mocks.authenticatedRequest.mockRejectedValue(
      new ApiError("Email delivery failed", 503),
    );

    renderSettings();

    fireEvent.click(
      screen.getByRole("button", { name: "Enable 2FA" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email delivery failed",
    );
    expect(mocks.replaceUser).not.toHaveBeenCalled();
  });

  it("renders nothing without an authenticated user", () => {
    mocks.useAuth.mockReturnValue({
      user: null,
      replaceUser: mocks.replaceUser,
    } as unknown as ReturnType<typeof useAuth>);

    const { container } = renderSettings();

    expect(container).toBeEmptyDOMElement();
  });
});
