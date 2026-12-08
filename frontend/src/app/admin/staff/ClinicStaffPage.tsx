import { Users } from "lucide-react";
import { EmptyState } from "../../../components/ui/EmptyState";
import { useAuth } from "../../../auth/AuthContext";
import { useMemo, useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ApiError } from "../../../api/api-client";
import { useAdminClinic } from "../../../components/layout/AdminLayout";
import { SButton } from "../../../components/ui/SButton";
import { SInput } from "../../../components/ui/FormField";
import { RefreshButton } from "../../../components/ui/RefreshButton";
import { Skeleton } from "../../../components/ui/InlineState";
import {
  StaffIcon,
  StaffIdentity,
  StaffSelect,
  staffRoles,
} from "./StaffVisuals";
import { StaffWorkspace, type StaffIntent } from "./StaffWorkspace";
import { linkedResources, useClinicStaff } from "./useClinicStaff";
import "../../../styles/admin-staff.css";

export default function ClinicStaffPage() {
  const { t, i18n } = useTranslation();
  const { hasPermission } = useAuth();
  const canCreate =
    hasPermission("create", "clinic_member") && hasPermission("read", "user");
  const canUpdate = hasPermission("update", "clinic_member");
  const canDelete = hasPermission("delete", "clinic_member");
  const clinic = useAdminClinic();
  const directory = useClinicStaff(clinic.data?.id);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [assignment, setAssignment] = useState("all");
  const [intent, setIntent] = useState<StaffIntent | null>(null);
  const [notice, setNotice] = useState("");
  const data = directory.data;
  const resourcesKnown = data?.resources !== null && Boolean(data);
  const rows = useMemo(() => {
    if (!data) return [];
    const search = query.trim().toLocaleLowerCase(i18n.language);
    const collator = new Intl.Collator(i18n.language, {
      sensitivity: "base",
      numeric: true,
    });
    return data.members
      .filter((member) => {
        const assigned = linkedResources(data, member.user.id).length > 0;
        return (
          (!search ||
            `${member.user.fullName} ${member.user.email}`
              .toLocaleLowerCase(i18n.language)
              .includes(search)) &&
          (role === "all" || member.staffRole === role) &&
          (!resourcesKnown ||
            assignment === "all" ||
            (assignment === "assigned"
              ? assigned
              : member.staffRole === "DOCTOR" && !assigned))
        );
      })
      .sort((a, b) => collator.compare(a.user.fullName, b.user.fullName));
  }, [data, query, role, assignment, resourcesKnown, i18n.language]);
  const loading = clinic.loading || directory.loading;
  const failed = clinic.error || directory.error;
  const filtered = Boolean(query || role !== "all" || assignment !== "all");
  const writable = !loading && !failed && Boolean(data && clinic.data);
  const denied =
    directory.error instanceof ApiError &&
    [401, 403].includes(directory.error.status);
  function open(next: StaffIntent) {
    setNotice("");
    setIntent(next);
  }
  function retry() {
    if (clinic.error) void clinic.reload();
    else void directory.reload();
  }
  function clear() {
    setQuery("");
    setRole("all");
    setAssignment("all");
  }
  const number = new Intl.NumberFormat(
    i18n.language.startsWith("ar") ? "ar-u-nu-arab" : i18n.language,
  ).format(rows.length);
  return (
    <section
      className="admin-staff staff-controls"
      aria-label={t("adminStaff.title")}
    >
      <header className="staff-heading">
        <div>
          <h1>{t("adminStaff.title")}</h1>
          <p>{t("adminStaff.subtitle")}</p>
        </div>
        <div className="admin-page-actions">
          <RefreshButton
            loading={loading}
            onClick={() => void directory.reload()}
          />
          <SButton
            disabled={!writable || !canCreate}
            onClick={() => open({ mode: "add" })}
          >
            {t("adminStaff.add")}
          </SButton>
        </div>
      </header>
      <div className="staff-toolbar">
        <form
          role="search"
          className="staff-search"
          onSubmit={(event) => event.preventDefault()}
        >
          <StaffIcon name="search" />
          <SInput
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t("adminStaff.search")}
            placeholder={t("adminStaff.searchPlaceholder")}
            maxLength={200}
          />
        </form>
        <StaffSelect
          label={t("adminStaff.roleFilter")}
          value={role}
          onChange={setRole}
          options={[
            { value: "all", label: t("adminStaff.allRoles") },
            ...staffRoles.map((value) => ({
              value,
              label: t(`adminStaff.roles.${value}`),
            })),
          ]}
        />
        <StaffSelect
          label={t("adminStaff.assignmentFilter")}
          value={resourcesKnown ? assignment : "all"}
          disabled={!resourcesKnown}
          onChange={setAssignment}
          options={["all", "assigned", "unassigned"].map((value) => ({
            value,
            label: t(
              `adminStaff.${value === "all" ? "allAssignments" : value}`,
            ),
          }))}
        />
      </div>
      {notice && (
        <p className="staff-toast" role="status">
          {notice}
        </p>
      )}
      {failed ? (
        <div className="staff-state" role="alert">
          <StaffIcon name="alert" />
          <h2>
            {t(denied ? "adminStaff.deniedTitle" : "adminStaff.loadFailed")}
          </h2>
          <p>
            {t(denied ? "adminStaff.deniedHint" : "adminStaff.loadFailedHint")}
          </p>
          <SButton onClick={retry}>{t("adminStaff.retry")}</SButton>
        </div>
      ) : !data ? (
        <div
          className="staff-loading"
          role="status"
          aria-label={t("adminStaff.loading")}
        >
          <Skeleton height="44px" />
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} height="64px" />
          ))}
        </div>
      ) : (
        <>
          {!resourcesKnown && (
            <div className="staff-assignment-warning" role="alert">
              <div>
                <strong>{t("adminStaff.assignmentFailed")}</strong>
                <p>{t("adminStaff.assignmentFailedHint")}</p>
              </div>
              <SButton
                variant="secondary"
                disabled={loading}
                onClick={() => void directory.reload()}
              >
                {t("adminStaff.retry")}
              </SButton>
            </div>
          )}
          {rows.length ? (
            <div
              className="staff-directory"
              role="region"
              aria-label={t("adminStaff.directory")}
              tabIndex={0}
              aria-busy={loading}
            >
              <table>
                <colgroup>
                  <col className="staff-col-person" />
                  <col className="staff-col-role" />
                  <col className="staff-col-resource" />
                  <col className="staff-col-actions" />
                </colgroup>
                <thead>
                  <tr>
                    {["member", "role", "assignment", "actions"].map(
                      (label) => (
                        <th scope="col" key={label}>
                          {t(`adminStaff.${label}`)}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((member) => (
                    <tr key={member.id}>
                      <td>
                        <button
                          type="button"
                          className="staff-person-button"
                          disabled={!writable}
                          onClick={() => open({ mode: "details", member })}
                          aria-label={t("adminStaff.detailsFor", {
                            name: member.user.fullName,
                          })}
                        >
                          <StaffIdentity user={member.user} />
                        </button>
                      </td>
                      <td>
                        <span className="staff-role-badge">
                          {t(`adminStaff.roles.${member.staffRole}`)}
                        </span>
                      </td>
                      <td>
                        {!resourcesKnown ? (
                          t("adminStaff.unknown")
                        ) : linkedResources(data, member.user.id).length ? (
                          t("adminStaff.assigned")
                        ) : member.staffRole === "DOCTOR" ? (
                          t("adminStaff.unassigned")
                        ) : (
                          <span aria-label={t("adminStaff.notApplicable")}>
                            —
                          </span>
                        )}
                      </td>
                      <td>
                        <DropdownMenu.Root dir={i18n.dir()}>
                          <DropdownMenu.Trigger asChild>
                            <button
                              type="button"
                              className="staff-more"
                              disabled={!writable}
                              aria-label={t("adminStaff.actionsFor", {
                                name: member.user.fullName,
                              })}
                            >
                              <StaffIcon name="more" />
                            </button>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              className="doctor-theme staff-controls staff-row-menu"
                              align="end"
                              sideOffset={5}
                              collisionPadding={12}
                            >
                              <DropdownMenu.Item
                                onSelect={() =>
                                  open({ mode: "details", member })
                                }
                              >
                                <StaffIcon name="person" />
                                {t("adminStaff.viewDetails")}
                              </DropdownMenu.Item>
                              <DropdownMenu.Item asChild>
                                <Link to="/admin/users">
                                  <StaffIcon name="account" />
                                  {t("adminStaff.account")}
                                </Link>
                              </DropdownMenu.Item>
                              <DropdownMenu.Item
                                disabled={!canUpdate}
                                onSelect={() => open({ mode: "role", member })}
                              >
                                <StaffIcon name="edit" />
                                {t("adminStaff.changeRole")}
                              </DropdownMenu.Item>
                              <DropdownMenu.Item
                                className="staff-danger"
                                disabled={!canDelete}
                                onSelect={() =>
                                  open({ mode: "remove", member })
                                }
                              >
                                <StaffIcon name="remove" />
                                {t("adminStaff.remove")}
                              </DropdownMenu.Item>
                            </DropdownMenu.Content>
                          </DropdownMenu.Portal>
                        </DropdownMenu.Root>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : filtered && !loading && !directory.error ? (
            <EmptyState
              density="compact"
              icon={<Users />}
              title={t("adminStaff.noResults")}
              message={t("adminStaff.noResultsHint")}
              action={{ label: t("adminStaff.clear"), onClick: clear }}
            />
          ) : null}
          <footer className="staff-results">
            <span role="status">
              {t("adminStaff.count", { count: rows.length, number })}
            </span>
          </footer>
          {!filtered && !loading && !directory.error &&
            (data.members.length === 0 ||
              (data.members.length === 1 &&
                data.members[0].staffRole === "ADMIN")) && (
              <EmptyState
                density="compact"
                icon={<Users />}
                title={t("adminStaff.bootstrapTitle")}
                message={t("adminStaff.bootstrapHint")}
                action={writable && canCreate ? {
                  label: t("adminStaff.addStaff"),
                  onClick: () => open({ mode: "add" }),
                } : undefined}
              />
            )}
        </>
      )}
      {intent && clinic.data && (
        <StaffWorkspace
          key={
            intent.mode === "add" ? "add" : `${intent.member.id}:${intent.mode}`
          }
          intent={intent}
          clinic={clinic.data}
          directory={directory}
          onClose={() => setIntent(null)}
          onOpenMember={(member) => setIntent({ mode: "details", member })}
          onSuccess={(message) => {
            setNotice(message);
            setIntent(null);
          }}
        />
      )}
    </section>
  );
}

