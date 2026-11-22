import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppointmentCancellation from "./AppointmentCancellation";
import DocumentReplacement from "./DocumentReplacement";
import PatientDocumentLink from "./PatientDocumentLink";
import type { PatientBooking, PatientDocument } from "./types";

const state = vi.hoisted(() => ({
  denied: new Set<string>(),
  request: vi.fn(),
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    hasPermission: (action: string, resource: string) =>
      !state.denied.has(`${action}:${resource}`),
  }),
}));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => state.request,
}));

beforeEach(() => {
  state.denied.clear();
  state.request.mockReset();
});
afterEach(cleanup);

describe("Patient controls follow current grants", () => {
  it("removes cancellation controls when update-booking is revoked", () => {
    const booking = {
      id: "booking-a",
      status: "APPROVED",
      slot: {
        startAt: new Date(Date.now() + 3600000).toISOString(),
        endAt: new Date(Date.now() + 7200000).toISOString(),
      },
    } as PatientBooking;
    const view = render(
      <AppointmentCancellation booking={booking} onRefresh={vi.fn()} />,
    );
    expect(
      screen.getByRole("button", { name: "Cancel appointment" }),
    ).toBeEnabled();
    state.denied.add("update:booking");
    view.rerender(
      <AppointmentCancellation booking={booking} onRefresh={vi.fn()} />,
    );
    expect(
      screen.queryByRole("button", { name: "Cancel appointment" }),
    ).not.toBeInTheDocument();
    expect(state.request).not.toHaveBeenCalled();
  });

  it("blocks a selected replacement after create-document is revoked", () => {
    const document = {
      id: "doc-a",
      fileName: "identity.pdf",
      reviewVersion: 1,
      status: "CORRECTION_REQUIRED",
    } as PatientDocument;
    const props = {
      bookingId: "booking-a",
      document,
      onReplaced: vi.fn(),
      onRefresh: vi.fn(),
    };
    const view = render(<DocumentReplacement {...props} />);
    fireEvent.change(screen.getByLabelText("Replacement for identity.pdf"), {
      target: {
        files: [
          new File(["pdf"], "corrected.pdf", { type: "application/pdf" }),
        ],
      },
    });
    state.denied.add("create:document");
    view.rerender(<DocumentReplacement {...props} />);
    const send = screen.getByRole("button", { name: "Send replacement" });
    expect(send).toBeDisabled();
    fireEvent.click(send);
    expect(state.request).not.toHaveBeenCalled();
  });

  it("hides a cached signed URL and disables download after read-document is revoked", async () => {
    state.request.mockResolvedValue({
      url: "https://storage.example.test/private",
      expiresInSeconds: 300,
    });
    const view = render(
      <PatientDocumentLink bookingId="booking-a" documentId="doc-a" />,
    );
    fireEvent.click(screen.getByRole("button", { name: "View document" }));
    await waitFor(() =>
      expect(
        screen.getByRole("link", { name: "Open document securely ↗" }),
      ).toBeInTheDocument(),
    );
    state.denied.add("read:document");
    state.request.mockClear();
    view.rerender(
      <PatientDocumentLink bookingId="booking-a" documentId="doc-a" />,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "View document" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Download" })).toBeDisabled();
    expect(state.request).not.toHaveBeenCalled();
  });
});
