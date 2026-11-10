import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConsultationPage from "./ConsultationPage";

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  request: vi.fn(),
  navigate: vi.fn(),
  reload: vi.fn(),
}));
vi.mock("./useLoad", () => ({ useLoad: mocks.load }));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));
vi.mock("react-router", async () => ({
  ...(await vi.importActual<typeof import("react-router")>("react-router")),
  useParams: () => ({ bookingId: "booking-a" }),
  useNavigate: () => mocks.navigate,
}));
const renderPage = () =>
  render(
    <MemoryRouter>
      <ConsultationPage />
    </MemoryRouter>,
  );
let view: Record<string, any>;
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  view = {
    booking: {
      id: "booking-a",
      status: "IN_PROGRESS",
      type: "consultation",
      reason: null,
    },
    patient: { fullName: "Patient A" },
    doctor: { fullName: "Doctor" },
    resource: { name: "Doctor resource" },
    documents: [],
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
  mocks.request.mockResolvedValue({});
  mocks.reload.mockResolvedValue(undefined);
});

describe("Consultation flow", () => {
  it("renders the patient-provided reason as read-only text, including markup", () => {
    view.booking.reason = "<img src=x onerror=alert(1)> Recurring headaches";
    const { container } = renderPage();
    expect(screen.getByText(view.booking.reason)).toBeVisible();
    expect(container.querySelector(".workspace-reason img")).toBeNull();
    expect(screen.queryByRole("textbox", { name: "doctor.reason" })).toBeNull();
  });
  it("shows an explicit empty state for existing bookings without a reason", () => {
    renderPage();
    expect(screen.getByText("doctor.reasonNotProvided")).toBeVisible();
  });
  it("saves note and instructions without sending trusted identity fields", async () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("doctor.note"), {
      target: { value: "Visit note" },
    });
    fireEvent.change(screen.getByLabelText("doctor.instructions"), {
      target: { value: "Instructions" },
    });
    fireEvent.click(screen.getByRole("button", { name: "common.save" }));
    await waitFor(() => expect(mocks.request).toHaveBeenCalledTimes(1));
    expect(mocks.request).toHaveBeenCalledWith(
      "/doctor/consultations/booking-a",
      {
        method: "PUT",
        body: JSON.stringify({
          note: "Visit note",
          instructions: "Instructions",
        }),
      },
    );
  });
  it("previews unsaved text without making a request or interpreting markup", () => {
    renderPage();
    fireEvent.change(screen.getByLabelText("doctor.note"), {
      target: { value: "<script>unsafe()</script> A shared visit note" },
    });
    fireEvent.change(screen.getByLabelText("doctor.instructions"), {
      target: { value: "Return in a week" },
    });
    const preview = screen.getByTestId("visit-summary-preview");
    expect(preview).toHaveTextContent(
      "<script>unsafe()</script> A shared visit note",
    );
    expect(preview).toHaveTextContent("Return in a week");
    expect(preview.querySelector("script")).toBeNull();
    expect(screen.getByText("shell.preview")).toBeVisible();
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("saves before completing through the queue API and returns to the board", async () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "doctor.complete" }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith("/doctor"));
    expect(mocks.request).toHaveBeenNthCalledWith(
      1,
      "/doctor/consultations/booking-a",
      expect.objectContaining({ method: "PUT" }),
    );
    expect(mocks.request).toHaveBeenNthCalledWith(
      2,
      "/queue/entry-a/complete",
      { method: "POST" },
    );
  });
  it("does not complete when saving fails", async () => {
    mocks.request.mockRejectedValue(new Error("Save failed"));
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "doctor.complete" }));
    await screen.findByText("common.actionFailed");
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("keeps completed or unauthorized consultations read-only", () => {
    view.canEdit = false;
    view.booking.status = "DONE";
    renderPage();
    expect(screen.getByRole("button", { name: "common.save" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "doctor.complete" }),
    ).toBeDisabled();
    expect(screen.getByLabelText("doctor.note")).toHaveAttribute("readonly");
    expect(mocks.request).not.toHaveBeenCalled();
  });
});
