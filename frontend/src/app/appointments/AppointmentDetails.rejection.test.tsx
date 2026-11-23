import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import AppointmentDetails from "./AppointmentDetails";
import type { PatientBooking } from "./types";

vi.mock("./AppointmentDocuments", () => ({ default: () => null }));
vi.mock("./AppointmentCancellation", () => ({ default: () => null }));

const booking: PatientBooking = {
  id: "booking-fixture",
  resourceId: "resource-fixture",
  type: "consultation",
  reason: "The patient's original reason",
  rejectionReason: "Please contact reception.",
  status: "REJECTED",
  createdAt: "2035-01-01T09:00:00Z",
  slot: null,
};
const props = { onBack: vi.fn(), onRefresh: vi.fn() };

beforeEach(async () => {
  await i18n.changeLanguage("en");
});
afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

describe("Patient rejection explanation", () => {
  it("shows the saved explanation separately from the original reason after a fresh mount", () => {
    const view = render(<AppointmentDetails booking={booking} {...props} />);
    expect(
      within(
        screen.getByRole("region", { name: "Rejection explanation" }),
      ).getByText(booking.rejectionReason!),
    ).toBeInTheDocument();
    expect(screen.getByText(booking.reason!)).toBeInTheDocument();
    view.unmount();
    render(<AppointmentDetails booking={{ ...booking }} {...props} />);
    expect(screen.getByText(booking.rejectionReason!)).toBeInTheDocument();
  });

  it.each([null, undefined])(
    "provides a fallback for historical rejected bookings with %s explanation",
    (rejectionReason) => {
      render(
        <AppointmentDetails
          booking={{ ...booking, rejectionReason }}
          {...props}
        />,
      );
      expect(
        screen.getByText(
          "No rejection explanation was recorded. Contact reception for more information.",
        ),
      ).toBeInTheDocument();
    },
  );

  it.each(["DRAFT", "APPROVED", "CANCELLED"])(
    "does not display rejection details for %s",
    (status) => {
      render(
        <AppointmentDetails booking={{ ...booking, status }} {...props} />,
      );
      expect(
        screen.queryByRole("region", { name: "Rejection explanation" }),
      ).not.toBeInTheDocument();
    },
  );

  it("renders staff-provided text without interpreting HTML", () => {
    const explanation = '<img src=x onerror="alert(1)">';
    render(
      <AppointmentDetails
        booking={{ ...booking, rejectionReason: explanation }}
        {...props}
      />,
    );
    const section = screen.getByRole("region", {
      name: "Rejection explanation",
    });
    expect(within(section).getByText(explanation)).toBeInTheDocument();
    expect(section.querySelector("img")).toBeNull();
  });

  it.each([
    ["fr", "Motif du refus"],
    ["ar", "سبب الرفض"],
  ])("translates the explanation label in %s", async (language, label) => {
    await i18n.changeLanguage(language);
    render(<AppointmentDetails booking={booking} {...props} />);
    expect(screen.getByRole("region", { name: label })).toBeInTheDocument();
  });
});
