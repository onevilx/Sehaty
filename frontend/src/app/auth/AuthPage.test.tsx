import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  MemoryRouter,
  Route,
  Routes,
} from "react-router";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { useAuth } from "../../auth/AuthContext";
import type { AuthUser } from "../../auth/types";
import { LoginPage } from "./AuthPage";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  login: vi.fn(),
  verifyTwoFactorLogin: vi.fn(),
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

const user: AuthUser = {
  id: "user-1",
  email: "patient@sehaty.test",
  full_name: "Test Patient",
  avatar_url: null,
  locale: "en",
  twofa_enabled: true,
  roles: ["patient"],
  created_at: "2026-01-01T00:00:00.000Z",
};

function renderLoginPage() {
  return render(
    <MemoryRouter initialEntries={["/login"]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Patient dashboard</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("LoginPage two-factor authentication", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.useAuth.mockReturnValue({
      login: mocks.login,
      verifyTwoFactorLogin: mocks.verifyTwoFactorLogin,
    } as unknown as ReturnType<typeof useAuth>);
  });

  it("shows and verifies the email code when login requires 2FA", async () => {
    mocks.login.mockResolvedValue({
      twofa_required: true,
      challenge_id: "challenge-1",
      expires_at: "2026-11-08T12:05:00.000Z",
    });
    mocks.verifyTwoFactorLogin.mockResolvedValue(user);

    renderLoginPage();

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "patient@sehaty.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "correct-password" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in" }),
    );

    expect(await screen.findByLabelText("Digit 1")).toBeInTheDocument();
    expect(mocks.login).toHaveBeenCalledWith({
      email: "patient@sehaty.test",
      password: "correct-password",
    });

    for (let index = 1; index <= 6; index += 1) {
      fireEvent.change(screen.getByLabelText(`Digit ${index}`), {
        target: { value: String(index) },
      });
    }

    await waitFor(() => {
      expect(mocks.verifyTwoFactorLogin).toHaveBeenCalledWith({
        challenge_id: "challenge-1",
        code: "123456",
      });
    });

    expect(await screen.findByText("Patient dashboard")).toBeInTheDocument();
  });
});
