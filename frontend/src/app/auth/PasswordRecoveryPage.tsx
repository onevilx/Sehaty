import { useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import {
  ApiError,
  requestPasswordReset,
  resetPassword,
} from "../../auth/auth-api";
import { getLanguageCode } from "../../i18n/languages";
import {
  AuthBackdrop,
  LanguageMenu,
  LoginInput,
  SehatyLoginLogo,
} from "./LoginPage";

const COPY = {
  en: {
    forgotTitle: "Forgot your password?",
    forgotHint: "Enter the email you use to sign in to Sehaty.",
    email: "Email",
    send: "Send reset link",
    sending: "Sending…",
    sentTitle: "Check your email",
    sentHint:
      "If this email is eligible, you’ll receive a link to reset your password.",
    resetTitle: "Choose a new password",
    resetHint: "Use between 8 and 128 characters.",
    password: "New password",
    confirm: "Confirm new password",
    mismatch: "The passwords don’t match.",
    save: "Reset password",
    saving: "Saving…",
    successTitle: "Password reset",
    successHint: "Sign in to Sehaty with your new password.",
    expiredTitle: "Link unavailable",
    expiredHint: "This link is invalid, expired, or already used.",
    requestAgain: "Request a new link",
    login: "Back to sign in",
    language: "Select language",
    error: "Something went wrong. Please try again.",
    rateLimited: "Too many requests. Wait a minute and try again.",
  },
  fr: {
    forgotTitle: "Mot de passe oublié ?",
    forgotHint:
      "Saisissez l’adresse e-mail utilisée pour vous connecter à Sehaty.",
    email: "E-mail",
    send: "Envoyer le lien",
    sending: "Envoi…",
    sentTitle: "Consultez vos e-mails",
    sentHint:
      "Si cette adresse est éligible, vous recevrez un lien de réinitialisation.",
    resetTitle: "Choisissez un mot de passe",
    resetHint: "Utilisez entre 8 et 128 caractères.",
    password: "Nouveau mot de passe",
    confirm: "Confirmer le mot de passe",
    mismatch: "Les mots de passe ne correspondent pas.",
    save: "Réinitialiser",
    saving: "Enregistrement…",
    successTitle: "Mot de passe réinitialisé",
    successHint: "Connectez-vous à Sehaty avec votre nouveau mot de passe.",
    expiredTitle: "Lien indisponible",
    expiredHint: "Ce lien est invalide, expiré ou déjà utilisé.",
    requestAgain: "Demander un nouveau lien",
    login: "Retour à la connexion",
    language: "Choisir la langue",
    error: "Une erreur est survenue. Réessayez.",
    rateLimited: "Trop de demandes. Attendez une minute avant de réessayer.",
  },
  ar: {
    forgotTitle: "هل نسيت كلمة المرور؟",
    forgotHint: "أدخل البريد الإلكتروني الذي تستخدمه لتسجيل الدخول إلى صحتي.",
    email: "البريد الإلكتروني",
    send: "إرسال رابط إعادة التعيين",
    sending: "جارٍ الإرسال…",
    sentTitle: "تحقق من بريدك الإلكتروني",
    sentHint:
      "إذا كان هذا البريد مؤهلاً، فستتلقى رابطاً لإعادة تعيين كلمة المرور.",
    resetTitle: "اختر كلمة مرور جديدة",
    resetHint: "استخدم من 8 إلى 128 حرفاً.",
    password: "كلمة المرور الجديدة",
    confirm: "تأكيد كلمة المرور الجديدة",
    mismatch: "كلمتا المرور غير متطابقتين.",
    save: "إعادة تعيين كلمة المرور",
    saving: "جارٍ الحفظ…",
    successTitle: "تم تعيين كلمة المرور",
    successHint: "سجّل الدخول إلى صحتي بكلمة المرور الجديدة.",
    expiredTitle: "الرابط غير متاح",
    expiredHint: "هذا الرابط غير صالح أو انتهت صلاحيته أو استُخدم من قبل.",
    requestAgain: "طلب رابط جديد",
    login: "العودة إلى تسجيل الدخول",
    language: "اختر اللغة",
    error: "حدث خطأ. يرجى المحاولة مرة أخرى.",
    rateLimited: "طلبات كثيرة. انتظر دقيقة وحاول مجدداً.",
  },
};

type RecoveryError = "error" | "rateLimited" | "resetHint" | "mismatch";

function PasswordRecoveryPage({ reset }: { reset: boolean }) {
  const { i18n } = useTranslation();
  const language = getLanguageCode(i18n.resolvedLanguage ?? i18n.language);
  const copy = COPY[language];
  const arabic = language === "ar";
  const { hash } = useLocation();
  const navigate = useNavigate();
  const token = new URLSearchParams(hash.slice(1)).get("token") ?? "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<RecoveryError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [rejectedLink, setRejectedLink] = useState(false);
  const submitting = useRef(false);
  const badLink = reset && (rejectedLink || !/^[A-Za-z0-9_-]{43}$/.test(token));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || done || badLink) return;

    if (reset) {
      const length = Array.from(password).length;
      if (length < 8 || length > 128) return setError("resetHint");
      if (password !== confirmation) return setError("mismatch");
    }

    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      if (reset) {
        await resetPassword(token, password);
        setPassword("");
        setConfirmation("");
        setDone(true);
        navigate("/reset-password", { replace: true });
      } else {
        await requestPasswordReset(email.trim());
        setDone(true);
      }
    } catch (cause) {
      if (cause instanceof ApiError && reset && cause.status === 400) {
        setRejectedLink(true);
        navigate("/reset-password", { replace: true });
      } else {
        setError(
          cause instanceof ApiError && cause.status === 429
            ? "rateLimited"
            : "error",
        );
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const [title, hint] = done
    ? reset
      ? [copy.successTitle, copy.successHint]
      : [copy.sentTitle, copy.sentHint]
    : badLink
      ? [copy.expiredTitle, copy.expiredHint]
      : reset
        ? [copy.resetTitle, copy.resetHint]
        : [copy.forgotTitle, copy.forgotHint];

  return (
    <div
      className="auth-login-page auth-recovery-page"
      dir={arabic ? "rtl" : "ltr"}
      lang={language}
    >
      <AuthBackdrop />
      <header className="auth-login-header">
        <SehatyLoginLogo arabic={arabic} />
        <LanguageMenu
          language={language}
          onChange={(next) => void i18n.changeLanguage(next)}
          label={copy.language}
        />
      </header>
      <main className="auth-login-card">
        <div className="auth-login-intro" aria-live="polite">
          <h1>{title}</h1>
          <p>{hint}</p>
        </div>
        {done || badLink ? (
          <Link
            className="auth-login-submit auth-recovery-action"
            to={done ? "/login" : "/forgot-password"}
          >
            {done ? copy.login : copy.requestAgain}
          </Link>
        ) : (
          <form className="auth-login-form" onSubmit={submit} aria-busy={busy}>
            <div className="auth-login-fields">
              {reset ? (
                <>
                  <LoginInput
                    label={copy.password}
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    disabled={busy}
                    onChange={(value) => {
                      setPassword(value);
                      setError(null);
                    }}
                  />
                  <LoginInput
                    label={copy.confirm}
                    type="password"
                    autoComplete="new-password"
                    value={confirmation}
                    disabled={busy}
                    onChange={(value) => {
                      setConfirmation(value);
                      setError(null);
                    }}
                  />
                </>
              ) : (
                <LoginInput
                  label={copy.email}
                  type="email"
                  autoComplete="email"
                  value={email}
                  disabled={busy}
                  onChange={(value) => {
                    setEmail(value);
                    setError(null);
                  }}
                />
              )}
            </div>
            {error && (
              <p className="auth-login-alert" role="alert">
                {copy[error]}
              </p>
            )}
            <button
              className="auth-login-submit"
              type="submit"
              disabled={
                busy || (reset ? !password || !confirmation : !email.trim())
              }
            >
              {busy && (
                <span className="auth-login-spinner" aria-hidden="true" />
              )}
              {reset
                ? busy
                  ? copy.saving
                  : copy.save
                : busy
                  ? copy.sending
                  : copy.send}
            </button>
            <Link className="auth-password-link" to="/login">
              {copy.login}
            </Link>
          </form>
        )}
      </main>
    </div>
  );
}

export function ForgotPasswordPage() {
  return <PasswordRecoveryPage reset={false} />;
}

export function ResetPasswordPage() {
  return <PasswordRecoveryPage reset />;
}

