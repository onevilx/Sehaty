import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { localizeError } from "../../i18n/errors";
import { Link, useLocation, useNavigate } from "react-router";

import backArrowAr from "../../assets/auth/back-ar.svg";
import backArrowEn from "../../assets/auth/back-en.svg";
import eyeHidden from "../../assets/auth/eye-hidden.svg";
import eyeShown from "../../assets/auth/eye-shown.svg";
import fortytwoA from "../../assets/auth/fortytwo-a.svg";
import fortytwoB from "../../assets/auth/fortytwo-b.svg";
import fortytwoC from "../../assets/auth/fortytwo-c.svg";
import fortytwoMask from "../../assets/auth/fortytwo-mask.svg";
import googleMark from "../../assets/auth/google.svg";
import mobileAccent from "../../assets/auth/mobile-accent.svg";
import languageChevron from "../../assets/landing/chevron.svg";
import languageGlobe from "../../assets/landing/globe.svg";
import logoAr from "../../assets/landing/logo-ar-light.svg";
import logoEn from "../../assets/landing/logo-en-light.svg";
import foregroundPlants from "../../assets/landing/plants.svg";
import patientRoom from "../../assets/landing/room-patient.svg";
import compactSymbol from "../../assets/landing/symbol-compact.svg";
import {
  ApiError,
  getPendingOAuthTwoFactor,
  startOAuthLogin,
} from "../../auth/auth-api";
import { useAuth } from "../../auth/AuthContext";
import { getPostLoginDestination } from "../../auth/role-routing";
import {
  getLanguageCode,
  LANGUAGES,
  type Language,
} from "../../i18n/languages";
import type {
  OAuthProvider,
  TwoFactorRequiredResponse,
} from "../../auth/types";
import "./auth-login.css";

export type LoginLanguage = Language;

const LOGIN_COPY = {
  en: {
    back: "Back to Sehaty",
    heading: "Welcome back.",
    context: "Your Sehaty space is ready for you.",
    email: "Email",
    emailPlaceholder: "you@example.com",
    password: "Password",
    showPassword: "Show password",
    hidePassword: "Hide password",
    forgotPassword: "Forgot password?",
    signIn: "Sign in",
    or: "or",
    google: "Continue with Google",
    fortytwo: "Continue with 42",
    noAccount: "New to Sehaty?",
    createAccount: "Create an account",
    tagline: "Care has a human side.",
    contact: "Contact",
    privacy: "Privacy Policy",
    terms: "Terms",
    selectLanguage: "Select language",
    credentialsError: "Incorrect email or password.",
    unknownError: "Unable to sign in. Please try again.",
    oauthDenied: "Google or 42 sign-in was cancelled.",
    oauthFailed: "We couldn't complete Google or 42 sign-in. Please try again.",
    twoFactorHeading: "Two-factor authentication",
    twoFactorContext: "Enter the code we sent to your email.",
    twoFactorPrompt: "Enter your 6-digit code",
    twoFactorVerify: "Verify",
    twoFactorBack: "Use a different account",
    twoFactorError: "Incorrect code. Please try again.",
    twoFactorLoading: "Checking your verification request…",
    twoFactorExpired: "Verification has expired. Please sign in again.",
  },
  fr: {
    back: "Retour à Sehaty",
    heading: "Bon retour.",
    context: "Votre espace Sehaty vous attend.",
    email: "E-mail",
    emailPlaceholder: "vous@exemple.com",
    password: "Mot de passe",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    forgotPassword: "Mot de passe oublié ?",
    signIn: "Se connecter",
    or: "ou",
    google: "Continuer avec Google",
    fortytwo: "Continuer avec 42",
    noAccount: "Nouveau sur Sehaty ?",
    createAccount: "Créer un compte",
    tagline: "Le soin a un côté humain.",
    contact: "Contact",
    privacy: "Confidentialité",
    terms: "Conditions",
    selectLanguage: "Choisir la langue",
    credentialsError: "E-mail ou mot de passe incorrect.",
    unknownError: "Connexion impossible. Veuillez réessayer.",
    oauthDenied: "La connexion avec Google ou 42 a été annulée.",
    oauthFailed:
      "Impossible de terminer la connexion avec Google ou 42. Veuillez réessayer.",
    twoFactorHeading: "Authentification à deux facteurs",
    twoFactorContext: "Entrez le code envoyé à votre adresse e-mail.",
    twoFactorPrompt: "Entrez votre code à 6 chiffres",
    twoFactorVerify: "Vérifier",
    twoFactorBack: "Utiliser un autre compte",
    twoFactorError: "Code incorrect. Veuillez réessayer.",
    twoFactorLoading: "Vérification de votre demande…",
    twoFactorExpired: "La vérification a expiré. Veuillez vous reconnecter.",
  },
  ar: {
    back: "العودة إلى الرئيسية",
    heading: "أهلاً بعودتك.",
    context: "مساحتك في صحتي بانتظارك.",
    email: "البريد الإلكتروني",
    emailPlaceholder: "you@example.com",
    password: "كلمة المرور",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    forgotPassword: "هل نسيت كلمة المرور؟",
    signIn: "تسجيل الدخول",
    or: "أو",
    google: "المتابعة باستخدام Google",
    fortytwo: "المتابعة باستخدام 42",
    noAccount: "جديد في صحتي؟",
    createAccount: "أنشئ حساباً",
    tagline: "للرعاية جانب إنساني.",
    contact: "التواصل",
    privacy: "سياسة الخصوصية",
    terms: "شروط الخدمة",
    selectLanguage: "اختر اللغة",
    credentialsError: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    unknownError: "تعذر تسجيل الدخول. يرجى المحاولة مرة أخرى.",
    oauthDenied: "تم إلغاء تسجيل الدخول باستخدام Google أو 42.",
    oauthFailed:
      "تعذر إكمال تسجيل الدخول باستخدام Google أو 42. يرجى المحاولة مرة أخرى.",
    twoFactorHeading: "التحقق بخطوتين",
    twoFactorContext: "أدخل الرمز الذي أرسلناه إلى بريدك الإلكتروني.",
    twoFactorPrompt: "أدخل الرمز المكوّن من 6 أرقام",
    twoFactorVerify: "تحقق",
    twoFactorBack: "استخدام حساب مختلف",
    twoFactorError: "الرمز غير صحيح. يرجى المحاولة مرة أخرى.",
    twoFactorLoading: "جارٍ التحقق من طلب التحقق…",
    twoFactorExpired: "انتهت صلاحية التحقق. يرجى تسجيل الدخول مجددًا.",
  },
} as const;

