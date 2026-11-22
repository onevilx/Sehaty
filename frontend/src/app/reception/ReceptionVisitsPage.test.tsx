import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ReceptionVisitsPage from "./ReceptionVisitsPage";

const mocks = vi.hoisted(() => ({
  checkIn: vi.fn(),
  loadDetails: vi.fn(),
  refresh: vi.fn(),
  useReceptionVisits: vi.fn(),
}));

vi.mock("./useReceptionVisits", () => ({
  useReceptionVisits: mocks.useReceptionVisits,
}));

const todayAt = (hours: number, minutes: number) => {
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
};

const visits = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    patientId: "patient-1",
    resourceId: "resource-1",
    slotId: "slot-1",
    type: "consultation",
    status: "APPROVED" as const,
    createdAt: "2026-11-10T09:00:00.000Z",
    patientName: "Hiba Rami",
    resourceName: "Youssef Talai",
    slotStartAt: todayAt(9, 45),
    documents: [],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    patientId: "patient-1",
    resourceId: "machine-1",
    slotId: "slot-2",
    type: "machine",
    status: "IN_REVIEW" as const,
    createdAt: "2026-11-11T10:00:00.000Z",
    patientName: "Hiba Rami",
    resourceName: "ECG Machine",
    slotStartAt: todayAt(10, 0),
    documents: [],
  },
];

function renderPage() {
  return render(
    <MemoryRouter>
      <ReceptionVisitsPage />
    </MemoryRouter>,
  );
}

describe("ReceptionVisitsPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.checkIn.mockResolvedValue(undefined);
    mocks.loadDetails.mockResolvedValue({
      booking: {
        id: visits[0].id,
        patientId: "patient-1",
        resourceId: "resource-1",
        slotId: "slot-1",
        type: "consultation",
        reason: "Follow-up",
        status: "APPROVED",
        createdAt: visits[0].createdAt,
      },
      patient: { id: "patient-1", fullName: "Hiba Rami" },
      resource: {
        id: "resource-1",
        clinicId: "clinic-1",
        name: "Youssef Talai",
        type: "DOCTOR",
      },
      slot: {
        id: "slot-1",
        resourceId: "resource-1",
        startAt: visits[0].slotStartAt,
        endAt: "2026-11-12T10:15:00.000Z",
        status: "BOOKED",
      },
      documents: [],
    });
    mocks.useReceptionVisits.mockReturnValue({
      visits,
      isLoading: false,
      errorMessage: null,
      checkingInId: null,
      actionError: null,
      canCheckIn: true,
      refresh: mocks.refresh,
      loadDetails: mocks.loadDetails,
      checkIn: mocks.checkIn,
    });
  });

  afterEach(() => {
    cleanup();
  });

  it("filters appointments by visit type", () => {
    renderPage();

    expect(screen.getAllByText("Youssef Talai").length).toBeGreaterThan(0);
    expect(screen.getAllByText("ECG Machine").length).toBeGreaterThan(0);

    fireEvent.keyDown(screen.getByRole("combobox", { name: "Visit type" }), {
      key: "ArrowDown",
    });
    fireEvent.click(screen.getByRole("option", { name: "Machine bookings" }));

    expect(screen.queryByText("Youssef Talai")).not.toBeInTheDocument();
    expect(screen.getByText("ECG Machine")).toBeVisible();
  });

  it("checks an approved patient in", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Check in" }));

    await waitFor(() => {
      expect(mocks.checkIn).toHaveBeenCalledWith(visits[0].id);
    });
  });

  it("opens appointment details in the Figma inspector drawer", async () => {
    renderPage();

    fireEvent.click(screen.getAllByText("Hiba Rami")[0]);

    expect(
      await screen.findByRole("dialog", { name: "Appointment details" }),
    ).toBeVisible();
    expect(await screen.findByText("Visit information")).toBeVisible();
    expect(mocks.loadDetails).toHaveBeenCalledWith(visits[0].id);

    fireEvent.click(
      screen.getAllByRole("button", { name: "Close appointment details" })[1],
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("builds one patient directory record from linked appointments", () => {
    renderPage();

    fireEvent.click(screen.getByRole("tab", { name: "Patients" }));

    expect(screen.getByText("Patient directory")).toBeVisible();
    expect(screen.getByText("PT-PATIENT1")).toBeVisible();
    expect(screen.getByText("2")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "View patient" }));

    expect(
      screen.getByRole("dialog", { name: "Patient profile" }),
    ).toBeVisible();
    expect(screen.getByText("Linked appointments")).toBeVisible();
  });
  it("sorts the actual appointments when the time header is clicked", () => {
    const { container } = renderPage();
    const rows = () =>
      [...container.querySelectorAll(".visits-table-row")].map(
        (row) => row.textContent,
      );
    expect(rows()[0]).toContain("Youssef Talai");
    fireEvent.click(
      screen.getByRole("button", { name: "Sort appointments by time" }),
    );
    expect(rows()[0]).toContain("ECG Machine");
    fireEvent.click(
      screen.getByRole("button", { name: "Sort appointments by time" }),
    );
    expect(rows()[0]).toContain("Youssef Talai");
  });
});
