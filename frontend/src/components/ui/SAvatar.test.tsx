import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  afterEach,
  describe,
  expect,
  it,
} from "vitest";
import { SAvatar } from "./SAvatar";

describe("SAvatar", () => {
  afterEach(() => {
    cleanup();
  });

  it("displays initials when no image URL is available", () => {
    render(<SAvatar initials="SB" />);

    expect(screen.getByText("SB")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("displays the saved avatar image", () => {
    render(
      <SAvatar
        initials="SB"
        src="https://localhost/sihaty-avatars/user-1/avatar.jpg"
        alt="Sara's avatar"
      />,
    );

    expect(screen.getByRole("img", { name: "Sara's avatar" }))
      .toHaveAttribute(
        "src",
        "https://localhost/sihaty-avatars/user-1/avatar.jpg",
      );
    expect(screen.queryByText("SB")).not.toBeInTheDocument();
  });

  it("returns to initials when the image fails to load", () => {
    render(
      <SAvatar
        initials="SB"
        src="https://localhost/missing.jpg"
        alt="Sara's avatar"
      />,
    );

    fireEvent.error(screen.getByRole("img"));

    expect(screen.getByText("SB")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
