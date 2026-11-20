import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../auth/auth-api";
import { LoginPage, RegisterPage } from "./AuthPage";
import { initialLanguage } from "./LoginPage";
import i18n from "../../i18n";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  verifyTwoFactorLogin: vi.fn(),
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => mocks,
}));

function chooseFrench() {
  fireEvent.click(screen.getByRole("button", { name: "Select language" }));
  fireEvent.click(screen.getByRole("option", { name: /Français/ }));
}

describe("Dev 1 French authentication pages", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    vi.spyOn(navigator, "language", "get").mockReturnValue("en-US");
  });

  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
    vi.restoreAllMocks();
  });

  it("recognizes a French browser locale", () => {
    vi.spyOn(navigator, "language", "get").mockReturnValue("fr-MA");
    expect(initialLanguage()).toBe("fr");
  });

  it("restores French login labels and credential errors", async () => {
    mocks.login.mockRejectedValue(new ApiError("Invalid credentials", 401));
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    chooseFrench();

    expect(screen.getByRole("heading", { name: "Bon retour." })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuer avec Google" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuer avec 42" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "patient@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "test-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou mot de passe incorrect.");
  });

  it("keeps the login verification challenge in French", async () => {
    mocks.login.mockResolvedValue({
      twofa_required: true,
      challenge_id: "challenge-fr",
      expires_at: "2026-11-20T18:00:00Z",
    });
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    chooseFrench();
    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "patient@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "test-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(await screen.findByRole("heading", { name: "Authentification à deux facteurs" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Vérifier" })).toBeInTheDocument();
  });

  it("restores the French registration form without changing its API payload", async () => {
    mocks.register.mockRejectedValue({});
    render(<MemoryRouter><RegisterPage /></MemoryRouter>);
    chooseFrench();
    expect(screen.getByRole("heading", { name: "Votre parcours de soins commence ici." })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nom complet"), {
      target: { value: "Sara Benali" },
    });
    fireEvent.change(screen.getByLabelText("E-mail"), {
      target: { value: "sara@example.test" },
    });
    fireEvent.change(screen.getByLabelText("Mot de passe"), {
      target: { value: "StrongPassword123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Créer un compte" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Création du compte impossible. Veuillez réessayer.");
    expect(mocks.register).toHaveBeenCalledWith({
      full_name: "Sara Benali",
      email: "sara@example.test",
      password: "StrongPassword123!",
    });
  });
});
