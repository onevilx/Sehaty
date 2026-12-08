import { localizeError } from "../../i18n/errors";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { FormField, SInput } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";
import AccountSettingsShell from "../account/AccountSettingsShell";
import "../../styles/account.css";

import type {
  TwoFactorChallengeResponse,
  TwoFactorStatusResponse,
} from "../../auth/types";

export default function SettingsPage() {
  const { user, replaceUser } = useAuth();
  const authenticatedRequest = useAuthenticatedRequest();
  const { t } = useTranslation();

  const [challenge, setChallenge] = useState<TwoFactorChallengeResponse | null>(
    null,
  );
  const [isRequesting, setIsRequesting] = useState(false);
  const [code, setCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [successState, setSuccessState] = useState<
    "enabled" | "disabled" | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!user) {
    return null;
  }

  async function requestCode() {
    if (isRequesting) {
      return;
    }

    setIsRequesting(true);
    setErrorMessage(null);
    setSuccessState(null);
    setCode("");

    const action = user.twofa_enabled ? "disable" : "enable";

    try {
      const response = await authenticatedRequest<TwoFactorChallengeResponse>(
        `/auth/2fa/${action}`,
        {
          method: "POST",
        },
      );

      setChallenge(response);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(localizeError(error));
      } else if (error instanceof Error) {
        setErrorMessage(localizeError(error));
      } else {
        setErrorMessage(t("account.security.sendError"));
      }
    } finally {
      setIsRequesting(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!challenge || isVerifying || !/^\d{6}$/.test(code)) {
      return;
    }

    setIsVerifying(true);
    setErrorMessage(null);
    setSuccessState(null);

    const action = user.twofa_enabled ? "disable" : "enable";

    try {
      const response = await authenticatedRequest<TwoFactorStatusResponse>(
        `/auth/2fa/${action}/verify`,
        {
          method: "POST",
          body: JSON.stringify({
            challenge_id: challenge.challenge_id,
            code,
          }),
        },
      );

      replaceUser({
        ...user,
        twofa_enabled: response.twofa_enabled,
      });

      setChallenge(null);
      setCode("");
      setSuccessState(response.twofa_enabled ? "enabled" : "disabled");
    } catch (error) {
      setCode("");

      if (error instanceof ApiError) {
        setErrorMessage(localizeError(error));
      } else if (error instanceof Error) {
        setErrorMessage(localizeError(error));
      } else {
        setErrorMessage(t("account.security.verifyError"));
      }
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <AccountSettingsShell activeSection="security">
      <section className="account-card account-section">
        <div className="account-section-heading">
          <h2>{t("account.security.title")}</h2>
          <p>{t("account.security.description")}</p>
        </div>

        <div className="account-section-controls account-security">
          <h3>{t("account.security.twoFactorTitle")}</h3>

          <div className="account-security-summary">
            <div>
              <strong>{t("account.security.emailCode")}</strong>
              <p>{t("account.security.twoFactorHelp")}</p>
            </div>
            <span className={user.twofa_enabled ? "is-enabled" : undefined}>
              {user.twofa_enabled
                ? t("account.security.enabled")
                : t("account.security.disabled")}
            </span>
          </div>

          {!challenge && (
            <SButton
              type="button"
              onClick={requestCode}
              disabled={isRequesting}
            >
              {isRequesting
                ? t("account.security.sendingCode")
                : user.twofa_enabled
                  ? t("account.security.disable")
                  : t("account.security.enable")}
            </SButton>
          )}

          {challenge && (
            <form
              className="account-verification-form"
              onSubmit={verifyCode}
              aria-busy={isVerifying}
            >
              <p role="status">{t("account.security.codeSent")}</p>

              <FormField
                label={t("account.security.codeLabel")}
                htmlFor="two-factor-code"
              >
                <SInput
                  id="two-factor-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  disabled={isVerifying}
                  onChange={(event) => {
                    const digits = event.target.value
                      .replace(/\D/g, "")
                      .slice(0, 6);

                    setCode(digits);
                    setErrorMessage(null);
                  }}
                />
              </FormField>
              <div className="account-form-actions">
                <SButton
                  type="submit"
                  disabled={isVerifying || code.length !== 6}
                >
                  {isVerifying
                    ? t("account.security.verifying")
                    : user.twofa_enabled
                      ? t("account.security.confirmDisable")
                      : t("account.security.confirmEnable")}
                </SButton>

                <SButton
                  variant="secondary"
                  type="button"
                  disabled={isVerifying}
                  onClick={() => {
                    setChallenge(null);
                    setCode("");
                    setErrorMessage(null);
                  }}
                >
                  {t("account.actions.cancel")}
                </SButton>
              </div>
            </form>
          )}

          {errorMessage && <p role="alert">{errorMessage}</p>}
          {successState && (
            <p role="status">{t(`account.security.${successState}Message`)}</p>
          )}
        </div>
      </section>
    </AccountSettingsShell>
  );
}

