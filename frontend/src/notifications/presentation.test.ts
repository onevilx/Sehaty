import { afterEach, describe, expect, it } from "vitest";
import i18n from "../i18n";
import type { Notification } from "./NotificationProvider";
import { notificationDestination, notificationTitle } from "./presentation";

const action: Notification = {
  id: "n",
  userId: "actor",
  type: "action.completed",
  payload: { entity: "document", action: "deleted" },
  isRead: false,
  createdAt: "2026-11-20T00:00:00Z",
};
afterEach(() => i18n.changeLanguage("en"));
describe("Notification summaries and destinations", () => {
  it("gives Admin the existing authorized booking-review route", () => {
    expect(
      notificationDestination(
        {
          ...action,
          type: "booking.submitted",
          payload: { bookingId: "booking/a" },
        },
        "admin",
      ),
    ).toBe("/reception/reviews/booking%2Fa");
  });
  it.each([
    ["en", "Deleted: Document"],
    ["ar", "تم الحذف: المستند"],
    ["fr", "Suppression effectuée : Document"],
  ])(
    "renders safe CRUD summaries in %s for any workspace",
    async (language, expected) => {
      await i18n.changeLanguage(language);
      expect(notificationTitle(action, i18n.t.bind(i18n), true)).toBe(expected);
      expect(notificationDestination(action, "admin")).toBeNull();
    },
  );
  it("opens only the correct chat workspace and encodes the booking identifier", () => {
    const message = {
      ...action,
      type: "chat.message.created",
      payload: { bookingId: "booking/a" },
    };
    expect(notificationDestination(message, "patient")).toBe(
      "/chat?bookingId=booking%2Fa",
    );
    expect(notificationDestination(message, "receptionist")).toBe(
      "/reception/messages?bookingId=booking%2Fa",
    );
    expect(notificationDestination(message, "doctor")).toBeNull();
    expect(notificationDestination(message, "admin")).toBeNull();
  });
});
