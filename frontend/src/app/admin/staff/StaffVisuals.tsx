import * as RadioGroup from "@radix-ui/react-radio-group";
import { useTranslation } from "react-i18next";
import { SAvatar } from "../../../components/ui/SAvatar";
import { AdminIcon, AdminSelect } from "../shared/AdminControls";
import type { StaffRole } from "../shared/clinic.types";
import type { ClinicMember } from "../shared/clinic.types";
import person from "../../../assets/admin-staff/person.svg";
import account from "../../../assets/admin-staff/account.svg";
import remove from "../../../assets/admin-staff/remove.svg";
import find from "../../../assets/admin-staff/find.svg";
import alert from "../../../assets/admin-staff/alert.svg";

const icons = { person, account, remove, find, alert };
export function StaffIcon({
  name,
}: {
  name:
    | keyof typeof icons
    | "more"
    | "search"
    | "close"
    | "chevron"
    | "next"
    | "edit";
}) {
  return name in icons ? (
    <img
      className={`staff-icon staff-icon-${name}`}
      src={icons[name as keyof typeof icons]}
      alt=""
    />
  ) : (
    <AdminIcon
      name={name as "more" | "search" | "close" | "chevron" | "next" | "edit"}
    />
  );
}
export function StaffIdentity({
  user,
  size = 42,
}: {
  user: ClinicMember["user"];
  size?: number;
}) {
  const initials = user.fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase())
    .join("");
  return (
    <div className="staff-identity">
      <SAvatar
        initials={initials}
        src={user.avatarUrl}
        size={size}
        style={{
          background: "var(--staff-calm)",
          color: "var(--doctor-forest)",
          fontFamily: "inherit",
          fontSize: 14,
          fontWeight: 500,
        }}
      />
      <div>
        <strong dir="auto">{user.fullName}</strong>
        <bdi>{user.email}</bdi>
      </div>
    </div>
  );
}
export function StaffSelect(props: React.ComponentProps<typeof AdminSelect>) {
  return (
    <AdminSelect
      {...props}
      className="staff-select"
      menuClassName="staff-controls staff-select-menu"
    />
  );
}
export const staffRoles: StaffRole[] = ["DOCTOR", "RECEPTIONIST", "ADMIN"];
export function StaffRoleSelector({
  value,
  onChange,
  disabled = false,
  error = false,
}: {
  value: string;
  onChange: (role: StaffRole) => void;
  disabled?: boolean;
  error?: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <RadioGroup.Root
      className="staff-role-options"
      value={value}
      onValueChange={(role) => onChange(role as StaffRole)}
      disabled={disabled}
      dir={i18n.dir()}
      aria-label={t("adminStaff.chooseRole")}
      aria-invalid={error || undefined}
      aria-describedby={error ? "staff-role-error" : undefined}
    >
      {staffRoles.map((role) => (
        <label key={role} className="staff-role-option">
          <RadioGroup.Item value={role} className="staff-radio">
            <RadioGroup.Indicator />
          </RadioGroup.Item>
          <span>
            <strong>{t(`adminStaff.roles.${role}`)}</strong>
            <small>
              {t(
                `adminStaff.roleHint${role === "ADMIN" ? "Admin" : role === "DOCTOR" ? "Doctor" : "Receptionist"}`,
              )}
            </small>
          </span>
        </label>
      ))}
    </RadioGroup.Root>
  );
}

