import { useEffect, useState } from "react";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { SAvatar } from "../../components/ui/SAvatar";
import { SButton } from "../../components/ui/SButton";
import type { AdminUserDetail } from "./admin-users.types";

interface AdminUserDetailPanelProps {
  userId: string;
  onClose: () => void;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default function AdminUserDetailPanel({
  userId,
  onClose,
}: AdminUserDetailPanelProps) {
  const authenticatedRequest = useAuthenticatedRequest();
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadUser() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const userResponse = await authenticatedRequest<AdminUserDetail>(
          `/admin/users/${userId}`,
        );

        if (active) {
          setUser(userResponse);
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
          setErrorMessage("Unable to load the user.");
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadUser();

    return () => {
      active = false;
    };
  }, [authenticatedRequest, userId]);

  return (
    <section
      aria-label="User details"
      style={{
        marginTop: "20px",
        padding: "20px",
        background: "var(--color-surface)",
        border: "1px solid var(--color-divider)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "16px",
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: "18px",
          }}
        >
          User details
        </h2>

        <SButton type="button" variant="secondary" onClick={onClose}>
          Close
        </SButton>
      </div>

      {isLoading && <InlineState type="loading" />}

      {errorMessage && <InlineState type="error" message={errorMessage} />}

      {user && !isLoading && (
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              marginBottom: "20px",
            }}
          >
            <SAvatar
              initials={getInitials(user.full_name)}
              src={user.avatar_url}
              alt={`${user.full_name}'s avatar`}
              size={48}
            />

            <div>
              <strong>{user.full_name}</strong>

              <div className="mut">{user.email}</div>
            </div>
          </div>

          <dl
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(140px, 180px) 1fr",
              gap: "10px",
              margin: 0,
            }}
          >
            <dt>Roles</dt>
            <dd style={valueStyle}>{user.roles.join(", ")}</dd>

            <dt>Language</dt>
            <dd style={valueStyle}>{user.locale.toUpperCase()}</dd>

            <dt>Two-factor authentication</dt>
            <dd style={valueStyle}>
              {user.twofa_enabled ? "Enabled" : "Disabled"}
            </dd>

            <dt>Connected accounts</dt>
            <dd style={valueStyle}>
              {user.connected_accounts.length > 0
                ? user.connected_accounts.join(", ")
                : "None"}
            </dd>

            <dt>Clinic membership</dt>
            <dd style={valueStyle}>
              {user.clinic_memberships.length > 0
                ? user.clinic_memberships
                    .map(
                      (membership) =>
                        `${membership.clinic.name} — ${membership.staff_role}`,
                    )
                    .join(", ")
                : "Patient — no staff membership"}
            </dd>

            <dt>Created</dt>
            <dd style={valueStyle}>
              {new Date(user.created_at).toLocaleString()}
            </dd>
          </dl>

        </div>
      )}
    </section>
  );
}

const valueStyle: React.CSSProperties = {
  margin: 0,
  fontWeight: 600,
};
