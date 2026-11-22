import type { TFunction } from "i18next";
import type { Notification } from "./NotificationProvider";

export function notificationTitle(
  item: Notification,
  t: TFunction,
  receptionist: boolean,
) {
  if (item.type === "action.completed") {
    return t(`notifications.actions.${item.payload.action}`, {
      entity: t(`notifications.entities.${item.payload.entity}`, {
        defaultValue: t("notifications.update"),
      }),
      defaultValue: t("notifications.update"),
    });
  }
  if (item.type === "chat.message.created")
    return t("notificationTypes.chat.message.created");
  return receptionist
    ? t(`notifications.types.${item.type.replaceAll(".", "_")}.title`, {
        ns: "reception",
        defaultValue: t("notifications.update"),
      })
    : t(`notificationTypes.${item.type}`, {
        defaultValue: t("notifications.update"),
      });
}

export function notificationDestination(item: Notification, role: string) {
  const id = item.payload.bookingId;
  if (!id) return null;
  const bookingId = encodeURIComponent(id);
  if (item.type === "chat.message.created") {
    if (role === "patient") return `/chat?bookingId=${bookingId}`;
    if (role === "receptionist")
      return `/reception/messages?bookingId=${bookingId}`;
    // Admin has no patient/reception chat workspace; do not send them to a denied route.
    return null;
  }
  if (role === "receptionist" || role === "admin")
    return `/reception/reviews/${bookingId}`;
  if (role === "doctor")
    return item.type === "booking.cancelled"
      ? "/doctor"
      : `/doctor/consultations/${bookingId}`;
  if (role === "patient" && item.type !== "booking.submitted") {
    return item.type === "consultation.report.ready"
      ? `/visits/${bookingId}`
      : `/appointments?bookingId=${bookingId}`;
  }
  return null;
}
