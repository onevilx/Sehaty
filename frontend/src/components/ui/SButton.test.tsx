import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import { SButton, SButtonLink } from "./SButton";
import { createRef } from "react";
afterEach(cleanup);

it("forwards its DOM reference for anchored Radix popovers and focus return", () => {
  const ref = createRef<HTMLButtonElement>();
  render(<SButton ref={ref}>Change resource</SButton>);
  expect(ref.current).toBe(
    screen.getByRole("button", { name: "Change resource" }),
  );
});

it("submits a form only when explicitly requested", () => {
  const submit = vi.fn((event: React.FormEvent) => event.preventDefault());
  const click = vi.fn();
  render(
    <form onSubmit={submit}>
      <SButton onClick={click}>Action</SButton>
      <SButton type="submit">Save</SButton>
    </form>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Action" }));
  expect(click).toHaveBeenCalledOnce();
  expect(submit).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(submit).toHaveBeenCalledOnce();
});
it("blocks repeated clicks while loading and exposes its busy state", () => {
  const click = vi.fn();
  render(
    <SButton loading onClick={click}>
      Saving
    </SButton>,
  );
  const button = screen.getByRole("button", { name: "Saving" });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("aria-busy", "true");
  fireEvent.click(button);
  expect(click).not.toHaveBeenCalled();
});
it("renders a navigation action as one link without a nested button", () => {
  render(
    <MemoryRouter>
      <SButtonLink to="/doctor">Open workspace</SButtonLink>
    </MemoryRouter>,
  );
  const link = screen.getByRole("link", { name: "Open workspace" });
  expect(link).toHaveAttribute("href", "/doctor");
  expect(link.querySelector("button")).toBeNull();
});
