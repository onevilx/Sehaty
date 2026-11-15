import { useTranslation } from "react-i18next";
import { StatusBadge } from "../../../components/ui/StatusBadge";
import type { Resource, ResourceStatus } from "../shared/clinic.types";
import search from "../../../assets/admin-catalog/revision/search.svg";
import chevron from "../../../assets/admin-catalog/revision/chevron.svg";
import selectChevron from "../../../assets/admin-catalog/revision/select-chevron.svg";
import sort from "../../../assets/admin-catalog/revision/sort.svg";
import person from "../../../assets/admin-catalog/revision/person.svg";
import more from "../../../assets/admin-catalog/revision/more.svg";
import machine from "../../../assets/admin-catalog/revision/machine.svg";
import close from "../../../assets/admin-catalog/revision/close.svg";
import typeDoctor from "../../../assets/admin-catalog/revision/type-doctor.svg";
import typeMachine from "../../../assets/admin-catalog/revision/type-machine.svg";
import check from "../../../assets/admin-catalog/revision/check.svg";
import edit from "../../../assets/admin-catalog/revision/edit.svg";
import status from "../../../assets/admin-catalog/revision/status.svg";
import calendar from "../../../assets/admin-catalog/revision/calendar.svg";
import trash from "../../../assets/admin-catalog/revision/trash.svg";

const icons = {
  search: [search, 20],
  chevron: [chevron, 16],
  selectChevron: [selectChevron, 18],
  sort: [sort, 18],
  person: [person, 24],
  more: [more, 20],
  machine: [machine, 24],
  close: [close, 20],
  typeDoctor: [typeDoctor, 18],
  typeMachine: [typeMachine, 18],
  check: [check, 16],
  edit: [edit, 17],
  status: [status, 17],
  calendar: [calendar, 17],
  trash: [trash, 17],
} as const;
export type CatalogIconName = keyof typeof icons;
export function CatalogIcon({ name }: { name: CatalogIconName }) {
  const [src, size] = icons[name];
  return (
    <img className="catalog-icon" src={src} width={size} height={size} alt="" />
  );
}
export const RESOURCE_STATUSES: ResourceStatus[] = [
  "ONLINE",
  "OFFLINE",
  "PAUSED",
  "MAINTENANCE",
  "BROKEN",
  "RETIRED",
];
export function ResourceAvatar({ type }: { type: Resource["type"] }) {
  return (
    <span
      className={`catalog-avatar catalog-avatar-${type.toLowerCase()}`}
      aria-hidden="true"
    >
      <CatalogIcon name={type === "DOCTOR" ? "person" : "machine"} />
    </span>
  );
}
export function ResourceStatusBadge({ status }: { status: ResourceStatus }) {
  const { t } = useTranslation();
  return (
    <span className={`catalog-status catalog-status-${status.toLowerCase()}`}>
      <StatusBadge
        status={status}
        label={t(`catalog.statusLabels.${status}`)}
        icon={<span className="catalog-status-dot" aria-hidden="true" />}
        style={{
          background: "var(--catalog-status-bg)",
          color: "var(--catalog-status-text)",
          border: 0,
          borderRadius: 14,
          fontSize: 12,
          fontWeight: 500,
          padding: "5px 10px",
          whiteSpace: "nowrap",
        }}
      />
    </span>
  );
}
export function restoreCatalogFocus(
  opener: HTMLElement | null,
  resourceId?: string,
) {
  const row = Array.from(
    document.querySelectorAll<HTMLElement>(".catalog-table [data-resource-id]"),
  ).find((item) => item.dataset.resourceId === resourceId);
  const target = opener?.isConnected
    ? opener
    : (row?.querySelector<HTMLElement>(".catalog-row-trigger") ??
      document.querySelector<HTMLElement>(".catalog-heading button"));
  target?.focus();
}
