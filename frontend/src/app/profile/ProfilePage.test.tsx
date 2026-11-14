import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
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
import ProfilePage from "./ProfilePage";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  authenticatedRequest: vi.fn(),
  replaceUser: vi.fn(),
  changeLanguage: vi.fn(),
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () =>
    mocks.authenticatedRequest,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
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
  locale: "ar",
};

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

  it("displays the authenticated user's profile", () => {
    render(<ProfilePage />);

    expect(
      screen.getByRole("heading", { name: "Profile" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toHaveValue(
      "Development Admin",
    );
    expect(screen.getByLabelText("Email")).toHaveValue(
      "admin@sehaty.test",
    );
    expect(screen.getByLabelText("Email")).toHaveAttribute(
      "readonly",
    );
    expect(screen.getByText("admin")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Preferred language"),
    ).toHaveValue("en");
  });

  it("disables save when the profile has not changed", () => {
    render(<ProfilePage />);

    expect(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    ).toBeDisabled();
  });

  it("updates the profile, auth context, and interface language", async () => {
    mocks.authenticatedRequest.mockResolvedValue(updatedUser);

    render(<ProfilePage />);

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "  Updated Admin  " },
    });
    fireEvent.change(
      screen.getByLabelText("Preferred language"),
      {
        target: { value: "ar" },
      },
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/users/me",
        {
          method: "PATCH",
          body: JSON.stringify({
            full_name: "Updated Admin",
            locale: "ar",
          }),
        },
      );
    });

    expect(mocks.replaceUser).toHaveBeenCalledWith(updatedUser);
    expect(mocks.changeLanguage).toHaveBeenCalledWith("ar");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Profile updated successfully.",
    );
  });

  it("shows a loading state and disables fields while saving", async () => {
    let resolveRequest!: (value: AuthUser) => void;
    const pendingRequest = new Promise<AuthUser>((resolve) => {
      resolveRequest = resolve;
    });

    mocks.authenticatedRequest.mockReturnValue(pendingRequest);

    render(<ProfilePage />);

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Updated Admin" },
    });
    fireEvent.click(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    );

    expect(
      screen.getByRole("button", { name: "Saving..." }),
    ).toBeDisabled();
    expect(screen.getByLabelText("Full name")).toBeDisabled();
    expect(
      screen.getByLabelText("Preferred language"),
    ).toBeDisabled();

    await act(async () => {
      resolveRequest(updatedUser);
      await pendingRequest;
    });
  });

  it("prevents saving a full name shorter than two characters", () => {
    render(<ProfilePage />);

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "A" },
    });

    expect(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    ).toBeDisabled();
    expect(mocks.authenticatedRequest).not.toHaveBeenCalled();
  });

  it("displays backend validation errors", async () => {
    mocks.authenticatedRequest.mockRejectedValue(
      new ApiError("Full name is invalid", 400),
    );

    render(<ProfilePage />);

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Another Admin" },
    });
    fireEvent.click(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Full name is invalid",
    );
    expect(mocks.replaceUser).not.toHaveBeenCalled();
    expect(mocks.changeLanguage).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", {
        name: "Save changes",
      }),
    ).toBeEnabled();
  });

  it("renders nothing when there is no authenticated user", () => {
    mocks.useAuth.mockReturnValue({
      user: null,
      replaceUser: mocks.replaceUser,
    } as unknown as ReturnType<typeof useAuth>);

    const { container } = render(<ProfilePage />);

    expect(container).toBeEmptyDOMElement();
  });
});
