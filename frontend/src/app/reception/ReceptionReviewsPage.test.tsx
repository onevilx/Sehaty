import i18n from "../../i18n";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ReceptionReviewsPage from "./ReceptionReviewsPage";

const mocks = vi.hoisted(() => ({
  useReceptionReviews: vi.fn(),
}));

vi.mock("./useReceptionReviews", () => ({
  useReceptionReviews: mocks.useReceptionReviews,
}));

const bookings = [
  {
    id: "booking-without-date",
    patientId: "patient-1",
    resourceId: "doctor-1",
    slotId: "slot-1",
    type: "consultation",
    status: "SUBMITTED" as const,
    createdAt: "2026-11-10T08:00:00Z",
    patientName: "No Date Patient",
    resourceName: "Youssef Talai",
    slotStartAt: null,
    documents: [],
  },
  {
    id: "booking-later-visit",
    patientId: "patient-2",
    resourceId: "doctor-1",
    slotId: "slot-2",
    type: "consultation",
    status: "IN_REVIEW" as const,
    createdAt: "2026-11-11T08:00:00Z",
    patientName: "Later Visit",
    resourceName: "Youssef Talai",
    slotStartAt: "2026-11-16T11:00:00Z",
    documents: [],
  },
  {
    id: "booking-earlier-visit",
    patientId: "patient-3",
    resourceId: "doctor-1",
    slotId: "slot-3",
    type: "consultation",
    status: "IN_REVIEW" as const,
    createdAt: "2026-11-12T08:00:00Z",
    patientName: "Earlier Visit",
    resourceName: "Youssef Talai",
    slotStartAt: "2026-11-15T09:00:00Z",
    documents: [],
  },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <ReceptionReviewsPage />
    </MemoryRouter>,
  );
}

describe("ReceptionReviewsPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.clearAllMocks();
    mocks.useReceptionReviews.mockReturnValue({
      bookings,
      isLoading: false,
      errorMessage: null,
    });
  });

  afterEach(cleanup);

  it("opens the Figma request-order menu", () => {
    renderPage();

    fireEvent.click(
      screen.getByRole("button", { name: /Oldest pending first/ }),
    );

    const menu = screen.getByRole("menu", { name: "Sort requests" });
    expect(within(menu).getByText("Sort requests")).toBeVisible();
    expect(
      within(menu).getByRole("menuitemradio", {
        name: "Oldest pending first",
      }),
    ).toBeVisible();
    expect(
      within(menu).getByRole("menuitemradio", { name: "Most recent" }),
    ).toBeVisible();
    expect(
      within(menu).getByRole("menuitemradio", {
        name: "Visit date, where available",
      }),
    ).toBeVisible();
    expect(within(menu).getByRole("button", { name: "Close" })).toBeVisible();
  });

  it("orders dated requests first by visit date", () => {
    renderPage();

    fireEvent.click(
      screen.getByRole("button", { name: /Oldest pending first/ }),
    );
    fireEvent.click(
      screen.getByRole("menuitemradio", {
        name: "Visit date, where available",
      }),
    );

    const rows = screen.getAllByRole("article");
    expect(within(rows[0]).getByText("Earlier Visit")).toBeVisible();
    expect(within(rows[1]).getByText("Later Visit")).toBeVisible();
    expect(within(rows[2]).getByText("No Date Patient")).toBeVisible();
  });
  it("keeps the waiting workflow filter functional after switching to Arabic", async () => {
    mocks.useReceptionReviews.mockReturnValue({
      bookings: [
        {
          ...bookings[1],
          documents: [
            {
              docType: "ID",
              status: "CORRECTION_REQUIRED",
              correctionReason: null,
            },
          ],
        },
        bookings[0],
      ],
      isLoading: false,
      errorMessage: null,
      refresh: vi.fn(),
    });
    await i18n.changeLanguage("ar");
    renderPage();
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("Waiting on patient", { ns: "reception" }),
      }),
    );
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByText("Later Visit")).toBeVisible();
    expect(screen.queryByText("No Date Patient")).not.toBeInTheDocument();
  });
});
