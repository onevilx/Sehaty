import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConsultationPage from "./ConsultationPage";
import { ApiError } from "../../api/api-client";
import { SocketContext } from "../../hooks/useSocket";
import type { Socket } from "socket.io-client";
const mocks = vi.hoisted(() => ({
  hasPermission: vi.fn(),
  load: vi.fn(),
  request: vi.fn(),
  reload: vi.fn(),
}));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ hasPermission: mocks.hasPermission }) }));
vi.mock("./useLoad", () => ({ useLoad: mocks.load }));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", dir: () => "ltr" },
  }),
}));
vi.mock("react-router", async () => ({
  ...(await vi.importActual<typeof import("react-router")>("react-router")),
  useParams: () => ({ bookingId: "booking-a" }),
}));
let view: any;
const renderPage = () =>
  render(
    <MemoryRouter>
      <ConsultationPage />
    </MemoryRouter>,
  );
async function edit(key: string, value: string) {
  fireEvent.click(
    screen.getByRole("button", {
      name: `studio.edit studio.fields.${key}.label`,
    }),
  );
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByRole("textbox"), { target: { value } });
  fireEvent.click(within(dialog).getByRole("button", { name: "studio.apply" }));
}
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mocks.hasPermission.mockReturnValue(true);
  view = {
    booking: {
      id: "booking-a",
      status: "IN_PROGRESS",
      type: "consultation",
      reason: "Private appointment reason",
    },
    patient: { fullName: "Patient A" },
    doctor: { fullName: "Doctor" },
    resource: { name: "Doctor resource" },
    queueEntry: { id: "entry-a", status: "IN_PROGRESS" },
    consultation: null,
    canEdit: true,
  };
  mocks.load.mockImplementation(() => ({
    data: view,
    loading: false,
    error: false,
    reload: mocks.reload,
  }));
  mocks.request.mockResolvedValue({ version: 1 });
  mocks.reload.mockResolvedValue(undefined);
  Element.prototype.scrollIntoView = vi.fn();
});
describe("Figma Consultation Studio", () => {
  it("disables editing and finalization when the booking update permission is removed", () => {
    const { rerender } = renderPage();
    expect(screen.getByRole("button", { name: "studio.save" })).toBeEnabled();
    mocks.hasPermission.mockReturnValue(false);
    rerender(<MemoryRouter><ConsultationPage /></MemoryRouter>);
    expect(screen.getByRole("button", { name: "studio.save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "studio.reviewComplete" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "studio.edit studio.fields.clinicalReason.label" })).toBeDisabled();
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("keeps an unsaved clinical draft when a live booking update reloads server data", async () => {
    const handlers = new Map<string, (event?: unknown) => void>();
    const socket = {
      connected: false,
      on: vi.fn((event, handler) => handlers.set(event, handler)),
      off: vi.fn((event) => handlers.delete(event)),
    };
    const tree = () => (
      <SocketContext.Provider value={socket as unknown as Socket}>
        <MemoryRouter>
          <ConsultationPage />
        </MemoryRouter>
      </SocketContext.Provider>
    );
    const { rerender } = render(tree());
    await edit("clinicalHistory", "Unsaved local history");
    view = {
      ...view,
      consultation: {
        clinicalHistory: "Different saved history",
        version: 4,
        state: "DRAFT",
      },
    };
    handlers.get("booking.updated")!({
      bookingId: "booking-a",
      resourceId: "resource-a",
      status: "IN_PROGRESS",
    });
    await waitFor(() => expect(mocks.reload).toHaveBeenCalledTimes(1));
    rerender(tree());
    expect(screen.getByText("Unsaved local history")).toBeVisible();
    expect(
      screen.queryByText("Different saved history"),
    ).not.toBeInTheDocument();
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("keeps private notes out of the public preview and renders markup as text", async () => {
    renderPage();
    await edit("clinicalHistory", "<script>private()</script>");
    expect(screen.getByText("<script>private()</script>")).toBeVisible();
    expect(screen.getByTestId("visit-summary-preview")).not.toHaveTextContent(
      "private()",
    );
    expect(screen.getByTestId("visit-summary-preview")).not.toHaveTextContent(
      "Private appointment reason",
    );
    await edit("note", "<script>text()</script> Public summary");
    const preview = screen.getByTestId("visit-summary-preview");
    expect(preview).toHaveTextContent("<script>text()</script> Public summary");
    expect(preview.querySelector("script")).toBeNull();
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("shares only the reviewed reason snapshot, even after private edits", async () => {
    renderPage();
    fireEvent.click(
      screen.getByRole("button", { name: "studio.reviewReason" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "studio.includeReason" }),
    );
    await edit("clinicalReason", "New private wording");
    const preview = screen.getByTestId("visit-summary-preview");
    expect(preview).toHaveTextContent("Private appointment reason");
    expect(preview).not.toHaveTextContent("New private wording");
    fireEvent.click(
      screen.getByRole("button", { name: "studio.removeReason" }),
    );
    expect(preview).not.toHaveTextContent("Private appointment reason");
  });
  it("saves versioned fields without trusted identity and preserves the draft", async () => {
    renderPage();
    await edit("note", "Public summary");
    await edit("clinicalAssessment", "Private assessment");
    fireEvent.click(screen.getByRole("button", { name: "studio.save" }));
    await screen.findByText("studio.saved");
    const [path, options] = mocks.request.mock.calls[0];
    expect(path).toBe("/doctor/consultations/booking-a");
    expect(JSON.parse(options.body)).toEqual(
      expect.objectContaining({
        version: 0,
        note: "Public summary",
        clinicalAssessment: "Private assessment",
      }),
    );
    expect(JSON.parse(options.body)).not.toHaveProperty("doctorUserId");
    expect(screen.getByTestId("visit-summary-preview")).toHaveTextContent(
      "Public summary",
    );
  });
  it("blocks empty summaries before saving or finalizing", () => {
    renderPage();
    fireEvent.click(
      screen.getByRole("button", { name: "studio.reviewComplete" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "studio.summaryRequired",
    );
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("does not finalize when saving fails and retains typed text", async () => {
    mocks.request.mockRejectedValue(new Error("Offline"));
    renderPage();
    await edit("note", "Keep my draft");
    fireEvent.click(
      screen.getByRole("button", { name: "studio.reviewComplete" }),
    );
    await screen.findByText("studio.saveFailed");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("visit-summary-preview")).toHaveTextContent(
      "Keep my draft",
    );
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
  it("offers conflict recovery without silently overwriting local work", async () => {
    mocks.request.mockRejectedValue(new ApiError("Stale", 409));
    renderPage();
    await edit("note", "Local draft");
    fireEvent.click(screen.getByRole("button", { name: "studio.save" }));
    await screen.findByText("studio.conflict");
    expect(screen.getByTestId("visit-summary-preview")).toHaveTextContent(
      "Local draft",
    );
    fireEvent.click(screen.getByRole("button", { name: "studio.reloadSaved" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "studio.reloadConfirm",
    );
    fireEvent.click(screen.getByRole("button", { name: "common.cancel" }));
    expect(mocks.reload).not.toHaveBeenCalled();
  });
  it("reviews public content only, then finalizes the saved version", async () => {
    renderPage();
    await edit("note", "Patient summary");
    await edit("clinicalPlan", "Secret plan");
    fireEvent.click(
      screen.getByRole("button", { name: "studio.reviewComplete" }),
    );
    const review = await screen.findByRole("dialog");
    expect(review).toHaveTextContent("Patient summary");
    expect(review).not.toHaveTextContent("Secret plan");
    fireEvent.click(
      within(review).getByRole("button", { name: "studio.finalizeComplete" }),
    );
    await waitFor(() =>
      expect(mocks.request).toHaveBeenNthCalledWith(
        2,
        "/doctor/consultations/booking-a/finalize",
        { method: "POST", body: JSON.stringify({ version: 1 }) },
      ),
    );
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "studio.completedTitle",
    );
    expect(
      screen.getByRole("link", { name: "studio.viewHistory" }),
    ).toHaveAttribute("href", "/doctor/consultations?booking=booking-a");
  });
  it("permits retry of frozen finalization after a temporary failure", async () => {
    view.consultation = {
      note: "Saved public",
      instructions: "",
      clinicalReason: "Secret",
      version: 4,
      state: "FINALIZING",
    };
    view.canEdit = false;
    view.canFinalize = true;
    mocks.request.mockRejectedValue(new Error("Temporary failure"));
    renderPage();
    fireEvent.click(
      screen.getByRole("button", { name: "studio.retryFinalize" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "studio.finalizeComplete" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("dialog")).toHaveTextContent(
        "studio.finalizeFailed",
      ),
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("Saved public");
    expect(mocks.request).toHaveBeenCalledWith(
      "/doctor/consultations/booking-a/finalize",
      { method: "POST", body: JSON.stringify({ version: 4 }) },
    );
  });
  it("keeps a deliberately cleared clinical reason empty after loading a saved record", () => {
    view.consultation = {
      note: "Public",
      instructions: "",
      clinicalReason: "",
      version: 1,
      state: "DRAFT",
    };
    renderPage();
    expect(
      screen.getByRole("button", {
        name: "studio.edit studio.fields.clinicalReason.label",
      }),
    ).toHaveTextContent("studio.emptyField");
    expect(
      screen.getByRole("button", {
        name: "studio.edit studio.fields.clinicalReason.label",
      }),
    ).not.toHaveTextContent("Private appointment reason");
  });
  it("keeps finalized consultations read-only", () => {
    view.canEdit = false;
    view.booking.status = "DONE";
    view.consultation = {
      note: "Final report",
      version: 2,
      state: "FINALIZED",
    };
    renderPage();
    expect(screen.getByRole("button", { name: "studio.save" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "studio.reviewComplete" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", {
        name: "studio.edit studio.fields.note.label",
      }),
    ).toBeDisabled();
  });
});
