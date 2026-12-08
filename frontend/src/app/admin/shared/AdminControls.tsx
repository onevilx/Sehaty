import "../../../styles/admin-controls.css";
import * as Select from "@radix-ui/react-select";
import { IdentityLabel } from "../../../components/ui/IdentityAvatar";
import { useTranslation } from "react-i18next";
import more from "../../../assets/admin-controls/more.svg";
import search from "../../../assets/admin-controls/search.svg";
import chevron from "../../../assets/admin-controls/chevron.svg";
import sort from "../../../assets/admin-controls/sort.svg";
import close from "../../../assets/admin-controls/close.svg";
import next from "../../../assets/admin-controls/next.svg";
import edit from "../../../assets/admin-controls/edit.svg";

const icons = {
  more,
  search,
  chevron,
  sort,
  close,
  next,
  edit,
};
export function AdminIcon({ name }: { name: keyof typeof icons }) {
  return (
    <img
      className={`admin-control-icon admin-control-icon-${name}`}
      src={icons[name]}
      alt=""
    />
  );
}
export interface AdminSelectOption<T extends string = string> {
  value: T;
  label: string;
  identity?: { avatarUrl?: string | null; type?: string | null };
}

export function AdminSelect({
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
  options: AdminSelectOption[];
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
        className={`admin-select ${className}`}
        aria-label={label}
        {...triggerProps}
      >
        {sorted && <AdminIcon name="sort" />}
        <Select.Value />
        <Select.Icon>{chevronIcon ?? <AdminIcon name="chevron" />}</Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className={`doctor-theme admin-controls admin-select-menu ${menuClassName}`}
          position="popper"
          sideOffset={6}
          collisionPadding={12}
        >
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item
                className="admin-select-option"
                value={option.value}
                textValue={option.label}
                key={option.value}
              >
                <Select.ItemText>
                  {option.identity ? (
                    <IdentityLabel
                      name={option.label}
                      src={option.identity.avatarUrl}
                      type={option.identity.type}
                      size={24}
                    />
                  ) : option.label}
                </Select.ItemText>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

