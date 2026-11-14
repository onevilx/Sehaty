import { useEffect, useState, type FormEvent } from "react";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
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
  const authenticatedRequest = useAuthenticatedRequest();

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminUsersResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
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
          setData(response);
        }
      } catch (error) {
        if (!active) {
          return;
        }

        if (error instanceof ApiError) {
          setErrorMessage(error.message);
        } else if (error instanceof Error) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage("Unable to load users.");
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
  }, [authenticatedRequest, page, search, refreshVersion]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / data.pageSize))
    : 1;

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
        <div className="k">Admin · Users</div>

        <h1
          style={{
            fontSize: "22px",
            margin: 0,
          }}
        >
          User management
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
          placeholder="Search by name or email"
          aria-label="Search users"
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
          Search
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
            Clear
          </SButton>
        )}
      </form>

      {errorMessage && <p role="alert">{errorMessage}</p>}

      {data?.items.length === 0 ? (
        <InlineState
          type="empty"
          title="No users found"
          message="Try a different name or email."
        />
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
                <th style={headerStyle}>User</th>
                <th style={headerStyle}>Roles</th>
                <th style={headerStyle}>Language</th>
                <th style={headerStyle}>2FA</th>
                <th style={headerStyle}>Created</th>
                <th style={headerStyle}>Actions</th>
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
                        alt={`${user.full_name}'s avatar`}
                      />

                      <div>
                        <strong>{user.full_name}</strong>

                        <div className="mut">{user.email}</div>
                      </div>
                    </div>
                  </td>

                  <td style={cellStyle}>{user.roles.join(", ")}</td>

                  <td style={cellStyle}>{user.locale.toUpperCase()}</td>

                  <td style={cellStyle}>
                    {user.twofa_enabled ? "Enabled" : "Disabled"}
                  </td>

                  <td style={cellStyle}>
                    {new Date(user.created_at).toLocaleDateString()}
                  </td>

                  <td style={cellStyle}>
                    <SButton
                      type="button"
                      variant="secondary"
                      onClick={() => {
                        setSelectedUserId(user.id);
                      }}
                    >
                      View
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
            Page {page} of {totalPages} · {data.total} users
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
              Previous
            </SButton>

            <SButton
              variant="secondary"
              disabled={page >= totalPages || isLoading}
              onClick={() => {
                setPage((current) => Math.min(totalPages, current + 1));
              }}
            >
              Next
            </SButton>
          </div>
        </div>
      )}

      {selectedUserId && (
        <AdminUserDetailPanel
          userId={selectedUserId}
          onClose={() => {
            setSelectedUserId(null);
          }}
          onUserChanged={() => {
            setRefreshVersion((current) => current + 1);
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
