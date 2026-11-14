import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    login: vi.fn(),
    register: vi.fn(),
    verifyTwoFactorLogin: vi.fn(),
  }),
}));

function mount(path = "/login") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

describe("English and Arabic authentication pages", () => {
  it.each([
    ["/login", "Welcome back."],
    ["/register", "Your care starts here."],
  ])(
    "falls back from French and offers only EN/AR on %s",
    async (path, title) => {
      await i18n.changeLanguage("fr");
      mount(path);

      expect(
        await screen.findByRole("heading", { name: title, exact: true }),
      ).toBeVisible();
      expect(document.documentElement.lang).toBe("en");
      fireEvent.click(screen.getByRole("button", { name: "Select language" }));
      expect(screen.getAllByRole("option")).toHaveLength(2);
      expect(
        screen.getByRole("option", { name: "English", exact: true }),
      ).toBeVisible();
      expect(
        screen.getByRole("option", { name: "العربية", exact: true }),
      ).toBeVisible();
    },
  );

  it("keeps Arabic when navigating to registration and saves an English selection", async () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Select language" }));
    fireEvent.click(
      screen.getByRole("option", { name: "العربية", exact: true }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "أهلاً بعودتك.",
        exact: true,
      }),
    ).toBeVisible();
    expect(document.documentElement.dir).toBe("rtl");

    fireEvent.click(
      screen.getByRole("link", { name: "أنشئ حساباً", exact: true }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "تبدأ رعايتك من هنا.",
        exact: true,
      }),
    ).toBeVisible();
    expect(document.documentElement.lang).toBe("ar");

    fireEvent.click(
      screen.getByRole("button", { name: "اختر اللغة", exact: true }),
    );
    fireEvent.click(
      screen.getByRole("option", { name: "English", exact: true }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "Your care starts here.",
        exact: true,
      }),
    ).toBeVisible();
    expect(document.documentElement.dir).toBe("ltr");
    expect(localStorage.getItem("i18nextLng")).toBe("en");
  });
});
