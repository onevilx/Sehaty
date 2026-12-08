import analytics from "../../assets/admin-roles/analytics.svg";
import booking from "../../assets/admin-roles/booking.svg";
import chat from "../../assets/admin-roles/chat.svg";
import clinicMember from "../../assets/admin-roles/clinic_member.svg";
import document from "../../assets/admin-roles/document.svg";
import notification from "../../assets/admin-roles/notification.svg";
import permission from "../../assets/admin-roles/permission.svg";
import profile from "../../assets/admin-roles/profile.svg";
import queue from "../../assets/admin-roles/queue.svg";
import resource from "../../assets/admin-roles/resource.svg";
import review from "../../assets/admin-roles/review.svg";
import role from "../../assets/admin-roles/role.svg";
import schedule from "../../assets/admin-roles/schedule.svg";
import slot from "../../assets/admin-roles/slot.svg";
import person from "../../assets/admin-roles/person.svg";
import admin from "../../assets/admin-roles/admin.svg";
import receptionist from "../../assets/admin-roles/receptionist.svg";

export const roleIcons: Record<string, string> = {
  admin,
  doctor: person,
  patient: person,
  receptionist,
};
export const permissionIcons: Record<string, string> = {
  analytics,
  booking,
  chat,
  clinic_member: clinicMember,
  document,
  notification,
  permission,
  profile,
  queue,
  resource,
  review,
  role,
  schedule,
  slot,
  user: clinicMember,
};
export const fallbackRoleIcon = person;
export const fallbackPermissionIcon = permission;

