import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import i18n from "../../../i18n";
import AnalyticsPage from "../analytics/AnalyticsPage";
import OperationsPage from "../operations/OperationsPage";
import type { AnalyticsData, OperationsData } from "./overview-types";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  download: vi.fn(),
  allowed: true,
}));
vi.mock("../analytics/analytics-export", () => ({
  downloadAnalytics: mocks.download,
}));
vi.mock("../../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../../auth/AuthContext", () => ({
  useAuth: () => ({ hasPermission: () => mocks.allowed }),
}));

const doctor = {
  id: "doctor-1",
  name: "Dr Ahmed",
  type: "DOCTOR" as const,
  status: "ONLINE" as const,
};
const machine = {
  id: "machine-1",
  name: "ECG Machine",
  type: "MACHINE" as const,
  status: "BROKEN" as const,
};
const clinic = {
  id: "clinic-main",
  name: "Clinic",
  timezone: "Africa/Casablanca",
};
const analytics: AnalyticsData = {
  clinic,
  range: "7",
  from: "2026-11-07",
  to: "2026-11-13",
  resourceId: null,
  resourceOptions: [doctor, machine],
  totalBookings: 8,
  completedVisits: 5,
  averageWaitMin: null,
  waitHistoryAvailable: false,
  series: [
    { from: "2026-11-07", to: "2026-11-07", bookings: 3 },
    { from: "2026-11-08", to: "2026-11-08", bookings: 5 },
  ],
  resources: [
    { ...doctor, totalBookings: 5, completedVisits: 4, averageWaitMin: null },
    { ...machine, totalBookings: 3, completedVisits: 1, averageWaitMin: null },
  ],
  outcomes: { completed: 5, cancelled: 1, rejected: 1, pending: 1 },
};
const operations: OperationsData = {
  clinic,
  date: "2026-11-13",
  capturedAt: "2026-11-13T14:00:00Z",
  modules: { bookings: true, queue: true, capacity: true },
  bookingsToday: 8,
  patientsWaiting: 2,
  averageWaitMin: 14,
  completedVisits: 3,
  flow: { scheduled: 1, waiting: 2, called: 1, inService: 1, completed: 3 },
  resources: [
    { ...doctor, booked: 5, capacity: 8, inService: 1 },
    { ...machine, booked: 3, capacity: null, inService: 0 },
  ],
};

function mount(kind: "analytics" | "operations" = "analytics") {
  return render(
    <MemoryRouter
      initialEntries={[kind === "analytics" ? "/admin/analytics" : "/admin"]}
    >
      {kind === "analytics" ? <AnalyticsPage /> : <OperationsPage />}
    </MemoryRouter>,
  );
}

