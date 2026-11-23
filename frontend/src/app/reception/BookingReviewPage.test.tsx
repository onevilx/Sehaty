import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import i18n from "../../i18n";
import BookingReviewPage from "./BookingReviewPage";

const mocks = vi.hoisted(() => {
  const socketListeners: Record<string, (payload?: unknown) => void> = {};
  const socket = {
    connected: true,
    on: vi.fn((event: string, handler: (payload?: unknown) => void) => {
      socketListeners[event] = handler;
    }),
    off: vi.fn((event: string) => {
      delete socketListeners[event];
    }),
  };

  return {
    authenticatedRequest: vi.fn(),
    refreshReview: vi.fn(),
    socket,
    socketListeners,
    useAuth: vi.fn(),
    useBookingReview: vi.fn(),
    useReceptionReviews: vi.fn(),
  };
});

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.authenticatedRequest,
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("../../hooks/useSocket", () => ({
  useSocket: () => mocks.socket,
}));

vi.mock("./useBookingReview", () => ({
  useBookingReview: mocks.useBookingReview,
}));

vi.mock("./useReceptionReviews", () => ({
  useReceptionReviews: mocks.useReceptionReviews,
}));

vi.mock("react-pdf", () => ({
  pdfjs: { GlobalWorkerOptions: {} },
  Document: ({ children }: { children: ReactNode }) => (
    <div data-testid="pdf-document">{children}</div>
  ),
  Page: () => <div data-testid="pdf-page" />,
}));

const review = {
  booking: {
    id: "booking-1",
    patientId: "patient-1",
    resourceId: "resource-1",
    slotId: "slot-1",
    type: "consultation",
    reason: null,
    rejectionReason: null,
    status: "SUBMITTED",
    createdAt: "2026-11-12T09:00:00.000Z",
  },
  patient: {
    id: "patient-1",
    fullName: "Amina Test",
  },
  resource: {
    id: "resource-1",
    clinicId: "clinic-1",
    name: "Dr Test",
    type: "doctor",
  },
  slot: {
    id: "slot-1",
    resourceId: "resource-1",
    startAt: "2026-11-13T10:00:00.000Z",
    endAt: "2026-11-13T10:30:00.000Z",
    status: "BOOKED",
  },
  documents: [
    {
      id: "document-1",
      docType: "ID",
      fileName: "identity.pdf",
      mimeType: "application/pdf",
      status: "PENDING",
      correctionReason: null,
      reviewVersion: 3,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: "2026-11-12T09:00:00.000Z",
    },
  ],
};

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

function renderPage() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={["/reception/reviews/booking-1"]}>
        <LocationProbe />
        <Routes>
          <Route
            path="/reception/reviews/:bookingId"
            element={<BookingReviewPage />}
          />
          <Route path="/reception/reviews" element={<div>Review Inbox</div>} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

