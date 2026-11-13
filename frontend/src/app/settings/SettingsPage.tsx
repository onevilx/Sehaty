import { useState, type FormEvent } from "react";
import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { FormField, SInput } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";
import "../../styles/account.css";

import type {
  TwoFactorChallengeResponse,
  TwoFactorStatusResponse,
} from "../../auth/types";

export default function SettingsPage() {
  const { user, replaceUser } = useAuth();

  const authenticatedRequest = useAuthenticatedRequest();

  const [challenge, setChallenge] = useState<TwoFactorChallengeResponse | null>(
    null,
  );

  const [isRequesting, setIsRequesting] = useState(false);

  const [code, setCode] = useState("");

  const [isVerifying, setIsVerifying] = useState(false);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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
    setSuccessMessage(null);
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
        setErrorMessage(error.message);
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Unable to send the verification code.");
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
    setSuccessMessage(null);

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
      setSuccessMessage(response.message);
    } catch (error) {
      setCode("");

      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Unable to verify the code.");
      }
    } finally {
      setIsVerifying(false);
    }
  }

  return (
    <section className="account-page">
      <header className="account-page-heading">
        <h1>Settings & Security</h1>
      </header>

      <section className="account-card account-security">
        <h2>Two-factor authentication</h2>

        <p className="account-security-status">
          Status: <strong>{user.twofa_enabled ? "Enabled" : "Disabled"}</strong>
        </p>

        <p>Protect your account with a six-digit code sent to your email.</p>

        {!challenge && (
          <SButton type="button" onClick={requestCode} disabled={isRequesting}>
            {isRequesting
              ? "Sending code..."
              : user.twofa_enabled
                ? "Disable 2FA"
                : "Enable 2FA"}
          </SButton>
        )}

        {challenge && (
          <form
            className="account-form"
            onSubmit={verifyCode}
            aria-busy={isVerifying}
          >
            <p role="status">A verification code was sent to your email.</p>

            <FormField
              label="Six-digit verification code"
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
            <div className="account-actions">
              <SButton
                type="submit"
                disabled={isVerifying || code.length !== 6}
              >
                {isVerifying
                  ? "Verifying..."
                  : user.twofa_enabled
                    ? "Confirm disabling 2FA"
                    : "Confirm enabling 2FA"}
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
                Cancel
              </SButton>
            </div>
          </form>
        )}

        {errorMessage && <p role="alert">{errorMessage}</p>}

        {successMessage && <p role="status">{successMessage}</p>}
      </section>
    </section>
  );
}
