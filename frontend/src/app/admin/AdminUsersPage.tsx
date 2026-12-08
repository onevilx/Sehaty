import { useTranslation } from "react-i18next";
import { localizeError } from "../../i18n/errors";
import { useEffect, useState, type FormEvent } from "react";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { useAuth } from "../../auth/AuthContext";
import { SAvatar } from "../../components/ui/SAvatar";
import { SButton } from "../../components/ui/SButton";
import AdminUserDetailPanel from "./AdminUserDetailPanel";
import type { AdminUsersResponse } from "./admin-users.types";

const PAGE_SIZE = 20;

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default function AdminUsersPage() {
  const { t, i18n } = useTranslation();
  const authenticatedRequest = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const canRead = hasPermission("read", "user");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [deletionNotice, setDeletionNotice] = useState(false);

  useEffect(() => {
    if (!canRead) return;
    let active = true;

    async function loadUsers() {
      setIsLoading(true);
      setErrorMessage(null);

      const query = new URLSearchParams({
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });

      if (search) {
        query.set("q", search);
      }

      try {
        const response = await authenticatedRequest<AdminUsersResponse>(
          `/admin/users?${query.toString()}`,
        );

        if (active) {
          const lastPage = Math.max(
            1,
            Math.ceil(response.total / response.pageSize),
          );
          if (page > lastPage) {
            setPage(lastPage);
            return;
          }
          setData(response);
        }
      } catch (error) {
        if (!active) {
          return;
        }

        if (error instanceof ApiError) {
          setErrorMessage(localizeError(error));
        } else if (error instanceof Error) {
          setErrorMessage(localizeError(error));
        } else {
          setErrorMessage(t("interface.loadUsersError"));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadUsers();

    return () => {
      active = false;
    };
  }, [authenticatedRequest, page, search, reloadVersion, canRead]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

  if (!canRead) {
    return <InlineState type="403" />;
  }

  if (isLoading && !data) {
    return <InlineState type="loading" />;
  }

  if (errorMessage && !data) {
    return <InlineState type="error" message={errorMessage} />;
  }

  return (
    <div>
      <div
        style={{
          marginBottom: "20px",
        }}
      >
        <div className="k">{t("interface.adminUsers")}</div>

        <h1
          style={{
            fontSize: "22px",
            margin: 0,
          }}
        >
          {t("interface.usersTitle")}
        </h1>
      </div>

      <form
        onSubmit={submitSearch}
        style={{
          display: "flex",
          gap: "8px",
          marginBottom: "16px",
        }}
      >
        <input
          type="search"
          value={searchInput}
          placeholder={t("interface.searchPlaceholder")}
          aria-label={t("interface.searchUsers")}
          onChange={(event) => {
            setSearchInput(event.target.value);
          }}
          style={{
            flex: 1,
            maxWidth: "420px",
            padding: "9px 12px",
            border: "1px solid var(--color-divider)",
            background: "var(--color-surface)",
            color: "var(--color-text)",
          }}
        />

        <SButton type="submit" loading={isLoading}>
          {t("interface.search")}
        </SButton>

        {search && (
          <SButton
            type="button"
            variant="secondary"
            onClick={() => {
              setSearchInput("");
              setSearch("");
              setPage(1);
            }}
          >
            {t("interface.clear")}
          </SButton>
        )}
      </form>

      {errorMessage && <p role="alert">{errorMessage}</p>}
      {deletionNotice && (
        <p role="status">{t("interface.userDeletion.success")}</p>
      )}

      {data?.items.length === 0 ? (
        !errorMessage && !isLoading && (
          <InlineState
            type="empty"
            title={t(search ? "interface.noMatchingUsers" : "interface.noUsers")}
            message={t("interface.noUsersHelp")}
            icon={<i className="ph-duotone ph-users" />}
            action={search ? {
              label: t("interface.clear"),
              onClick: () => {
                setSearchInput("");
                setSearch("");
                setPage(1);
              },
            } : undefined}
          />
        )
      ) : (
        <div
          style={{
            overflowX: "auto",
            background: "var(--color-surface)",
          }}
        >
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "13px",
            }}
          >
            <thead>
              <tr>
                <th style={headerStyle}>{t("interface.user")}</th>
                <th style={headerStyle}>{t("interface.roles")}</th>
                <th style={headerStyle}>{t("interface.language")}</th>
                <th style={headerStyle}>{t("interface.twoFactor")}</th>
                <th style={headerStyle}>{t("interface.created")}</th>
                <th style={headerStyle}>{t("interface.actions")}</th>
              </tr>
            </thead>

            <tbody>
              {data?.items.map((user) => (
                <tr key={user.id}>
                  <td style={cellStyle}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <SAvatar
                        initials={getInitials(user.full_name)}
                        src={user.avatar_url}
                        alt={t("interface.avatarAlt", { name: user.full_name })}
                      />

                      <div>
                        <strong>{user.full_name}</strong>

                        <div className="mut">{user.email}</div>
                      </div>
                    </div>
                  </td>

                  <td style={cellStyle}>
                    {user.roles
                      .map((role) =>
                        t(`shell.roles.${role}`, { defaultValue: role }),
                      )
                      .join(", ")}
                  </td>

                  <td style={cellStyle}>{user.locale.toUpperCase()}</td>

                  <td style={cellStyle}>
                    {t(
                      user.twofa_enabled
                        ? "interface.enabled"
                        : "interface.disabled",
                    )}
                  </td>

                  <td style={cellStyle}>
                    {new Date(user.created_at).toLocaleDateString(
                      i18n.language,
                    )}
                  </td>

                  <td style={cellStyle}>
                    <SButton
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setSelectedUserId(user.id);
                      }}
                    >
                      {t("interface.view")}
                    </SButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.total > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: "16px",
          }}
        >
          <span className="mut">
            {t("interface.pagination", {
              page: page.toLocaleString(i18n.language),
              pages: totalPages.toLocaleString(i18n.language),
              count: data.total,
            })}
          </span>

          <div
            style={{
              display: "flex",
              gap: "8px",
            }}
          >
            <SButton
              variant="secondary"
              disabled={page === 1 || isLoading}
              onClick={() => {
                setPage((current) => Math.max(1, current - 1));
              }}
            >
              {t("interface.previous")}
            </SButton>

            <SButton
              variant="secondary"
              disabled={page >= totalPages || isLoading}
              onClick={() => {
                setPage((current) => Math.min(totalPages, current + 1));
              }}
            >
              {t("interface.next")}
            </SButton>
          </div>
        </div>
      )}

      {selectedUserId && (
        <AdminUserDetailPanel
          key={selectedUserId}
          userId={selectedUserId}
          onClose={() => {
            setSelectedUserId(null);
          }}
          onUserUpdated={(updatedUser) => {
            setData((current) =>
              current
                ? {
                    ...current,
                    items: current.items.map((item) =>
                      item.id === updatedUser.id ? updatedUser : item,
                    ),
                  }
                : current,
            );
          }}
          onUserDeleted={(deletedId) => {
            setSelectedUserId((current) =>
              current === deletedId ? null : current,
            );
            setData((current) => {
              if (
                !current ||
                !current.items.some((item) => item.id === deletedId)
              ) {
                return current;
              }
              return {
                ...current,
                items: current.items.filter((item) => item.id !== deletedId),
                total: Math.max(0, current.total - 1),
              };
            });
            setDeletionNotice(true);
            setReloadVersion((current) => current + 1);
          }}
        />
      )}
    </div>
  );
}

const headerStyle: React.CSSProperties = {
  padding: "10px 12px",
  textAlign: "start",
  borderBottom: "1px solid var(--color-divider)",
};

const cellStyle: React.CSSProperties = {
  padding: "12px",
  borderBottom: "1px solid var(--color-divider)",
};