describe("Admin Operations and Analytics", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    mocks.allowed = true;
    await i18n.changeLanguage("en");
    mocks.request.mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith("/analytics/operations") ? operations : analytics,
      ),
    );
    HTMLElement.prototype.scrollIntoView = vi.fn();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false });
  });
  afterEach(cleanup);

  it("uses loading feedback without presenting an empty success", async () => {
    mocks.request.mockReturnValue(new Promise(() => {}));
    mount();
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(
      screen.queryByText("No bookings in this period"),
    ).not.toBeInTheDocument();
  });

  it("does not request clinic data without the analytics permission", async () => {
    mocks.allowed = false;
    mount();
    expect(screen.getByText("Admin access required")).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("renders real totals, honest historical wait and exact values with focus restoration", async () => {
    mount();
    expect(
      await screen.findByText("No recorded waiting-time history"),
    ).toBeVisible();
    const trigger = screen.getByRole("button", { name: "View values" });
    trigger.focus();
    fireEvent.click(trigger);
    const dialog = await screen.findByRole("dialog", {
      name: "Booking values",
    });
    expect(within(dialog).getByText("3 bookings")).toBeVisible();
    expect(within(dialog).getByText("5 bookings")).toBeVisible();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("requests 30-day and selected-resource data through the same endpoint", async () => {
    mount();
    fireEvent.click(
      await screen.findByRole("button", { name: "Last 30 days" }),
    );
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/analytics/overview?range=30",
      ),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Filter by resource" }),
    );
    fireEvent.change(
      await screen.findByRole("textbox", { name: "Search resources" }),
      { target: { value: "ECG" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "ECG Machine" }));
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/analytics/overview?range=30&resourceId=machine-1",
      ),
    );
  });

  it("exports the selected filters through the authorized endpoint and shows download failures", async () => {
    mount();
    fireEvent.click(
      await screen.findByRole("button", { name: "Last 30 days" }),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Export CSV" }));
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith("/analytics/export?range=30"),
    );
    await waitFor(() =>
      expect(mocks.download).toHaveBeenCalledWith(analytics, "csv"),
    );
    mocks.request.mockRejectedValueOnce(new Error("export unavailable"));
    fireEvent.click(screen.getByRole("button", { name: "Export JSON" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Export failed");
    expect(screen.getByRole("table")).toBeVisible();
  });

  it("validates custom dates and applies actual input instead of fixed prototype examples", async () => {
    mount();
    fireEvent.click(
      await screen.findByRole("button", { name: "Custom range" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Custom date range",
    });
    const start = within(dialog).getByLabelText("Start date");
    const end = within(dialog).getByLabelText("End date");
    fireEvent.change(start, { target: { value: "2026-11-12" } });
    fireEvent.change(end, { target: { value: "2026-11-01" } });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Apply range" }),
    );
    expect(within(dialog).getByRole("alert")).toHaveTextContent("valid dates");
    fireEvent.change(end, { target: { value: "2026-11-14" } });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Apply range" }),
    );
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/analytics/overview?range=custom&from=2026-11-12&to=2026-11-14",
      ),
    );
  });

  it("sorts the detailed resource table and retains selected-resource destinations", async () => {
    mount();
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent("Dr Ahmed");
    fireEvent.click(
      within(table).getByRole("button", { name: "Total bookings" }),
    );
    expect(within(table).getAllByRole("row")[1]).toHaveTextContent(
      "ECG Machine",
    );
    expect(
      within(table).getByRole("link", { name: "ECG Machine" }),
    ).toHaveAttribute("href", "/admin/resources?resourceId=machine-1");
  });

  it("keeps load errors distinct from empty data and supports retry", async () => {
    mocks.request
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValue(analytics);
    mount();
    expect(
      await screen.findByText("Analytics could not be loaded"),
    ).toBeVisible();
    expect(
      screen.queryByText("No bookings in this period"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("table")).toBeVisible();
  });

  it("keeps filters available for a successful empty range", async () => {
    mocks.request.mockResolvedValue({
      ...analytics,
      totalBookings: 0,
      resources: [],
    });
    mount();
    expect(await screen.findByText("No bookings in this period")).toBeVisible();
    expect(screen.getByRole("button", { name: "Last 7 days" })).toBeVisible();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("retains successful Operations modules when queue or capacity reads fail", async () => {
    mocks.request.mockResolvedValue({
      ...operations,
      modules: { bookings: true, queue: false, capacity: false },
      patientsWaiting: null,
      averageWaitMin: null,
      flow: { ...operations.flow, waiting: null },
      resources: [{ ...doctor, booked: 5, capacity: null, inService: null }],
    });
    mount("operations");
    expect(await screen.findByRole("table")).toBeVisible();
    expect(
      screen.getByText(
        "Some booking, queue timing or capacity measurements are unavailable.",
      ),
    ).toBeVisible();
    expect(screen.getByText("Queue timing unavailable")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Open schedule for Dr Ahmed" }),
    ).toHaveAttribute(
      "href",
      "/admin/schedules?resourceId=doctor-1&date=2026-11-13",
    );
  });

  it("renders Arabic titles and clinic-date controls using the translated interface", async () => {
    await i18n.changeLanguage("ar");
    mount("operations");
    expect(await screen.findByText("يتطلب الانتباه")).toBeVisible();
    expect(
      screen.getByRole("heading", { name: "العمليات", exact: true }),
    ).toBeVisible();
    expect(document.documentElement.dir).toBe("rtl");
  });
});
