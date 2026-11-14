import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useTranslation } from "react-i18next";
import { useAdminClinic } from "../../../components/layout/AdminLayout";
import { InlineState } from "../../../components/ui/InlineState";
import { SButton } from "../../../components/ui/SButton";
import { SInput } from "../../../components/ui/FormField";
import { RefreshButton } from "../../../components/ui/RefreshButton";
import { useLoad } from "../../../hooks/useLoad";
import type { ClinicMember } from "../shared/clinic.types";
import { useUsersDirectory } from "./useUsersDirectory";
import { UserDetailsDrawer, type UserDrawerMode } from "./UserDetailsDrawer";
import { UserAvatar, UserRoles, UsersIcon, UsersSelect } from "./UsersVisuals";
import "../../../styles/admin-users.css";

const PAGE_SIZE = 20;
export default function UsersPage() {
  const { t, i18n } = useTranslation();
  const [params, setParams] = useSearchParams();
  const clinic = useAdminClinic();
  const directory = useUsersDirectory();
  const members = useLoad<ClinicMember[]>("/clinic/members");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [membership, setMembership] = useState("all");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<{
    id: string;
    mode: UserDrawerMode;
  } | null>(() =>
    params.get("userId") ? { id: params.get("userId")!, mode: "view" } : null,
  );
  const membershipKnown = Boolean(members.data && !members.error);
  const memberIds = useMemo(
    () => new Set((members.data ?? []).map((member) => member.user.id)),
    [members.data],
  );
  const rows = useMemo(() => {
    const search = query.trim().toLocaleLowerCase(i18n.language);
    const collator = new Intl.Collator(i18n.language, {
      sensitivity: "base",
      numeric: true,
    });
    return (directory.data ?? [])
      .filter(
        (user) =>
          (!search ||
            `${user.full_name} ${user.email}`
              .toLocaleLowerCase(i18n.language)
              .includes(search)) &&
          (role === "all" || user.roles.some((item) => item === role)) &&
          (membership === "all" ||
            !membershipKnown ||
            memberIds.has(user.id) === (membership === "member")),
      )
      .sort((a, b) =>
        sort === "email"
          ? collator.compare(a.email, b.email)
          : (sort === "nameDesc" ? -1 : 1) *
            collator.compare(a.full_name, b.full_name),
      );
  }, [
    directory.data,
    query,
    role,
    membership,
    membershipKnown,
    memberIds,
    sort,
    i18n.language,
  ]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const visible = rows.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const number = (value: number) =>
    new Intl.NumberFormat(
      i18n.language.startsWith("ar") ? "ar-u-nu-arab" : i18n.language,
    ).format(value);
  function filter(setter: (value: string) => void, value: string) {
    setter(value);
    setPage(1);
  }
  function clear() {
    setQuery("");
    setRole("all");
    setMembership("all");
    setPage(1);
  }
  const filtered = Boolean(query || role !== "all" || membership !== "all");
  const loading = directory.loading || members.loading;
  return (
    <section
      className="admin-users users-controls"
      aria-label={t("adminUsers.title")}
    >
      <header className="users-heading">
        <div>
          <h1>{t("adminUsers.title")}</h1>
          <p>{t("adminUsers.subtitle")}</p>
        </div>
        <RefreshButton
          loading={loading}
          onClick={() => {
            directory.reload();
            void members.reload();
          }}
        />
      </header>
      <div className="users-toolbar">
        <form
          className="users-search"
          role="search"
          onSubmit={(event) => event.preventDefault()}
        >
          <UsersIcon name="search" />
          <SInput
            type="search"
            aria-label={t("adminUsers.search")}
            placeholder={t("adminUsers.searchPlaceholder")}
            maxLength={100}
            value={query}
            onChange={(event) => filter(setQuery, event.target.value)}
          />
        </form>
        <UsersSelect
          label={t("adminUsers.applicationRoles")}
          value={role}
          onChange={(value) => filter(setRole, value)}
          options={[
            { value: "all", label: t("adminUsers.allRoles") },
            ...["patient", "doctor", "receptionist", "admin"].map((value) => ({
              value,
              label: t(`adminUsers.role.${value}`),
            })),
          ]}
        />
        <UsersSelect
          label={t("adminUsers.membership")}
          value={membershipKnown ? membership : "all"}
          disabled={!membershipKnown}
          onChange={(value) => filter(setMembership, value)}
          options={[
            { value: "all", label: t("adminUsers.allUsers") },
            { value: "member", label: t("adminUsers.membersOnly") },
            { value: "nonMember", label: t("adminUsers.nonMembers") },
          ]}
        />
        <UsersSelect
          label={t("adminUsers.sort")}
          value={sort}
          onChange={(value) => filter(setSort, value)}
          sorted
          options={[
            { value: "name", label: t("adminUsers.sortName") },
            { value: "nameDesc", label: t("adminUsers.sortNameDesc") },
            { value: "email", label: t("adminUsers.sortEmail") },
          ]}
        />
      </div>
      <div className="users-notices" aria-live="polite">
        {directory.error && (
          <InlineState
            type="error"
            title={t("adminUsers.loadFailed")}
            action={{ label: t("common.retry"), onClick: directory.reload }}
          />
        )}
        {members.error && (
          <p>
            {t("adminUsers.membershipFailed")}{" "}
            <button
              className="users-text-button"
              onClick={() => void members.reload()}
            >
              {t("common.retry")}
            </button>
          </p>
        )}
      </div>
      {directory.loading && !directory.data ? (
        <InlineState type="loading" />
      ) : (
        directory.data && (
          <>
            {!rows.length ? (
              <InlineState
                type="empty"
                title={t(
                  filtered ? "adminUsers.noResults" : "adminUsers.empty",
                )}
                message={t(
                  filtered
                    ? "adminUsers.noResultsHint"
                    : "adminUsers.emptyHint",
                )}
                action={
                  filtered
                    ? { label: t("adminUsers.clear"), onClick: clear }
                    : undefined
                }
              />
            ) : (
              <div
                className="users-table-scroll"
                role="region"
                aria-label={t("adminUsers.directory")}
                tabIndex={0}
                aria-busy={directory.loading}
              >
                <table className="users-table">
                  <colgroup>
                    <col className="users-col-identity" />
                    <col className="users-col-roles" />
                    <col className="users-col-membership" />
                    <col className="users-col-actions" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">{t("adminUsers.user")}</th>
                      <th scope="col">{t("adminUsers.applicationRoles")}</th>
                      <th scope="col">{t("adminUsers.membership")}</th>
                      <th scope="col">{t("adminUsers.actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <button
                            className="users-identity"
                            onClick={() =>
                              setSelected({ id: user.id, mode: "view" })
                            }
                            aria-label={t("adminUsers.viewUser", {
                              name: user.full_name,
                            })}
                          >
                            <UserAvatar user={user} />
                            <span>
                              <strong dir="auto">{user.full_name}</strong>
                              <bdi>{user.email}</bdi>
                            </span>
                          </button>
                        </td>
                        <td>
                          <UserRoles roles={user.roles} />
                        </td>
                        <td>
                          {t(
                            !membershipKnown
                              ? "adminUsers.unknownMembership"
                              : memberIds.has(user.id)
                                ? "adminUsers.member"
                                : "adminUsers.notMember",
                          )}
                        </td>
                        <td>
                          <DropdownMenu.Root dir={i18n.dir()}>
                            <DropdownMenu.Trigger
                              className="users-more"
                              aria-label={t("adminUsers.actionsFor", {
                                name: user.full_name,
                              })}
                            >
                              <UsersIcon name="more" />
                            </DropdownMenu.Trigger>
                            <DropdownMenu.Portal>
                              <DropdownMenu.Content
                                className="doctor-theme users-controls users-actions-menu"
                                align="end"
                                sideOffset={4}
                                collisionPadding={12}
                              >
                                <DropdownMenu.Label>
                                  {user.full_name}
                                </DropdownMenu.Label>
                                <DropdownMenu.Item
                                  disabled={
                                    loading ||
                                    Boolean(directory.error) ||
                                    !clinic.data?.id
                                  }
                                  onSelect={() =>
                                    setSelected({ id: user.id, mode: "role" })
                                  }
                                >
                                  <UsersIcon name="menuRoles" />
                                  {t("adminUsers.manageClinicRole")}
                                </DropdownMenu.Item>
                                <DropdownMenu.Item
                                  disabled
                                  title={t("adminUsers.actionsUnavailable")}
                                >
                                  <UsersIcon name="menuEdit" />
                                  {t("adminUsers.editUser")}
                                </DropdownMenu.Item>
                                <DropdownMenu.Item
                                  disabled={
                                    loading ||
                                    !membershipKnown ||
                                    !memberIds.has(user.id) ||
                                    Boolean(directory.error) ||
                                    !clinic.data?.id
                                  }
                                  className="users-delete"
                                  onSelect={() =>
                                    setSelected({ id: user.id, mode: "remove" })
                                  }
                                >
                                  <UsersIcon name="menuTrash" />
                                  {t("adminUsers.removeFromClinic")}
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
            )}
            <footer className="users-results">
              <span aria-live="polite">
                {directory.error
                  ? t("adminUsers.staleResults")
                  : t("adminUsers.resultCount", {
                      count: rows.length,
                      formattedCount: number(rows.length),
                    })}
              </span>
              <div>
                {filtered && (
                  <SButton variant="ghost" onClick={clear}>
                    {t("adminUsers.clear")}
                  </SButton>
                )}
                {pages > 1 && (
                  <>
                    <span>
                      {t("adminUsers.page", {
                        page: number(currentPage),
                        pages: number(pages),
                      })}
                    </span>
                    <SButton
                      variant="secondary"
                      disabled={currentPage <= 1 || loading}
                      onClick={() => setPage(currentPage - 1)}
                    >
                      {t("adminUsers.previous")}
                    </SButton>
                    <SButton
                      variant="secondary"
                      disabled={currentPage >= pages || loading}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      {t("adminUsers.next")}
                    </SButton>
                  </>
                )}
              </div>
            </footer>
          </>
        )
      )}
      {selected && (
        <UserDetailsDrawer
          key={`${selected.id}:${selected.mode}`}
          userId={selected.id}
          clinicId={clinic.data?.id}
          mode={selected.mode}
          onChanged={() => {
            directory.reload();
            void members.reload();
          }}
          onClose={() => {
            setSelected(null);
            if (params.has("userId")) {
              const next = new URLSearchParams(params);
              next.delete("userId");
              setParams(next, { replace: true });
            }
          }}
        />
      )}
    </section>
  );
}
