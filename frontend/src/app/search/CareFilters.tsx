import { useId } from "react";
import * as Popover from "@radix-ui/react-popover";
import * as RadioGroup from "@radix-ui/react-radio-group";
import { usePatientTranslation } from "../../i18n/patient";
import chevron from "../../assets/find-care/chevron.svg";
import selectedCheck from "../../assets/patient-mobile/utility-selected.svg";
import type { ResourceSort, ResourceTypeFilter } from "./search-types";

interface CareFiltersProps {
  type: ResourceTypeFilter;
  sort: ResourceSort;
  inlineSort?: boolean;
  onTypeChange: (value: ResourceTypeFilter) => void;
  onSortChange: (value: ResourceSort) => void;
}

export default function CareFilters({
  type,
  sort,
  inlineSort = false,
  onTypeChange,
  onSortChange,
}: CareFiltersProps) {
  const { text, locale } = usePatientTranslation();
  const sortLabelId = useId();
  const sortValueId = useId();
  const sortHelpId = useId();
  const direction = locale.startsWith("ar") ? "rtl" : "ltr";
  const sortLabels: Record<ResourceSort, string> = {
    name: text("Name A–Z"),
    avgServiceMin: text("Shortest service duration"),
  };
  const choices: { value: ResourceTypeFilter; label: string }[] = [
    { value: "", label: text("All") },
    { value: "DOCTOR", label: text("Doctors") },
    { value: "MACHINE", label: text("Machines") },
  ];

  const sortOptions = (
    <RadioGroup.Root
      className="care-sort-options"
      orientation="vertical"
      dir={direction}
      aria-labelledby={sortLabelId}
      aria-describedby={sortHelpId}
      value={sort}
      onValueChange={(value) => onSortChange(value as ResourceSort)}
    >
      {Object.entries(sortLabels).map(([value, label]) => (
        <RadioGroup.Item
          key={value}
          value={value}
          className="shell-menu-action care-sort-option"
        >
          <span>{label}</span>
          <RadioGroup.Indicator asChild>
            <img src={selectedCheck} alt="" />
          </RadioGroup.Indicator>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
  const sortHelp = (
    <p className="care-sort-help" id={sortHelpId}>
      {text("Service duration is not waiting time or slot availability.")}
    </p>
  );

  return (
    <div className="care-filters">
      <fieldset>
        <legend>{text("Resource type")}</legend>
        <div className="care-type-options">
          {choices.map((choice) => (
            <button
              key={choice.value}
              type="button"
              aria-pressed={type === choice.value}
              onClick={() => onTypeChange(choice.value)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="care-sort">
        <p className="care-sort-label" id={sortLabelId}>
          {text("Sort by")}
        </p>
        {inlineSort ? (
          <>
            {sortOptions}
            {sortHelp}
          </>
        ) : (
          <Popover.Root modal>
            <Popover.Trigger
              className="care-sort-trigger"
              aria-labelledby={`${sortLabelId} ${sortValueId}`}
            >
              <span id={sortValueId}>{sortLabels[sort]}</span>
              <img src={chevron} alt="" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Content
                className="doctor-theme care-sort-panel"
                dir={direction}
                align="end"
                sideOffset={8}
                collisionPadding={12}
                aria-label={text("Sort resources")}
              >
                <h2>{text("Sort resources")}</h2>
                {sortOptions}
                {sortHelp}
                <Popover.Close className="shell-menu-action care-sort-done">
                  {text("Done")}
                </Popover.Close>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
      </div>
    </div>
  );
}

