import type { TFunction } from "i18next";
import type { Notification } from "./NotificationProvider";

export function notificationTitle(item: Notification, t: TFunction, receptionist: boolean) {
  return receptionist
    ? t(`notifications.types.${item.type.replaceAll(".", "_")}.title`, {
        ns: "reception", defaultValue: t("notifications.update"),
      })
    : t(`notificationTypes.${item.type}`, { defaultValue: t("notifications.update") });
}

export function notificationDestination(item: Notification, role: string) {
  const id = item.payload.bookingId;
  if (!id) return null;
  const bookingId = encodeURIComponent(id);
  if (role === "receptionist") return `/reception/reviews/${bookingId}`;
  if (role === "patient" && item.type !== "booking.submitted") {
    return item.type === "consultation.report.ready"
      ? `/visits/${bookingId}`
      : `/appointments?bookingId=${bookingId}`;
  }
  return null;
}
