import { IdentityLabel } from "../../../components/ui/IdentityAvatar";
import * as Select from "@radix-ui/react-select";
import { useTranslation } from "react-i18next";
import { CatalogIcon, type CatalogIconName } from "./CatalogVisuals";

export function CatalogSelect({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
  icon,
  className = "",
  field = false,
}: {
  id?: string;
  label: string;
  value: string;
  options: {
    value: string;
    label: string;
    disabled?: boolean;
    avatarUrl?: string | null;
  }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  icon?: CatalogIconName;
  className?: string;
  field?: boolean;
}) {
  const { i18n } = useTranslation();
  return (
    <Select.Root
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      dir={i18n.dir()}
    >
      <Select.Trigger
        id={id}
        aria-label={label}
        className={`catalog-select-trigger ${className}`}
      >
        {icon && <CatalogIcon name={icon} />}
        <Select.Value />
        <Select.Icon>
          <CatalogIcon name={field ? "selectChevron" : "chevron"} />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="doctor-theme catalog-controls catalog-select-menu"
          position="popper"
          align="end"
          sideOffset={6}
          collisionPadding={12}
        >
          <Select.Viewport>
            {options.map((option) => (
              <Select.Item
                key={option.value}
                value={option.value}
                textValue={option.label}
                disabled={option.disabled}
                className="catalog-select-option"
              >
                <Select.ItemText>
                  {option.avatarUrl === undefined ? (
                    option.label
                  ) : (
                    <IdentityLabel
                      name={option.label}
                      src={option.avatarUrl}
                      size={24}
                    />
                  )}
                </Select.ItemText>
                <Select.ItemIndicator>
                  <CatalogIcon name="check" />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

