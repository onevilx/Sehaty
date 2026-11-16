import { usePatientTranslation } from "../../i18n/patient";
import chevron from "../../assets/find-care/chevron.svg";
import type { ResourceSort, ResourceTypeFilter } from "./search-types";

interface CareFiltersProps {
  type: ResourceTypeFilter;
  sort: ResourceSort;
  id: string;
  onChange: (key: "type" | "sort", value: string) => void;
}

export default function CareFilters({
  type,
  sort,
  id,
  onChange,
}: CareFiltersProps) {
  const { text } = usePatientTranslation();
  const choices: { value: ResourceTypeFilter; label: string }[] = [
    { value: "", label: text("All") },
    { value: "DOCTOR", label: text("Doctors") },
    { value: "MACHINE", label: text("Machines") },
  ];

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
              onClick={() => onChange("type", choice.value)}
            >
              {choice.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="care-sort">
        <label htmlFor={id}>{text("Sort by")}</label>
        <div className="care-select">
          <select
            id={id}
            value={sort}
            onChange={(event) => onChange("sort", event.target.value)}
          >
            <option value="name">{text("Name A–Z")}</option>
            <option value="avgServiceMin">
              {text("Shortest appointment")}
            </option>
          </select>
          <img src={chevron} alt="" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
