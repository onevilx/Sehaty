import { ReceptionClinicContext } from "./ReceptionClinicContext";
import i18n from "../../i18n";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ReceptionTodayPage from "./ReceptionTodayPage";

const mocks = vi.hoisted(() => ({
  checkIn: vi.fn(),
  refresh: vi.fn(),
  refreshReviews: vi.fn(),
  useReceptionQueue: vi.fn(),
  useReceptionReviews: vi.fn(),
  useBookingReview: vi.fn(),
}));

vi.mock("./useReceptionQueue", () => ({
  useReceptionQueue: mocks.useReceptionQueue,
}));

vi.mock("./useReceptionReviews", () => ({
  useReceptionReviews: mocks.useReceptionReviews,
}));

vi.mock("./useBookingReview", () => ({
  useBookingReview: mocks.useBookingReview,
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <ReceptionTodayPage />
    </MemoryRouter>,
  );
}

describe("ReceptionTodayPage", () => {
  beforeEach(async () => {
    await i18n.changeLanguage("en");
    vi.clearAllMocks();
    mocks.checkIn.mockResolvedValue(undefined);
    mocks.useReceptionReviews.mockReturnValue({
      bookings: [
        {
          id: "booking-review",
          patientId: "patient-1",
          resourceId: "doctor-1",
          slotId: "slot-1",
          type: "consultation",
          status: "IN_REVIEW",
          createdAt: "2026-11-13T08:00:00Z",
          patientName: "Lina Mansouri",
          resourceName: "Youssef Talai",
          slotStartAt: "2026-11-13T09:30:00Z",
          documents: [],
        },
      ],
      isLoading: false,
      errorMessage: null,
      refresh: mocks.refreshReviews,
    });
    mocks.useBookingReview.mockReturnValue({
      review: {
        booking: {
          id: "booking-review",
          patientId: "patient-1",
          resourceId: "doctor-1",
          slotId: "slot-1",
          type: "consultation",
          reason: null,
          status: "IN_REVIEW",
          createdAt: "2026-11-13T08:00:00Z",
        },
        patient: { id: "patient-1", fullName: "Lina Mansouri" },
        resource: {
          id: "doctor-1",
          clinicId: "clinic-1",
          name: "Youssef Talai",
          type: "DOCTOR",
        },
        slot: {
          id: "slot-1",
          resourceId: "doctor-1",
          startAt: "2026-11-13T09:30:00Z",
          endAt: "2026-11-13T10:00:00Z",
          status: "BOOKED",
        },
        documents: [
          {
            id: "document-1",
            docType: "ID",
            fileName: "identity.pdf",
            mimeType: "application/pdf",
            status: "CORRECTION_REQUIRED",
            correctionReason: "Upload a clearer copy",
            reviewVersion: 1,
            reviewedBy: null,
            reviewedAt: null,
            createdAt: "2026-11-13T08:00:00Z",
          },
        ],
      },
      isLoading: false,
      errorMessage: null,
      refreshReview: vi.fn(),
    });
    mocks.useReceptionQueue.mockReturnValue({
      resources: [
        {
          id: "doctor-1",
          name: "Youssef Talai",
          type: "DOCTOR",
          status: "ONLINE",
          avgServiceMin: 20,
          entries: [
            {
              id: "entry-1",
              bookingId: "queue-booking",
              patientName: "Queue Patient",
              scheduledAt: null,
              position: 1,
              currentRank: 1,
              peopleAhead: 0,
              status: "WAITING",
              enqueuedAt: "2026-11-13T08:30:00Z",
              estimatedMinutes: 0,
            },
          ],
        },
      ],
      approvedArrivals: [
        {
          id: "approved-booking",
          patientName: "Hiba Rami",
          resourceName: "Youssef Talai",
          slotStartAt: "2026-11-13T09:45:00Z",
        },
      ],
      isLoading: false,
      errorMessage: null,
      actionError: null,
      checkingInId: null,
      connectionState: "connected",
      canCheckIn: true,
      refresh: mocks.refresh,
      checkIn: mocks.checkIn,
    });
  });

  afterEach(cleanup);

  it("summarizes the live reception workload", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Today" })).toBeVisible();
    expect(screen.getAllByText("Lina Mansouri")[0]).toBeVisible();
    expect(screen.getAllByText("Youssef Talai").length).toBeGreaterThan(0);
    expect(screen.getByText("Hiba Rami")).toBeVisible();
    expect(screen.getByText("Requests awaiting action")).toBeVisible();
  });

  it("requires both arrival checks before confirming check-in", async () => {
    renderPage();

    fireEvent.click(screen.getAllByRole("button", { name: "Check in" })[0]);
    expect(
      screen.getByRole("dialog", { name: "Check in patient" }),
    ).toBeVisible();

    const confirmButton = screen.getByRole("button", {
      name: "Confirm check-in",
    });
    expect(confirmButton).toBeDisabled();

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Patient identity and appointment verified",
      }),
    );
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Patient is physically present at the clinic",
      }),
    );
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(mocks.checkIn).toHaveBeenCalledWith("approved-booking");
    });
  });

  it("opens header check-in in an unselected confirmation state", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Check in patient" }));

    expect(
      screen.getByRole("button", { name: "Confirm check-in" }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("button", { name: "Checking in…" }),
    ).not.toBeInTheDocument();
  });

  it("shows actual booking follow-ups and supports Arabic category selection", async () => {
    const { container } = renderPage();
    const followups = container.querySelector(".today-followup-list")!;
    expect(followups).toHaveTextContent("Lina Mansouri");
    expect(screen.queryByText("Omar Bennani")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Waiting on patient" }));
    expect(followups).toHaveTextContent("No follow-ups in this category.");
    await i18n.changeLanguage("ar");
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "اليوم" })).toBeVisible(),
    );
    expect(
      container.querySelector('[role="tab"][aria-selected="true"]'),
    ).toHaveTextContent(i18n.t("Waiting on patient", { ns: "reception" }));
  });

  it("refreshes both workload sources through the shared control", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(mocks.refreshReviews).toHaveBeenCalledOnce();
  });

  it("opens a Figma-aligned quick review before the full approval page", () => {
    renderPage();

    fireEvent.click(
      screen.getByRole("button", { name: "Quick review Lina Mansouri" }),
    );

    expect(screen.getByRole("dialog", { name: "Quick Review" })).toBeVisible();
    expect(screen.getByText("Needs correction")).toBeVisible();
    expect(screen.getByText("Upload a clearer copy")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Open full review" }),
    ).toHaveAttribute("href", "/reception/reviews/booking-review");
  });

  it("sorts review requests using the shared Admin select", () => {
    mocks.useReceptionReviews.mockReturnValue({
      bookings: [
        {
          id: "new-booking",
          patientId: "patient-2",
          resourceId: "doctor-1",
          slotId: "slot-2",
          type: "consultation",
          status: "SUBMITTED",
          createdAt: "2026-11-13T10:00:00Z",
          patientName: "New Patient",
          resourceName: "Youssef Talai",
          slotStartAt: null,
          documents: [],
        },
        {
          id: "old-booking",
          patientId: "patient-3",
          resourceId: "doctor-1",
          slotId: "slot-3",
          type: "consultation",
          status: "IN_REVIEW",
          createdAt: "2026-11-12T08:00:00Z",
          patientName: "Old Patient",
          resourceName: "Youssef Talai",
          slotStartAt: null,
          documents: [
            { docType: "ID", status: "PENDING", correctionReason: null },
          ],
        },
      ],
      isLoading: false,
      errorMessage: null,
    });

    renderPage();
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Request order" }), {
      key: "ArrowDown",
    });
    fireEvent.click(screen.getByRole("option", { name: "Oldest pending" }));

    const rows = screen.getAllByRole("button", { name: /Quick review/ });
    expect(rows[0]).toHaveAccessibleName("Quick review Old Patient");
    expect(rows[1]).toHaveAccessibleName("Quick review New Patient");
  });
  it("uses the configured clinic timezone and name in the review context", () => {
    render(
      <MemoryRouter>
        <ReceptionClinicContext.Provider
          value={{
            id: "clinic-main",
            name: "Configured Clinic",
            timezone: "America/New_York",
          }}
        >
          <ReceptionTodayPage />
        </ReceptionClinicContext.Provider>
      </MemoryRouter>,
    );
    expect(screen.getByText("04:30")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: "Quick review Lina Mansouri" }),
    );
    expect(screen.getByText("Configured Clinic")).toBeVisible();
  });
});
