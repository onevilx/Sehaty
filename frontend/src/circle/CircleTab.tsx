import { Users, Mail } from "lucide-react";
import { EmptyState } from "../components/ui/EmptyState";
import { useEffect, useRef, useState, type FormEvent } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useTranslation } from "react-i18next";
import { ApiError } from "../api/api-client";
import { useAuthenticatedRequest } from "../api/useAuthenticatedRequest";
import { useAuth } from "../auth/AuthContext";
import { SButton } from "../components/ui/SButton";
import { FormField, SInput } from "../components/ui/FormField";
import addIcon from "../assets/circle/add-person.svg";
import checkIcon from "../assets/circle/connected-check.svg";
import successIcon from "../assets/circle/success-check.svg";
import { CircleAvatar } from "./CircleAvatar";
import { CircleDialog } from "./CircleDialog";
import { CirclePresence } from "./CirclePresence";
import { useCircle } from "./CircleProvider";
import type {
  CircleConnection,
  CircleInvitation,
  CircleProfile,
} from "./types";
import "../styles/circle.css";

const ACCOUNT_ID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function CircleTab() {
  const { user } = useAuth();
  const { t, i18n } = useTranslation("circle");
  const request = useAuthenticatedRequest();
  const { snapshot, loading, error, presenceKnown, refresh } = useCircle();
  const [invitations, setInvitations] = useState<"incoming" | "outgoing">(
    "incoming",
  );
  const [dialog, setDialog] = useState<"add" | "id" | null>(null);
  const [targetId, setTargetId] = useState("");
  const [sent, setSent] = useState<CircleInvitation | null>(null);
  const [remove, setRemove] = useState<CircleConnection | null>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const connectionOpener = useRef<HTMLElement | null>(null);
  const mounted = useRef(true);
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const selectedConnection = snapshot?.friends.find(
    (friend) => friend.user.id === profileId,
  );
  useEffect(() => {
    if (!selectedConnection) setProfileId(null);
  }, [selectedConnection]);

  async function mutate<T>(
    path: string,
    method: string,
    body?: object,
  ): Promise<T | undefined> {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      const result = await request<T>(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!mounted.current) return;
      await refresh();
      return result;
    } catch (failure) {
      if (mounted.current)
        setActionError(
          t(
            failure instanceof ApiError && failure.status === 409
              ? "alreadyRequested"
              : failure instanceof ApiError && failure.status === 404
                ? "accountUnavailable"
                : "actionFailed",
          ),
        );
      throw failure;
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const id = targetId.trim();
    if (!ACCOUNT_ID.test(id)) {
      setActionError(t("invalidId"));
      return;
    }
    if (id.toLowerCase() === user?.id.toLowerCase()) {
      setActionError(t("ownId"));
      return;
    }
    try {
      const result = await mutate<CircleInvitation>(
        "/users/me/circle",
        "POST",
        { target_user_id: id },
      );
      if (result && mounted.current) setSent(result);
    } catch {
      /* Keep the form open with its translated error. */
    }
  }

  async function invitationAction(item: CircleInvitation, accept: boolean) {
    if (pending.current) return;
    try {
      await mutate(
        `/users/me/circle/${encodeURIComponent(item.id)}`,
        accept ? "PATCH" : "DELETE",
        accept ? { action: "accept" } : undefined,
      );
      if (mounted.current)
        setMessage(
          t(
            accept
              ? "accepted"
              : item ===
                  snapshot?.incoming.find((entry) => entry.id === item.id)
                ? "declined"
                : "cancelled",
          ),
        );
    } catch {
      /* The action error is displayed beside the list. */
    }
  }

  async function removeConnection() {
    if (!remove || pending.current) return;
    try {
      await mutate(
        `/users/me/circle/${encodeURIComponent(remove.id)}`,
        "DELETE",
      );
      if (mounted.current) {
        setRemove(null);
        setProfileId(null);
        setMessage(t("removed"));
      }
    } catch {
      /* Keep the confirmation open on failure. */
    }
  }

  async function copyId() {
    if (!user) return;
    try {
      await navigator.clipboard.writeText(user.id);
      setMessage(t("copied"));
    } catch {
      setDialog("id");
    }
  }

  function closeDialog() {
    if (!busy) {
      setDialog(null);
      setActionError("");
      setSent(null);
    }
  }
  function openRemove(connection: CircleConnection) {
    connectionOpener.current =
      document.querySelector<HTMLElement>('.circle-more[data-state="open"]') ??
      connectionOpener.current;
    setProfileId(null);
    setActionError("");
    setRemove(connection);
  }

  if (!user) return null;
  const onlineCount =
    snapshot?.friends.filter((friend) => friend.online).length ?? 0;
  return (
    <section
      className="circle-theme circle-tab"
      aria-labelledby="circle-heading"
      dir={i18n.dir()}
    >
      <header className="circle-introduction">
        <div>
          <h2 id="circle-heading">{t("title")}</h2>
          <p>{t("subtitle")}</p>
        </div>
        <SButton
          icon={<img src={addIcon} width="18" height="18" alt="" />}
          onClick={() => {
            setSent(null);
            setTargetId("");
            setActionError("");
            setDialog("add");
          }}
        >
          {t("addConnection")}
        </SButton>
      </header>
      <div className="circle-account-id">
        <div>
          <h3>{t("yourId")}</h3>
          <p>{t("shareId")}</p>
        </div>
        <div className="circle-share-id">
          <button
            className="circle-id-value"
            onClick={() => setDialog("id")}
            aria-label={t("showId")}
          >
            <bdi dir="ltr">
              {user.id.slice(0, 8)}…{user.id.slice(-8)}
            </bdi>
          </button>
          <SButton variant="secondary" onClick={copyId}>
            {t("copyId")}
          </SButton>
        </div>
      </div>
      {message && (
        <p role="status" className="circle-feedback">
          {message}
        </p>
      )}
      {actionError && !dialog && !remove && (
        <p role="alert" className="circle-error">
          {actionError}
        </p>
      )}
      {loading && !snapshot ? (
        <div className="circle-state" role="status">
          <span className="s-button-spinner" aria-hidden="true" />
          <h3>{t("loading")}</h3>
        </div>
      ) : error ? (
        <div className="circle-state" role="alert">
          <h3>{t("loadFailed")}</h3>
          <p>{t("loadFailedHelp")}</p>
          <SButton variant="secondary" onClick={() => void refresh()}>
            {t("retry")}
          </SButton>
        </div>
      ) : (
        snapshot && (
          <div className="circle-columns" aria-busy={loading}>
            <section
              className="circle-panel"
              aria-labelledby="circle-connections-heading"
            >
              <h3 id="circle-connections-heading">{t("yourConnections")}</h3>
              <p className="circle-counts">
                <span>
                  {t("connectionCount", { count: snapshot.friends.length })}
                </span>
                <span>
                  {presenceKnown
                    ? t("onlineCount", { count: onlineCount })
                    : t("reconnecting")}
                </span>
              </p>
              {snapshot.friends.length === 0 ? (
                !loading && <EmptyState
                  density="compact"
                  icon={<Users />}
                  title={t("emptyTitle")}
                  message={t("emptyHelp")}
                  action={{
                    label: t("addConnection"),
                    onClick: () => {
                      setTargetId("");
                      setActionError("");
                      setDialog("add");
                    },
                  }}
                />
              ) : (
                <ul className="circle-connections">
                  {snapshot.friends.map((connection) => (
                    <li key={connection.id} className="circle-connection">
                      <CircleAvatar user={connection.user} />
                      <div className="circle-person">
                        <strong>{connection.user.full_name}</strong>
                        <CirclePresence
                          online={connection.online}
                          known={presenceKnown}
                        />
                      </div>
                      <div className="circle-connection-actions">
                        <SButton
                          variant="secondary"
                          aria-label={t("viewNamedProfile", {
                            name: connection.user.full_name,
                          })}
                          onClick={(event) => {
                            connectionOpener.current = event.currentTarget;
                            setProfileId(connection.user.id);
                          }}
                        >
                          {t("viewProfile")}
                        </SButton>
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger asChild>
                            <SButton
                              variant="secondary"
                              className="circle-more"
                              aria-label={t("moreFor", {
                                name: connection.user.full_name,
                              })}
                            >
                              ⋯
                            </SButton>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              className="doctor-theme circle-theme circle-menu"
                              align="end"
                              dir={i18n.dir()}
                            >
                              <DropdownMenu.Item
                                onSelect={() => openRemove(connection)}
                              >
                                {t("removeConnection")}
                              </DropdownMenu.Item>
                            </DropdownMenu.Content>
                          </DropdownMenu.Portal>
                        </DropdownMenu.Root>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section
              className="circle-panel circle-invitations"
              aria-labelledby="circle-invitations-heading"
            >
              <h3 id="circle-invitations-heading">{t("invitations")}</h3>
              <p className="circle-counts">
                {t("incomingCount", { count: snapshot.incoming.length })}
              </p>
              <div
                className="circle-invitation-tabs"
                role="group"
                aria-label={t("invitations")}
              >
                <SButton
                  variant={invitations === "incoming" ? "primary" : "ghost"}
                  aria-pressed={invitations === "incoming"}
                  onClick={() => setInvitations("incoming")}
                >
                  {t("received")}
                </SButton>
                <SButton
                  variant={invitations === "outgoing" ? "primary" : "ghost"}
                  aria-pressed={invitations === "outgoing"}
                  onClick={() => setInvitations("outgoing")}
                >
                  {t("sent")}
                </SButton>
              </div>
              {snapshot[invitations].length === 0 ? (
                !loading && <EmptyState
                  density="compact"
                  icon={<Mail />}
                  title={t(invitations === "incoming" ? "noIncoming" : "noOutgoing")}
                />
              ) : (
                <ul className="circle-invitation-list">
                  {snapshot[invitations].map((item) => (
                    <li key={item.id} className="circle-invitation">
                      <div className="circle-invitation-person">
                        <CircleAvatar user={item.user} size={40} />
                        <div className="circle-person">
                          <strong>{item.user.full_name}</strong>
                          <p>
                            {t(
                              invitations === "incoming"
                                ? "sentYouRequest"
                                : "waitingForAcceptance",
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="circle-action-row">
                        {invitations === "incoming" && (
                          <SButton
                            disabled={busy}
                            onClick={() => void invitationAction(item, true)}
                          >
                            {t("accept")}
                          </SButton>
                        )}
                        <SButton
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void invitationAction(item, false)}
                        >
                          {t(
                            invitations === "incoming"
                              ? "decline"
                              : "cancelRequest",
                          )}
                        </SButton>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )
      )}
      <CircleDialog
        open={dialog === "add"}
        busy={busy}
        onClose={closeDialog}
        title={t(sent ? "invitationSent" : busy ? "sendingTitle" : "addTitle")}
      >
        {sent ? (
          <div className="circle-dialog-body">
            <img src={successIcon} width="24" height="24" alt="" />
            <strong>{sent.user.full_name}</strong>
            <p>{t("sentHelp", { name: sent.user.full_name })}</p>
            <SButton block onClick={closeDialog}>
              {t("backToCircle")}
            </SButton>
          </div>
        ) : (
          <form
            className="circle-dialog-body"
            onSubmit={send}
            noValidate
            aria-busy={busy}
          >
            <p>{t(busy ? "sendingHelp" : "addHelp")}</p>
            <FormField label={t("accountId")} htmlFor="circle-target-id">
              <SInput
                id="circle-target-id"
                dir="ltr"
                value={targetId}
                disabled={busy}
                onChange={(event) => {
                  setTargetId(event.target.value);
                  setActionError("");
                }}
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                placeholder={t("idPlaceholder")}
                aria-invalid={!!actionError}
                aria-describedby={
                  actionError
                    ? "circle-id-help circle-id-error"
                    : "circle-id-help"
                }
              />
            </FormField>
            <p id="circle-id-help">{t("idHelp")}</p>
            {actionError && (
              <p id="circle-id-error" role="alert" className="circle-error">
                {actionError}
              </p>
            )}
            <div className="circle-action-row">
              <SButton
                variant="secondary"
                disabled={busy}
                onClick={closeDialog}
              >
                {t("cancel")}
              </SButton>
              <SButton type="submit" loading={busy}>
                {t(busy ? "sending" : "sendRequest")}
              </SButton>
            </div>
          </form>
        )}
      </CircleDialog>
      <CircleDialog
        open={dialog === "id"}
        onClose={closeDialog}
        title={t("fullIdTitle")}
      >
        <div className="circle-dialog-body">
          <p className="circle-full-id" dir="ltr">
            {user.id}
          </p>
          <p>{t("fullIdHelp")}</p>
          <SButton block onClick={closeDialog}>
            {t("done")}
          </SButton>
        </div>
      </CircleDialog>
      <CircleDialog
        open={!!remove}
        restoreFocusTo={connectionOpener.current}
        busy={busy}
        onClose={() => {
          setRemove(null);
          setActionError("");
        }}
        title={t("removeTitle")}
      >
        <div className="circle-dialog-body">
          <strong>{remove?.user.full_name}</strong>
          <p>{t("removeHelp")}</p>
          {actionError && (
            <p role="alert" className="circle-error">
              {actionError}
            </p>
          )}
          <div className="circle-action-row">
            <SButton
              variant="secondary"
              disabled={busy}
              onClick={() => setRemove(null)}
            >
              {t("cancel")}
            </SButton>
            <SButton loading={busy} onClick={() => void removeConnection()}>
              {t("removeConnection")}
            </SButton>
          </div>
        </div>
      </CircleDialog>
      {selectedConnection && (
        <ConnectionProfile
          key={selectedConnection.user.id}
          connection={selectedConnection}
          known={presenceKnown}
          onClose={() => setProfileId(null)}
          onRemove={() => openRemove(selectedConnection)}
        />
      )}
    </section>
  );
}

function ConnectionProfile({
  connection,
  known,
  onClose,
  onRemove,
}: {
  connection: CircleConnection;
  known: boolean;
  onClose: () => void;
  onRemove: () => void;
}) {
  const request = useAuthenticatedRequest();
  const { t, i18n } = useTranslation("circle");
  const [profile, setProfile] = useState<CircleProfile | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setProfile(null);
    setFailed(false);
    void request<CircleProfile>(
      `/users/${encodeURIComponent(connection.user.id)}/profile`,
    )
      .then((data) => {
        if (active) {
          if (data.id !== connection.user.id) setFailed(true);
          else setProfile(data);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [request, connection.user.id, attempt]);
  function date(value?: string) {
    if (!value || !Number.isFinite(Date.parse(value)))
      return t("dateUnavailable");
    return new Intl.DateTimeFormat(i18n.language, {
      dateStyle: "medium",
    }).format(new Date(value));
  }
  return (
    <CircleDialog open profile onClose={onClose} title={t("profileTitle")}>
      {failed ? (
        <div className="circle-dialog-body" role="alert">
          <h3>{t("profileUnavailable")}</h3>
          <p>{t("profileUnavailableHelp")}</p>
          <SButton
            variant="secondary"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t("retry")}
          </SButton>
        </div>
      ) : !profile ? (
        <div className="circle-dialog-body" role="status">
          {t("loadingProfile")}
        </div>
      ) : (
        <>
          <div className="circle-profile-identity">
            <div className="circle-profile-avatar">
              <CircleAvatar user={profile} size={88} />
            </div>
            <h3>{profile.full_name}</h3>
            <div className="circle-presence-pill">
              <CirclePresence online={connection.online} known={known} />
            </div>
          </div>
          <div className="circle-dialog-body circle-profile-details">
            <h3>{t("connectionDetails")}</h3>
            <dl>
              <div>
                <dt>{t("connectionStatus")}</dt>
                <dd className="circle-connected-badge">
                  <img src={checkIcon} width="16" height="16" alt="" />
                  {t("connected")}
                </dd>
              </div>
              <div>
                <dt>{t("connectedSince")}</dt>
                <dd>{date(profile.connected_since)}</dd>
              </div>
              <div>
                <dt>{t("memberSince")}</dt>
                <dd>{date(profile.member_since)}</dd>
              </div>
            </dl>
            <p className="circle-privacy">{t("privacy")}</p>
            <SButton variant="ghost" onClick={onRemove}>
              {t("removeConnection")}
            </SButton>
          </div>
        </>
      )}
    </CircleDialog>
  );
}
