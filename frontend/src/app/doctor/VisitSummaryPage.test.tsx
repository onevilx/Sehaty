import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router";
import i18n from "../../i18n";
import VisitSummaryPage, { VisitSummariesPage } from "./VisitSummaryPage";
import AppointmentsPage from "../appointments/AppointmentsPage";

const mocks = vi.hoisted(() => ({ load: vi.fn(), reload: vi.fn(), bookings: vi.fn() }));
vi.mock("./useLoad", () => ({ useLoad: mocks.load }));
vi.mock("../appointments/usePatientBookings", () => ({ usePatientBookings: mocks.bookings }));
const summary = {
  bookingId: "booking-a", doctor: { fullName: "Doctor A" },
  scheduledAt: "2026-11-09T23:30:00Z", scheduledLocal: "2026-11-10T00:30:00",
  clinic: { id: "clinic-a", name: "Configured Clinic", timezone: "Africa/Casablanca" },
};
function directory() { return render(<MemoryRouter><VisitSummariesPage /></MemoryRouter>); }
function detail() {
  return render(<MemoryRouter initialEntries={["/visits/booking-a"]}>
    <Routes><Route path="/visits/:bookingId" element={<VisitSummaryPage />} /></Routes>
  </MemoryRouter>);
}
beforeEach(async () => {
  vi.clearAllMocks(); await i18n.changeLanguage("en");
  mocks.load.mockReturnValue({ data: [summary], loading: false, error: false, reload: mocks.reload });
  mocks.bookings.mockReturnValue({ bookings: [], resourceNames: {}, loading: false, error: null, refresh: vi.fn() });
});
afterEach(cleanup);

describe("Patient published visit summaries", () => {
  it('formats clinic dates in French rather than falling back to English', async () => {
    await i18n.changeLanguage('fr');
    directory();
    expect(screen.getByText('10 novembre 2026')).toBeVisible();
  });
  it("shows published report metadata, the clinic date and a link to the matching booking", () => {
    directory();
    expect(mocks.load).toHaveBeenCalledWith("/visits");
    expect(screen.getByText("Doctor A")).toBeVisible();
    expect(screen.getByText("10 November 2026")).toBeVisible();
    expect(screen.getByText("1 available")).toBeVisible();
    expect(screen.getByRole("link", { name: "View summary" })).toHaveAttribute("href", "/visits/booking-a");
  });
  it.each(["loading", "empty", "error"] as const)("distinguishes the %s directory state", (state) => {
    mocks.load.mockReturnValue({ data: [], loading: state === "loading", error: state === "error", reload: mocks.reload });
    directory();
    expect(screen.getByText(i18n.t(`visitSummaries.states.${state}.title`))).toBeVisible();
    if (state === "error") {
      expect(screen.getByRole("alert")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
      expect(mocks.reload).toHaveBeenCalledOnce();
      expect(screen.queryByText("No finalized summaries")).toBeNull();
    }
    expect(screen.queryByRole("link", { name: "View summary" })).toBeNull();
  });
  it("keeps summaries available when the independent appointment request fails", () => {
    mocks.bookings.mockReturnValue({ bookings: [], resourceNames: {}, loading: false, error: "Appointments unavailable", refresh: vi.fn() });
    render(<MemoryRouter><AppointmentsPage initialTab="visits" /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1, name: "My Visit Summaries" })).toBeVisible();
    expect(screen.getByRole("link", { name: "View summary" })).toBeVisible();
    expect(screen.queryByText("Could not load appointments")).toBeNull();
  });
  it("uses Arabic report labels and the summaries tab", async () => {
    await i18n.changeLanguage("ar");
    render(<MemoryRouter><AppointmentsPage initialTab="visits" /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1, name: "ملخصات زياراتي" })).toBeVisible();
    expect(screen.getByRole("link", { name: "عرض الملخص" })).toHaveAttribute("href", "/visits/booking-a");
    expect(screen.getByText("تقرير واحد متاح")).toBeVisible();
    expect(document.documentElement.dir).toBe("rtl");
  });
  it("renders only shared report fields and links back to this appointment", () => {
    mocks.load.mockReturnValue({ data: { ...summary, note: "Public consultation summary", instructions: "Public recommendations", nextSteps: "Public next steps", sharedReason: null, patient: { fullName: "Patient A" }, clinicalHistory: "PRIVATE HISTORY", clinicalAssessment: "PRIVATE ASSESSMENT" }, loading: false, error: false, reload: mocks.reload });
    detail();
    const report = screen.getByTestId("visit-summary");
    expect(report).toHaveTextContent("Public consultation summary");
    expect(report).toHaveTextContent("Public recommendations");
    expect(report).toHaveTextContent("Public next steps");
    expect(report).not.toHaveTextContent("PRIVATE");
    expect(within(report).queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("link", { name: "‹ Appointment" })).toHaveAttribute("href", "/appointments?bookingId=booking-a");
    expect(screen.getByRole("link", { name: "Back to summaries" })).toHaveAttribute("href", "/visits");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});
