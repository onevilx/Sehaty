import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18n from "../../i18n";
import ReceptionQueuePage from "./ReceptionQueuePage";

const mocks = vi.hoisted(() => ({
  checkIn: vi.fn(),
  refresh: vi.fn(),
  useReceptionQueue: vi.fn(),
}));

vi.mock("./useReceptionQueue", () => ({
  useReceptionQueue: mocks.useReceptionQueue,
}));

const resources = [
  {
    id: "doctor-1",
    name: "Dr Youssef",
    type: "DOCTOR" as const,
    status: "ONLINE" as const,
    avgServiceMin: 20,
    entries: [
      {
        id: "entry-1",
        bookingId: "booking-1",
        patientName: "Amina Test",
        scheduledAt: "2026-11-12T09:30:00Z",
        position: 1,
        currentRank: 1,
        peopleAhead: 0,
        status: "WAITING" as const,
        enqueuedAt: "2026-11-12T08:20:00Z",
        estimatedMinutes: 0,
      },
    ],
  },
  {
    id: "machine-1",
    name: "ECG Machine",
    type: "MACHINE" as const,
    status: "ONLINE" as const,
    avgServiceMin: 15,
    entries: [],
  },
];

function renderQueuePage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <ReceptionQueuePage />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe("ReceptionQueuePage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.checkIn.mockResolvedValue(undefined);
    mocks.useReceptionQueue.mockReturnValue({
      resources,
      approvedArrivals: [
        {
          id: "approved-1",
          patientName: "Salma Approved",
          resourceName: "Dr Youssef",
          slotStartAt: "2026-11-12T09:00:00Z",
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

  it("filters the queue board by resource type", () => {
    renderQueuePage();

    expect(screen.getByRole("heading", { name: "Dr Youssef" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "ECG Machine" })).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Machines" }));

    expect(
      screen.queryByRole("heading", { name: "Dr Youssef" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "ECG Machine" })).toBeVisible();
  });

  it("opens approved arrivals and checks a patient in", async () => {
    renderQueuePage();

    fireEvent.click(screen.getByRole("button", { name: "Check in patient" }));

    expect(screen.getByText("Salma Approved")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Hide approved arrivals" }),
    ).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(screen.getByRole("button", { name: "Check in" }));

    await waitFor(() => {
      expect(mocks.checkIn).toHaveBeenCalledWith("approved-1");
    });
  });

  it("does not expose check-in actions without queue create permission", () => {
    mocks.useReceptionQueue.mockReturnValue({
      resources,
      approvedArrivals: [],
      isLoading: false,
      errorMessage: null,
      actionError: null,
      checkingInId: null,
      connectionState: "connected",
      canCheckIn: false,
      refresh: mocks.refresh,
      checkIn: mocks.checkIn,
    });

    renderQueuePage();

    expect(
      screen.getByRole("button", { name: "Check in patient" }),
    ).toBeDisabled();
    expect(screen.queryByText("Arrivals & check-in desk")).toBeNull();
  });

  it("opens and closes the selected patient's queue details", () => {
    renderQueuePage();

    fireEvent.click(screen.getByRole("button", { name: /Amina Test/i }));

    expect(screen.getByRole("dialog", { name: "Amina Test" })).toBeVisible();
    expect(screen.getByText("Q-Y01")).toBeVisible();
    expect(screen.getByText("Scheduled visit")).toBeVisible();
    // The view uses the clinic timezone, not UTC or the test machine's timezone.
    const scheduled = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Africa/Casablanca",
    }).format(new Date(resources[0].entries[0].scheduledAt));
    expect(screen.getByText(scheduled)).toBeVisible();
    expect(
      screen.getByRole("link", { name: "View Appointment" }),
    ).toHaveAttribute("href", "/reception/reviews/booking-1");

    fireEvent.click(
      screen.getByRole("button", { name: "Close patient details" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
