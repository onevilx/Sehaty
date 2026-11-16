import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: {
      full_name: "Development Receptionist",
    },
  }),
}));

import { ReceptionLayout } from "./ReceptionLayout";

afterEach(cleanup);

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
});