describe("BookingReviewPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    await i18n.changeLanguage("en");
    mocks.socket.connected = true;
    mocks.useAuth.mockReturnValue({
      accessToken: "access-token",
      hasPermission: vi.fn().mockReturnValue(true),
    });
    mocks.useBookingReview.mockReturnValue({
      review,
      isLoading: false,
      errorMessage: null,
      refreshReview: mocks.refreshReview,
    });
    mocks.useReceptionReviews.mockReturnValue({
      bookings: [{ id: "booking-0" }, { id: "booking-1" }, { id: "booking-2" }],
    });
    mocks.authenticatedRequest.mockImplementation((path: string) => {
      if (path === "/booking/booking-1/staff/documents/document-1") {
        return Promise.resolve({
          url: "https://example.test/identity.pdf",
          expiresInSeconds: 3600,
        });
      }

      return Promise.resolve({});
    });

    vi.stubGlobal(
      "ResizeObserver",
      class ResizeObserver {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders booking details and navigates through the review queue", () => {
    renderPage();

    expect(screen.getByRole("heading", { name: "Amina Test" })).toBeVisible();
    expect(screen.getAllByText("Identity document")).toHaveLength(2);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByTestId("location")).toHaveTextContent(
      "/reception/reviews/booking-2",
    );
  });

  it("accepts a submitted document and approves the booking", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Mark accepted" }));

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/booking/booking-1/actions",
        {
          method: "POST",
          body: JSON.stringify({
            action: "start_review",
            expectedStatus: "SUBMITTED",
          }),
        },
      );
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/booking/booking-1/staff/documents/document-1/review",
        {
          method: "POST",
          body: JSON.stringify({
            action: "accept",
            expectedVersion: 3,
          }),
        },
      );
    });

    const approveButton = screen.getByRole("button", {
      name: "Approve booking",
    });
    expect(approveButton).toBeEnabled();
    fireEvent.click(approveButton);

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/reviews/booking-1/action",
        {
          method: "POST",
          body: JSON.stringify({ action: "approve" }),
        },
      );
    });
  });

  it("keeps a completed review read-only", () => {
    mocks.useBookingReview.mockReturnValue({
      review: {
        ...review,
        booking: { ...review.booking, status: "APPROVED" },
        documents: [
          {
            ...review.documents[0],
            status: "APPROVED",
          },
        ],
      },
      isLoading: false,
      errorMessage: null,
      refreshReview: mocks.refreshReview,
    });

    renderPage();

    expect(screen.getByText("Booking approved")).toBeVisible();
    expect(screen.getByRole("button", { name: "Reject" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Approve booking" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Accepted" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Request correction" }),
    ).toBeDisabled();
  });

  it("submits the trimmed rejection explanation through the protected review action", async () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Reason for rejecting this booking",
      }),
      {
        target: {
          value: "  The requested visit cannot be supported safely.  ",
        },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm rejection" }));

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/reviews/booking-1/action",
        {
          method: "POST",
          body: JSON.stringify({
            action: "reject",
            reason: "The requested visit cannot be supported safely.",
          }),
        },
      );
    });
  });

  it("shows the committed rejection explanation separately from the appointment reason", () => {
    mocks.useBookingReview.mockReturnValue({
      review: {
        ...review,
        booking: {
          ...review.booking,
          status: "REJECTED",
          reason: "The patient requested a dermatology consultation.",
          rejectionReason: "This clinic does not provide dermatology visits.",
        },
      },
      isLoading: false,
      errorMessage: null,
      refreshReview: mocks.refreshReview,
    });

    renderPage();

    expect(
      screen.getByText("The patient requested a dermatology consultation."),
    ).toBeVisible();
    expect(
      screen.getByText("This clinic does not provide dermatology visits."),
    ).toBeVisible();
  });

  it("shows a safe fallback for historical rejected bookings without a saved explanation", () => {
    mocks.useBookingReview.mockReturnValue({
      review: {
        ...review,
        booking: {
          ...review.booking,
          status: "REJECTED",
          rejectionReason: null,
        },
      },
      isLoading: false,
      errorMessage: null,
      refreshReview: mocks.refreshReview,
    });

    renderPage();

    expect(
      screen.getByText("No rejection explanation was recorded."),
    ).toBeVisible();
  });

  it("disables review and chat actions when permissions are removed", () => {
    mocks.useAuth.mockReturnValue({
      accessToken: "access-token",
      hasPermission: vi.fn().mockReturnValue(false),
    });

    renderPage();

    expect(
      screen.getByRole("button", { name: "Message patient" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Mark accepted" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Request correction" }),
    ).toBeDisabled();
  });

  it("reflects the real socket connection state", () => {
    mocks.socket.connected = false;
    renderPage();

    expect(screen.getByText("Reconnecting")).toBeVisible();

    act(() => {
      mocks.socketListeners.connect?.();
    });

    expect(screen.getByText("Connected")).toBeVisible();
    expect(mocks.refreshReview).toHaveBeenCalled();
  });

  it("refreshes only when the open booking receives a realtime update", () => {
    renderPage();

    act(() => {
      mocks.socketListeners["booking.updated"]?.({
        bookingId: "another-booking",
        resourceId: "resource-1",
        status: "APPROVED",
      });
    });
    expect(mocks.refreshReview).not.toHaveBeenCalled();

    act(() => {
      mocks.socketListeners["booking.updated"]?.({
        bookingId: "booking-1",
        resourceId: "resource-1",
        status: "APPROVED",
      });
    });
    expect(mocks.refreshReview).toHaveBeenCalledTimes(1);
  });
});