export function initialLanguage(): LoginLanguage {
  return getLanguageCode(
    typeof navigator === "undefined" ? undefined : navigator.language,
  );
}

export function LanguageMenu({
  language,
  onChange,
  label,
}: {
  language: LoginLanguage;
  onChange: (language: LoginLanguage) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function closeOnOutsideClick(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="auth-login-language" ref={menuRef}>
      <button
        type="button"
        className="auth-login-language-trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <img src={languageGlobe} width="20" height="20" alt="" />
        <span>{language.toUpperCase()}</span>
        <img src={languageChevron} width="16" height="16" alt="" />
      </button>

      {open && (
        <div
          className="auth-login-language-menu"
          role="listbox"
          aria-label={label}
        >
          {LANGUAGES.map((option) => (
            <button
              type="button"
              role="option"
              aria-selected={option.code === language}
              className="auth-login-language-option"
              key={option.code}
              onClick={() => {
                onChange(option.code);
                setOpen(false);
              }}
            >
              <span lang={option.code}>{option.label}</span>
              <span aria-hidden="true">{option.code.toUpperCase()}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function SehatyLoginLogo({ arabic }: { arabic: boolean }) {
  return (
    <Link className="auth-login-logo" to="/" aria-label="Sehaty">
      <img
        className="auth-login-logo-standard"
        src={arabic ? logoAr : logoEn}
        width={arabic ? 131 : 159}
        height="54"
        alt=""
      />
      <span className="auth-login-logo-compact" aria-hidden="true">
        <img src={compactSymbol} width="24" height="24" alt="" />
        <span>{arabic ? "صحتي" : "sehaty"}</span>
      </span>
    </Link>
  );
}

export function AuthBackdrop() {
  return (
    <div className="auth-login-backdrop" aria-hidden="true">
      <div className="auth-login-room-art">
        <img src={patientRoom} width="1440" height="1000" alt="" />
      </div>
      <div className="auth-login-plant-art">
        <img src={foregroundPlants} width="330" height="480" alt="" />
      </div>
      <div className="auth-login-mobile-accent">
        <img src={mobileAccent} width="120" height="120" alt="" />
      </div>
    </div>
  );
}

function GoogleProviderMark() {
  return (
    <span className="auth-login-google-mark" aria-hidden="true">
      <img src={googleMark} width="20" height="20" alt="" />
    </span>
  );
}

function FortytwoProviderMark() {
  return (
    <span className="auth-login-fortytwo-tile" aria-hidden="true">
      <span className="auth-login-fortytwo-mark">
        <img
          className="auth-login-fortytwo-mask"
          src={fortytwoMask}
          width="15.8133"
          height="19.8854"
          alt=""
        />
        <img
          className="auth-login-fortytwo-a"
          src={fortytwoA}
          width="5.11628"
          height="5.11628"
          alt=""
        />
        <img
          className="auth-login-fortytwo-b"
          src={fortytwoB}
          width="10.2326"
          height="15.814"
          alt=""
        />
        <img
          className="auth-login-fortytwo-c"
          src={fortytwoC}
          width="5.11628"
          height="5.11628"
          alt=""
        />
      </span>
    </span>
  );
}

function ProviderButton({
  label,
  provider,
  disabled,
  onClick,
}: {
  label: string;
  provider: OAuthProvider;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="auth-login-provider"
      type="button"
      disabled={disabled}
      onClick={onClick}
    >
      <span className="auth-login-provider-slot">
        {provider === "google" ? (
          <GoogleProviderMark />
        ) : (
          <FortytwoProviderMark />
        )}
      </span>
      <span className="auth-login-provider-label">{label}</span>
      <span className="auth-login-provider-slot" aria-hidden="true" />
    </button>
  );
}

export function LoginInput({
  label,
  type,
  value,
  placeholder,
  autoComplete,
  disabled,
  direction = "ltr",
  showPasswordLabel,
  hidePasswordLabel,
  onChange,
}: {
  label: string;
  type: "text" | "email" | "password";
  value: string;
  placeholder?: string;
  autoComplete: string;
  disabled: boolean;
  direction?: "ltr" | "rtl" | "auto";
  showPasswordLabel?: string;
  hidePasswordLabel?: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const inputId = useId();
  const [showPassword, setShowPassword] = useState(false);
  const password = type === "password";

  return (
    <div className="auth-login-field">
      <label htmlFor={inputId}>{label}</label>
      <div
        className={`auth-login-input-wrap${password ? " auth-login-password-wrap" : ""}`}
      >
        <input
          id={inputId}
          type={password && showPassword ? "text" : type}
          dir={direction}
          value={value}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        />
        {password && (
          <button
            type="button"
            className="auth-login-password-toggle"
            aria-label={
              showPassword
                ? (hidePasswordLabel ?? t("interface.hidePassword"))
                : (showPasswordLabel ?? t("interface.showPassword"))
            }
            onClick={() => setShowPassword((value) => !value)}
          >
            <img
              src={showPassword ? eyeShown : eyeHidden}
              width="18"
              height="16"
              alt=""
            />
          </button>
        )}
      </div>
    </div>
  );
}

function CredentialsForm({
  copy,
  onTwoFactorRequired,
}: {
  copy: (typeof LOGIN_COPY)[LoginLanguage];
  onTwoFactorRequired: (challenge: TwoFactorRequiredResponse) => void;
}) {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [oauthProvider, setOAuthProvider] = useState<OAuthProvider | null>(
    null,
  );
  const [oauthErrorMessage, setOAuthErrorMessage] = useState<string | null>(
    null,
  );
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const parameters = new URLSearchParams(location.search);
    const oauthError = parameters.get("oauth_error");
    if (!oauthError) return;

    setOAuthErrorMessage(
      oauthError === "access_denied" ? copy.oauthDenied : copy.oauthFailed,
    );
    parameters.delete("oauth_error");

    const remainingSearch = parameters.toString();
    navigate(
      {
        pathname: location.pathname,
        search: remainingSearch ? `?${remainingSearch}` : "",
        hash: location.hash,
      },
      { replace: true, state: location.state },
    );
  }, [
    copy.oauthDenied,
    copy.oauthFailed,
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);

  function beginOAuth(provider: OAuthProvider) {
    if (isLoading || oauthProvider) return;
    setOAuthProvider(provider);
    setErrorMessage(null);
    setOAuthErrorMessage(null);
    startOAuthLogin(provider);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading || !email || !password) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage(t("interface.emailInvalid"));
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const result = await login({ email, password });
      if ("twofa_required" in result) {
        onTwoFactorRequired(result);
        return;
      }
      navigate(getPostLoginDestination(result.roles, location.state), {
        replace: true,
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setErrorMessage(copy.credentialsError);
      } else if (error instanceof Error) {
        setErrorMessage(localizeError(error, copy.unknownError));
      } else {
        setErrorMessage(copy.unknownError);
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form className="auth-login-form" onSubmit={submit} noValidate>
      <div className="auth-login-fields">
        <LoginInput
          label={copy.email}
          type="email"
          value={email}
          placeholder={copy.emailPlaceholder}
          autoComplete="email"
          disabled={isLoading}
          onChange={(value) => {
            setEmail(value);
            setErrorMessage(null);
          }}
        />
        <LoginInput
          label={copy.password}
          type="password"
          value={password}
          autoComplete="current-password"
          disabled={isLoading}
          showPasswordLabel={copy.showPassword}
          hidePasswordLabel={copy.hidePassword}
          onChange={(value) => {
            setPassword(value);
            setErrorMessage(null);
          }}
        />
        <Link className="auth-password-link" to="/forgot-password">
          {copy.forgotPassword}
        </Link>
      </div>

      {errorMessage && (
        <p className="auth-login-alert" role="alert">
          {errorMessage}
        </p>
      )}

      <button
        className="auth-login-submit"
        type="submit"
        disabled={isLoading || !email || !password}
        aria-busy={isLoading || undefined}
      >
        {isLoading && (
          <span className="auth-login-spinner" aria-hidden="true" />
        )}
        <span>{copy.signIn}</span>
      </button>

      <div className="auth-login-divider" aria-hidden="true">
        <span />
        <small>{copy.or}</small>
        <span />
      </div>

      {oauthErrorMessage && (
        <p className="auth-login-alert" role="alert">
          {oauthErrorMessage}
        </p>
      )}

      <div className="auth-login-providers">
        <ProviderButton
          label={copy.google}
          provider="google"
          disabled={isLoading || oauthProvider !== null}
          onClick={() => beginOAuth("google")}
        />
        <ProviderButton
          label={copy.fortytwo}
          provider="42"
          disabled={isLoading || oauthProvider !== null}
          onClick={() => beginOAuth("42")}
        />
      </div>
    </form>
  );
}

function TwoFactorForm({
  copy,
  challengeId,
  onBack,
}: {
  copy: (typeof LOGIN_COPY)[LoginLanguage];
  challengeId: string;
  onBack: () => void;
}) {
  const { t } = useTranslation();
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { verifyTwoFactorLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  async function verify(code: string) {
    if (isLoading || code.length !== 6) return;
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const user = await verifyTwoFactorLogin({
        challenge_id: challengeId,
        code,
      });
      navigate(getPostLoginDestination(user.roles, location.state), {
        replace: true,
      });
    } catch (error) {
      setDigits(Array(6).fill(""));
      if (error instanceof ApiError || error instanceof Error) {
        setErrorMessage(localizeError(error, copy.twoFactorError));
      } else {
        setErrorMessage(copy.twoFactorError);
      }
      inputs.current[0]?.focus();
    } finally {
      setIsLoading(false);
    }
  }

  function updateDigit(index: number, rawValue: string) {
    const value = rawValue.replace(/\D/g, "").slice(-1);
    const next = [...digits];
    next[index] = value;
    setDigits(next);
    setErrorMessage(null);

    if (value && index < 5) inputs.current[index + 1]?.focus();
    if (next.every(Boolean)) void verify(next.join(""));
  }

  return (
    <form
      className="auth-login-two-factor"
      onSubmit={(event) => {
        event.preventDefault();
        if (digits.every(Boolean)) void verify(digits.join(""));
      }}
    >
      <p>{copy.twoFactorPrompt}</p>
      <div className="auth-login-otp" dir="ltr">
        {digits.map((digit, index) => (
          <input

            key={index}
            ref={(input) => {
              inputs.current[index] = input;
            }}
            value={digit}
            inputMode="numeric"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            aria-label={t("interface.codeDigit", { number: index + 1 })}
            disabled={isLoading}
            onChange={(event) => updateDigit(index, event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Backspace" && !digit && index > 0) {
                inputs.current[index - 1]?.focus();
              }
            }}
          />
        ))}
      </div>
      {errorMessage && (
        <p className="auth-login-alert" role="alert">
          {errorMessage}
        </p>
      )}
      <button
        className="auth-login-submit"
        type="submit"
        disabled={isLoading || !digits.every(Boolean)}
      >
        {copy.twoFactorVerify}
      </button>
      <button
        className="auth-login-two-factor-back"
        type="button"
        onClick={onBack}
      >
        {copy.twoFactorBack}
      </button>
    </form>
  );
}

export default function LoginPage() {
  const { i18n } = useTranslation();
  const language = getLanguageCode(
    i18n.resolvedLanguage || i18n.language || initialLanguage(),
  );
  const [twoFactorChallenge, setTwoFactorChallenge] =
    useState<TwoFactorRequiredResponse | null>(null);
  const arabic = language === "ar";
  const copy = LOGIN_COPY[language];

  const location = useLocation();
  const navigate = useNavigate();
  const oauthTwoFactorPending =
    new URLSearchParams(location.search).get("oauth_2fa") === "1";
  const [isResumingOAuth, setIsResumingOAuth] = useState(oauthTwoFactorPending);
  const [oauthResumeError, setOAuthResumeError] =
    useState<"expired" | "failed" | null>(null);

  useEffect(() => {
    if (!oauthTwoFactorPending) {
      setIsResumingOAuth(false);
      return;
    }

    let active = true;
    setIsResumingOAuth(true);
    setOAuthResumeError(null);

    async function resumeOAuth() {
      try {
        const challenge = await getPendingOAuthTwoFactor();
        if (active) setTwoFactorChallenge(challenge);
      } catch (error) {
        if (active) {
          setOAuthResumeError(
            error instanceof ApiError && error.status === 401
              ? "expired"
              : "failed",
          );
        }
      } finally {
        if (active) setIsResumingOAuth(false);
      }
    }

    void resumeOAuth();
    return () => {
      active = false;
    };
  }, [oauthTwoFactorPending]);

  function leaveTwoFactor() {
    setTwoFactorChallenge(null);
    setOAuthResumeError(null);
    navigate("/login", { replace: true, state: location.state });
  }

  return (
    <div
      className="auth-login-page"
      dir={arabic ? "rtl" : "ltr"}
      lang={language}
      data-two-factor={twoFactorChallenge ? "true" : "false"}
    >
      <AuthBackdrop />

      <header className="auth-login-header">
        <SehatyLoginLogo arabic={arabic} />
        <LanguageMenu
          language={language}
          onChange={(nextLanguage) => {
            void i18n.changeLanguage(nextLanguage);
          }}
          label={copy.selectLanguage}
        />
      </header>

      <main className="auth-login-card">
        <div className="auth-login-intro">
          <Link className="auth-login-back" to="/">
            {!arabic && <img src={backArrowEn} width="14" height="11" alt="" />}
            <span>{copy.back}</span>
            {arabic && <img src={backArrowAr} width="14" height="11" alt="" />}
          </Link>
          <h1>{twoFactorChallenge ? copy.twoFactorHeading : copy.heading}</h1>
          <p>{twoFactorChallenge ? copy.twoFactorContext : copy.context}</p>
        </div>

        {oauthResumeError && (
          <p className="auth-login-alert" role="alert">
            {oauthResumeError === "expired"
              ? copy.twoFactorExpired
              : copy.oauthFailed}
          </p>
        )}

        {isResumingOAuth ? (
          <p role="status" aria-live="polite">
            {copy.twoFactorLoading}
          </p>
        ) : twoFactorChallenge ? (
          <TwoFactorForm
            key={twoFactorChallenge.challenge_id}
            copy={copy}
            challengeId={twoFactorChallenge.challenge_id}
            onBack={leaveTwoFactor}
          />
        ) : (
          <>
            <CredentialsForm
              key={language}
              copy={copy}
              onTwoFactorRequired={setTwoFactorChallenge}
            />
            <p className="auth-login-register-link">
              <span>{copy.noAccount}</span>{" "}
              <Link to="/register">{copy.createAccount}</Link>
            </p>
          </>
        )}
      </main>

      <p className="auth-login-tagline">{copy.tagline}</p>

      <footer className="auth-login-footer">
        <a href="mailto:sehatytrance@gmail.com">{copy.contact}</a>
        <Link to="/privacy">{copy.privacy}</Link>
        <Link to="/terms">{copy.terms}</Link>
      </footer>
    </div>
  );
}

