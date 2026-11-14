import * as Select from "@radix-ui/react-select";
import { useTranslation } from "react-i18next";
import { SAvatar } from "../../../components/ui/SAvatar";
import type { AdminUserListItem } from "./users.types";
import more from "../../../assets/admin-users/more.svg";
import search from "../../../assets/admin-users/search.svg";
import chevron from "../../../assets/admin-users/chevron.svg";
import sort from "../../../assets/admin-users/sort.svg";
import close from "../../../assets/admin-users/close.svg";
import next from "../../../assets/admin-users/next.svg";
import edit from "../../../assets/admin-users/edit.svg";
import trash from "../../../assets/admin-users/trash.svg";
import menuRoles from "../../../assets/admin-users/menu-roles.svg";
import menuEdit from "../../../assets/admin-users/menu-edit.svg";
import menuTrash from "../../../assets/admin-users/menu-trash.svg";

const icons = {
  more,
  search,
  chevron,
  sort,
  close,
  next,
  edit,
  trash,
  menuRoles,
  menuEdit,
  menuTrash,
};
export function UsersIcon({ name }: { name: keyof typeof icons }) {
  return (
    <img className={`users-icon users-icon-${name}`} src={icons[name]} alt="" />
  );
}
export function UserAvatar({
  user,
  size = 42,
}: {
  user: AdminUserListItem;
  size?: number;
}) {
  const initials = user.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toLocaleUpperCase())
    .join("");
  return (
    <SAvatar
      initials={initials}
      src={user.avatar_url}
      alt=""
      size={size}
      style={{
        background: "#e8efe5",
        color: "#104f46",
        fontFamily: "inherit",
        fontSize: size === 42 ? 14 : 22,
        fontWeight: 700,
      }}
    />
  );
}
export function UserRoles({ roles }: { roles: AdminUserListItem["roles"] }) {
  const { t } = useTranslation();
  return (
    <div className="users-roles">
      {roles.length ? (
        roles.map((role) => (
          <span key={role}>{t(`adminUsers.role.${role}`)}</span>
        ))
      ) : (
        <span>{t("adminUsers.noRoles")}</span>
      )}
    </div>
  );
}
export function UsersSelect({
  id,
  label,
  value,
  onChange,
  options,
  sorted = false,
  disabled = false,
  className = "",
  menuClassName = "",
  chevronIcon,
  triggerProps,
}: {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  sorted?: boolean;
  disabled?: boolean;
  className?: string;
  menuClassName?: string;
  chevronIcon?: React.ReactNode;
  triggerProps?: Pick<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    "aria-invalid" | "aria-describedby"
  >;
}) {
  const { i18n } = useTranslation();
  return (
    <Select.Root
      value={value}
      onValueChange={onChange}
      dir={i18n.dir()}
      disabled={disabled}
    >
      <Select.Trigger
        id={id}
        className={`users-select ${className}`}
        aria-label={label}
        {...triggerProps}
      >
        {sorted && <UsersIcon name="sort" />}
        <Select.Value />
        <Select.Icon>{chevronIcon ?? <UsersIcon name="chevron" />}</Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className={`doctor-theme users-controls users-select-menu ${menuClassName}`}
          position="popper"
          sideOffset={6}
          collisionPadding={12}
        >
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item
                className="users-select-option"
                value={option.value}
                key={option.value}
              >
                <Select.ItemText>{option.label}</Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
