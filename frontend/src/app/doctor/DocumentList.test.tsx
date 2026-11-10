import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentList } from "./DocumentList";

const request = vi.hoisted(() => vi.fn());
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => request,
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
const document = {
  id: "document-a",
  fileName: "Results.pdf",
  status: "APPROVED",
  docType: "RESULTS",
};
let tab: {
  opener: unknown;
  location: { replace: ReturnType<typeof vi.fn> };
  close: ReturnType<typeof vi.fn>;
};
beforeEach(() => {
  request.mockReset();
  tab = { opener: {}, location: { replace: vi.fn() }, close: vi.fn() };
  vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Private doctor document previews", () => {
  it("requests an authorized signed URL and opens it without an opener", async () => {
    request.mockResolvedValue({
      url: "https://localhost/sehaty-documents/results.pdf?signature=test",
    });
    render(<DocumentList bookingId="booking-a" documents={[document]} />);
    fireEvent.click(
      screen.getByRole("button", { name: "doctor.previewDocument" }),
    );
    await waitFor(() =>
      expect(tab.location.replace).toHaveBeenCalledWith(
        "https://localhost/sehaty-documents/results.pdf?signature=test",
      ),
    );
    expect(request).toHaveBeenCalledWith(
      "/booking/booking-a/staff/documents/document-a",
    );
    expect(tab.opener).toBeNull();
  });
  it.each(["javascript:alert(1)", "data:text/html,example"])(
    "rejects unsafe preview URLs: %s",
    async (url) => {
      request.mockResolvedValue({ url });
      render(<DocumentList bookingId="booking-a" documents={[document]} />);
      fireEvent.click(
        screen.getByRole("button", { name: "doctor.previewDocument" }),
      );
      await screen.findByRole("alert");
      expect(tab.close).toHaveBeenCalled();
      expect(tab.location.replace).not.toHaveBeenCalled();
    },
  );
  it("closes the empty tab and permits retry when authorization fails", async () => {
    request.mockRejectedValue(new Error("Forbidden"));
    render(<DocumentList bookingId="booking-a" documents={[document]} />);
    fireEvent.click(
      screen.getByRole("button", { name: "doctor.previewDocument" }),
    );
    await screen.findByRole("alert");
    expect(tab.close).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "doctor.previewDocument" }),
    ).toBeEnabled();
  });
});
