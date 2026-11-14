import {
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
import i18n from "../../i18n";
import ProfileAvatarSection from "./ProfileAvatarSection";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  authenticatedRequest: vi.fn(),
  replaceUser: vi.fn(),
  createObjectURL: vi.fn(() => "blob:avatar-preview"),
  revokeObjectURL: vi.fn(),
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () =>
    mocks.authenticatedRequest,
}));

const user: AuthUser = {
  id: "user-1",
  email: "patient@sehaty.test",
  full_name: "Sara Benali",
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  roles: ["patient"],
  created_at: "2026-01-01T00:00:00.000Z",
};

describe("ProfileAvatarSection", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");

    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: mocks.createObjectURL,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: mocks.revokeObjectURL,
    });

    mocks.useAuth.mockReturnValue({
      user,
      replaceUser: mocks.replaceUser,
    } as unknown as ReturnType<typeof useAuth>);
  });

  afterEach(() => {
    cleanup();
  });

  it("shows initials when the user has no saved avatar", () => {
    render(<ProfileAvatarSection />);

    expect(screen.getByText("SB")).toBeInTheDocument();
    expect(
      screen.getByLabelText("Choose a new picture"),
    ).toBeInTheDocument();
  });

  it("shows a preview after selecting a valid image", async () => {
    render(<ProfileAvatarSection />);

    const file = new File(["image-bytes"], "avatar.png", {
      type: "image/png",
    });

    fireEvent.change(
      screen.getByLabelText("Choose a new picture"),
      {
        target: { files: [file] },
      },
    );

    expect(await screen.findByRole("img")).toHaveAttribute(
      "src",
      "blob:avatar-preview",
    );
    expect(screen.getByText("avatar.png")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Upload avatar" }),
    ).toBeEnabled();
  });

  it("uploads FormData and replaces the auth-context user", async () => {
    const updatedUser: AuthUser = {
      ...user,
      avatar_url:
        "https://localhost/sihaty-avatars/user-1/avatar.jpg",
    };
    const file = new File(["image-bytes"], "avatar.jpg", {
      type: "image/jpeg",
    });

    mocks.authenticatedRequest.mockResolvedValue(updatedUser);

    render(<ProfileAvatarSection />);

    fireEvent.change(
      screen.getByLabelText("Choose a new picture"),
      {
        target: { files: [file] },
      },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Upload avatar" }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(1);
    });

    const [path, options] =
      mocks.authenticatedRequest.mock.calls[0] as [
        string,
        RequestInit,
      ];
    const body = options.body as FormData;

    expect(path).toBe("/users/me/avatar");
    expect(options.method).toBe("POST");
    expect(body).toBeInstanceOf(FormData);
    expect(body.get("avatar")).toBe(file);
    expect(mocks.replaceUser).toHaveBeenCalledWith(updatedUser);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Avatar updated successfully.",
    );
  });

  it("removes a saved avatar and replaces the auth-context user", async () => {
    const userWithAvatar: AuthUser = {
      ...user,
      avatar_url:
        "https://localhost/sihaty-avatars/user-1/avatar.jpg",
    };
    const updatedUser: AuthUser = {
      ...user,
      avatar_url: null,
    };

    mocks.useAuth.mockReturnValue({
      user: userWithAvatar,
      replaceUser: mocks.replaceUser,
    } as unknown as ReturnType<typeof useAuth>);
    mocks.authenticatedRequest.mockResolvedValue(updatedUser);

    render(<ProfileAvatarSection />);

    fireEvent.click(
      screen.getByRole("button", { name: "Remove photo" }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/users/me/avatar",
        { method: "DELETE" },
      );
    });
    expect(mocks.replaceUser).toHaveBeenCalledWith(updatedUser);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Avatar removed successfully.",
    );
  });

  it("rejects unsupported file types before sending a request", () => {
    render(<ProfileAvatarSection />);

    const file = new File(["text"], "notes.txt", {
      type: "text/plain",
    });

    fireEvent.change(
      screen.getByLabelText("Choose a new picture"),
      {
        target: { files: [file] },
      },
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a JPEG, PNG, or WebP image.",
    );
    expect(mocks.authenticatedRequest).not.toHaveBeenCalled();
  });

  it("rejects images larger than 5 MB before sending a request", () => {
    render(<ProfileAvatarSection />);

    const file = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      "large.jpg",
      { type: "image/jpeg" },
    );

    fireEvent.change(
      screen.getByLabelText("Choose a new picture"),
      {
        target: { files: [file] },
      },
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The image must be 5 MB or smaller.",
    );
    expect(mocks.authenticatedRequest).not.toHaveBeenCalled();
  });

  it("displays backend upload errors", async () => {
    const file = new File(["image-bytes"], "avatar.webp", {
      type: "image/webp",
    });

    mocks.authenticatedRequest.mockRejectedValue(
      new ApiError("Avatar upload failed", 400),
    );

    render(<ProfileAvatarSection />);

    fireEvent.change(
      screen.getByLabelText("Choose a new picture"),
      {
        target: { files: [file] },
      },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Upload avatar" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Avatar upload failed",
    );
    expect(mocks.replaceUser).not.toHaveBeenCalled();
  });
});
