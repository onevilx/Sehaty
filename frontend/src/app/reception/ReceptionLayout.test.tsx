import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: {
      full_name: "Development Receptionist",
    },
  }),
}));

import { ReceptionLayout } from "./ReceptionLayout";

afterEach(cleanup);

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

describe("ReceptionLayout", () => {
  it("collapses and expands the reception sidebar", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/reception"]}>
        <ReceptionLayout />
      </MemoryRouter>,
    );

    const shell = container.querySelector(".reception-shell");
    const collapseButton = screen.getByRole("button", {
      name: "Collapse sidebar",
    });

    expect(shell).not.toHaveClass("sidebar-collapsed");
    fireEvent.click(collapseButton);

    expect(shell).toHaveClass("sidebar-collapsed");
    expect(
      screen.getByRole("button", { name: "Expand sidebar" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(shell).not.toHaveClass("sidebar-collapsed");
  });

  it("opens the Figma language popup and switches the reception shell to Arabic", async () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/reception/messages"]}>
        <ReceptionLayout />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Language" }));

    expect(
      screen.getByRole("dialog", { name: "Language" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /English\s*EN/ }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /العربية\s*AR/ }));

    await waitFor(() => {
      expect(document.documentElement.dir).toBe("rtl");
      expect(container.querySelector(".reception-shell")).toHaveAttribute(
        "dir",
        "rtl",
      );
    });

    expect(screen.getByRole("link", { name: "الرسائل" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "اللغة" })).toHaveTextContent(
      "AR",
    );
  });
});
