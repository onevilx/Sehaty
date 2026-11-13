import React, { useState, useRef, useEffect, useCallback, useId } from "react";
import { useLocation, useNavigate } from "react-router";
import { ApiError, startOAuthLogin } from "../../auth/auth-api";
import { useAuth } from "../../auth/AuthContext";
import { Sun, Moon, ChevronDown, Check } from "lucide-react";
import type {
  OAuthProvider,
  TwoFactorRequiredResponse,
} from "../../auth/types";
import { Button } from "../components/ui/Button";

// ── Types ──────────────────────────────────────────────────────────────────────

type Lang = "en" | "fr" | "ar";

interface RequestedLocation {
  pathname?: string;
  search?: string;
  hash?: string;
}

interface LoginRouteState {
  from?: RequestedLocation;
}
// ── Strings ────────────────────────────────────────────────────────────────────

const STRINGS = {
  en: {
    login: {
      heading: "Welcome back",
      context: "Sign in to your Sehaty account.",
      email: "Email",
      emailPlaceholder: "amina@example.ma",
      password: "Password",
      show: "Show",
      hide: "Hide",
      forgotPassword: "Forgot password?",
      signIn: "Sign in",
      or: "or",
      google: "Continue with Google",
      fortytwo: "Continue with 42",
      noAccount: "New here?",
      createAccount: "Create an account",
    },
    register: {
      heading: "Create your account",
      context: "Free for patients, always.",
      fullName: "Full name",
      namePlaceholder: "Amina Benali",
      email: "Email",
      emailPlaceholder: "amina@example.ma",
      password: "Password",
      show: "Show",
      hide: "Hide",
      language: "Language",
      agreePrefix: "I agree to the ",
      privacy: "Privacy Policy",
      and: " and ",
      terms: "Terms of Service",
      acceptHint: "Accept the terms to continue",
      createAccount: "Create account",
      haveAccount: "Already have an account?",
      signIn: "Sign in",
      successHeading: "Check your inbox",
      successBody: "We sent a confirmation link to your email address.",
    },
    twoFactor: {
      heading: "Two-factor authentication",
      context: "Enter the code we sent to your email.",
      prompt: "Enter your 6-digit code",
      differentAccount: "Use a different account",
      verify: "Verify",
    },
    errors: {
      credentials: "Incorrect email or password.",
      rateLimited: "Too many attempts. Try again in",
      twoFactor: "Incorrect code. Please try again.",
      oauthDenied: "Google or 42 sign-in was cancelled.",
      oauthFailed:
        "We couldn't complete Google or 42 sign-in. Please try again.",
    },
    strength: {
      weak: "Add a number or symbol to make this stronger.",
      fair: "Add one more word to make this stronger.",
      strong: "Strong password.",
    },
    footer: { privacy: "Privacy", terms: "Terms", sep: "·" },
    sideNote: "23 patients seen today at Clinique Al Amal",
  },
  fr: {
    login: {
      heading: "Bon retour",
      context: "Connectez-vous à votre compte Sehaty.",
      email: "E-mail",
      emailPlaceholder: "amina@example.ma",
      password: "Mot de passe",
      show: "Afficher",
      hide: "Masquer",
      forgotPassword: "Mot de passe oublié ?",
      signIn: "Se connecter",
      or: "ou",
      google: "Continuer avec Google",
      fortytwo: "Continuer avec 42",
      noAccount: "Nouveau ?",
      createAccount: "Créer un compte",
    },
    register: {
      heading: "Créer votre compte",
      context: "Gratuit pour les patients, toujours.",
      fullName: "Nom complet",
      namePlaceholder: "Amina Benali",
      email: "E-mail",
      emailPlaceholder: "amina@example.ma",
      password: "Mot de passe",
      show: "Afficher",
      hide: "Masquer",
      language: "Langue",
      agreePrefix: "J'accepte la ",
      privacy: "Politique de confidentialité",
      and: " et les ",
      terms: "Conditions d'utilisation",
      acceptHint: "Acceptez les conditions pour continuer",
      createAccount: "Créer le compte",
      haveAccount: "Déjà un compte ?",
      signIn: "Se connecter",
      successHeading: "Vérifiez votre boîte mail",
      successBody: "Nous vous avons envoyé un lien de confirmation.",
    },
    twoFactor: {
      heading: "Authentification à deux facteurs",
      context: "Entrez le code envoyé à votre adresse e-mail.",
      prompt: "Entrez votre code à 6 chiffres",
      differentAccount: "Utiliser un autre compte",
      verify: "Vérifier",
    },
    errors: {
      credentials: "E-mail ou mot de passe incorrect.",
      rateLimited: "Trop de tentatives. Réessayez dans",
      twoFactor: "Code incorrect. Veuillez réessayer.",
      oauthDenied: "La connexion avec Google ou 42 a été annulée.",
      oauthFailed:
        "Impossible de terminer la connexion avec Google ou 42. Veuillez réessayer.",
    },
    strength: {
      weak: "Ajoutez un chiffre ou un symbole pour le renforcer.",
      fair: "Ajoutez un mot de plus pour le renforcer.",
      strong: "Mot de passe solide.",
    },
    footer: { privacy: "Confidentialité", terms: "Conditions", sep: "·" },
    sideNote: "23 patients vus aujourd'hui à la Clinique Al Amal",
  },
  ar: {
    login: {
      heading: "مرحبا بعودتك",
      context: "سجّل دخولك إلى حسابك في صحّتي.",
      email: "البريد الإلكتروني",
      emailPlaceholder: "amina@example.ma",
      password: "كلمة المرور",
      show: "إظهار",
      hide: "إخفاء",
      forgotPassword: "نسيت كلمة المرور؟",
      signIn: "تسجيل الدخول",
      or: "أو",
      google: "المتابعة عبر Google",
      fortytwo: "المتابعة عبر 42",
      noAccount: "لست عضوًا؟",
      createAccount: "إنشاء حساب",
    },
    register: {
      heading: "إنشاء حسابك",
      context: "مجاني للمرضى دائمًا.",
      fullName: "الاسم الكامل",
      namePlaceholder: "أمينة بنعلي",
      email: "البريد الإلكتروني",
      emailPlaceholder: "amina@example.ma",
      password: "كلمة المرور",
      show: "إظهار",
      hide: "إخفاء",
      language: "اللغة",
      agreePrefix: "أوافق على ",
      privacy: "سياسة الخصوصية",
      and: " و ",
      terms: "شروط الخدمة",
      acceptHint: "وافق على الشروط للمتابعة",
      createAccount: "إنشاء الحساب",
      haveAccount: "لديك حساب بالفعل؟",
      signIn: "تسجيل الدخول",
      successHeading: "تحقق من بريدك الوارد",
      successBody: "أرسلنا رابط التأكيد إلى عنوان بريدك الإلكتروني.",
    },
    twoFactor: {
      heading: "التحقق بخطوتين",
      context: "أدخل الرمز الذي أرسلناه إلى بريدك الإلكتروني.",
      prompt: "أدخل الرمز المكوّن من 6 أرقام",
      differentAccount: "استخدام حساب مختلف",
      verify: "تحقق",
    },
    errors: {
      credentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
      rateLimited: "محاولات كثيرة. أعد المحاولة خلال",
      twoFactor: "الرمز غير صحيح. يرجى المحاولة مرة أخرى.",
      oauthDenied: "تم إلغاء تسجيل الدخول باستخدام Google أو 42.",
      oauthFailed:
        "تعذر إكمال تسجيل الدخول باستخدام Google أو 42. يرجى المحاولة مرة أخرى.",
    },
    strength: {
      weak: "أضف رقمًا أو رمزًا لتقوية كلمة المرور.",
      fair: "أضف كلمة أخرى لتقوية كلمة المرور.",
      strong: "كلمة مرور قوية.",
    },
    footer: { privacy: "الخصوصية", terms: "الشروط", sep: "·" },
    sideNote: "23 مريضًا تمت رؤيتهم اليوم في عيادة الأمل",
  },
} as const;

// ── Global CSS ─────────────────────────────────────────────────────────────────

const AUTH_CSS = `
  /* Autofill — override Chrome yellow */
  .auth-field:-webkit-autofill,
  .auth-field:-webkit-autofill:hover,
  .auth-field:-webkit-autofill:focus {
    -webkit-text-fill-color: var(--forest);
    -webkit-box-shadow: 0 0 0 1000px var(--surface) inset;
    transition: background-color 5000s ease-in-out 0s;
  }

  /* Blob drift */
  @keyframes auth-drift-a {
    from { transform: translate(0, 0) scale(1); }
    to   { transform: translate(5%, -8%) scale(1.10); }
  }
  @keyframes auth-drift-b {
    from { transform: translate(0, 0) scale(1.06); }
    to   { transform: translate(-6%, 10%) scale(0.93); }
  }
  @media (prefers-reduced-motion: no-preference) {
    .auth-blob-a { animation: auth-drift-a 20s ease-in-out infinite alternate; }
    .auth-blob-b { animation: auth-drift-b 20s ease-in-out infinite alternate; }
  }

  /* Full-bleed card below 480 px */
  @media (max-width: 479px) {
    .auth-card { max-width:100% !important; border-radius:0 !important;
                 box-shadow:none !important; padding:32px 24px !important; }
    .auth-scroll { padding-inline:0 !important; }
  }

  /* Hide queue panel below 768 px */
  @media (max-width: 767px) {
    .auth-panel-bg { display:none !important; }
  }
`;

function AuthStyles() {
  useEffect(() => {
    if (document.getElementById("auth-css")) return;
    const el = document.createElement("style");
    el.id = "auth-css";
    el.textContent = AUTH_CSS;
    document.head.appendChild(el);
    return () => {
      el.remove();
    };
  }, []);
  return null;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function passwordStrength(pw: string): "weak" | "fair" | "strong" {
  if (pw.length < 6) return "weak";
  if (pw.length >= 10 && /[0-9!@#$%^&*_\-+=]/.test(pw)) return "strong";
  return "fair";
}

// ── Theme hook ─────────────────────────────────────────────────────────────────

function useTheme() {
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    typeof document !== "undefined"
      ? ((document.documentElement.getAttribute("data-theme") ?? "light") as
          | "light"
          | "dark")
      : "light",
  );
  const toggle = useCallback(() => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    setTheme(next);
  }, [theme]);
  return { theme, toggle };
}

// ── Font constants ─────────────────────────────────────────────────────────────

const F = {
  plex: "'IBM Plex Sans Arabic', sans-serif",
  mono: "'IBM Plex Mono', monospace",
  tajawal: "'Tajawal', sans-serif",
  readex: "'Readex Pro', sans-serif",
} as const;

// ── Lang options ───────────────────────────────────────────────────────────────

const LANG_OPTS: Array<{
  code: Lang;
  native: string;
  label: string;
  script: string;
}> = [
  { code: "en", native: "EN", label: "English", script: "Latin" },
  { code: "fr", native: "FR", label: "Français", script: "Latin" },
  { code: "ar", native: "ع", label: "العربية", script: "Arabic" },
];

// ── Marks ──────────────────────────────────────────────────────────────────────

function GoogleMark() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 01-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 009 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 00.957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z"
      />
    </svg>
  );
}

// 42 network logo mark — geometric path approximation at 18×18
function FortytwoMark() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 20 17"
      aria-hidden="true"
      fill="none"
      style={{ flexShrink: 0 }}
    >
      {/* "4" — diagonal + vertical + crossbar */}
      <polyline
        points="1.5,12.5 5.5,2 5.5,15.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="0.5"
        y1="12.5"
        x2="8.5"
        y2="12.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* "2" — arc top, diagonal sweep, flat base */}
      <path
        d="M10.5,5.5 A3.5,3.5 0 1,1 17.5,5.5 L10.5,15.5 H18.5"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// ── Lang dropdown — same design as landing page nav ────────────────────────────

interface LangDropdownProps {
  lang: Lang;
  setLang: (l: Lang) => void;
}

function AuthLangDropdown({ lang, setLang }: LangDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const current = LANG_OPTS.find((o) => o.code === lang)!;

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Select language"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "4px",
          fontFamily: F.mono,
          fontSize: "12px",
          fontWeight: 700,
          letterSpacing: "0.04em",
          color: "var(--forest)",
          background: "var(--fog)",
          border: "1px solid var(--line)",
          borderRadius: "var(--radius-pill)",
          padding: "0 10px 0 12px",
          height: "32px",
          minHeight: "44px",
          cursor: "pointer",
        }}
      >
        {current.native}
        <ChevronDown
          size={11}
          aria-hidden="true"
          style={{ flexShrink: 0, opacity: 0.6 }}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Language"
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            insetInlineEnd: 0,
            background: "var(--paper)",
            borderRadius: "var(--radius-card)",
            border: "1px solid var(--line)",
            boxShadow:
              "0 8px 32px color-mix(in srgb, var(--forest) 14%, transparent)",
            zIndex: 200,
            minWidth: "180px",
            overflow: "hidden",
          }}
        >
          {LANG_OPTS.map(({ code, label, script }, i) => {
            const active = lang === code;
            return (
              <button
                key={code}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setLang(code);
                  setOpen(false);
                }}
                style={{
                  width: "100%",
                  height: "48px",
                  display: "flex",
                  alignItems: "center",
                  paddingInline: "var(--space-4)",
                  gap: "var(--space-3)",
                  background: active ? "var(--fog)" : "none",
                  border: "none",
                  borderBottom:
                    i < LANG_OPTS.length - 1 ? "1px solid var(--line)" : "none",
                  cursor: "pointer",
                  textAlign: "start",
                }}
              >
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontFamily: code === "ar" ? F.tajawal : F.plex,
                      fontSize: "0.9rem",
                      fontWeight: 600,
                      color: "var(--forest)",
                      lineHeight: 1.2,
                    }}
                  >
                    {label}
                  </div>
                  <div
                    style={{
                      fontFamily: F.mono,
                      fontSize: "10px",
                      color: "var(--slate)",
                      marginTop: "2px",
                      letterSpacing: "0.04em",
                    }}
                  >
                    {script}
                  </div>
                </div>
                {active && (
                  <Check
                    size={14}
                    aria-hidden="true"
                    style={{ color: "var(--spring)", flexShrink: 0 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── AuthField — input with animated label + dark-mode–safe fill ────────────────

interface AuthFieldProps {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string;
  placeholder?: string;
  autoComplete?: string;
}

function AuthField({
  label,
  type = "text",
  value,
  onChange,
  disabled,
  error,
  placeholder,
  autoComplete,
}: AuthFieldProps) {
  const id = useId();
  const [focused, setFocused] = useState(false);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <label
        htmlFor={id}
        style={{
          fontFamily: F.plex,
          fontSize: "13px",
          lineHeight: "16px",
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: focused ? "var(--forest)" : "var(--slate)",
          transition: "color 150ms ease",
        }}
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        disabled={disabled}
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="auth-field"
        style={{
          width: "100%",
          height: "56px",
          paddingInlineStart: "20px",
          // extra end padding to protect placeholder from browser chrome (autofill icon etc.)
          paddingInlineEnd: "24px",
          borderRadius: "var(--radius-pill)",
          border: `1.5px solid ${
            error
              ? "var(--coral-ink)"
              : focused
                ? "var(--forest)"
                : "var(--line-strong)"
          }`,
          // --surface matches the card; keeps input visible via its border, not its depth
          background: "var(--surface)",
          color: "var(--forest)",
          fontFamily: F.plex,
          fontSize: "17px",
          lineHeight: "28px",
          outline: "none",
          boxShadow: focused
            ? "0 0 0 3px color-mix(in srgb, var(--forest) 16%, transparent)"
            : "none",
          transition: "border-color 150ms ease, box-shadow 150ms ease",
          opacity: disabled ? 0.5 : 1,
          cursor: disabled ? "not-allowed" : "auto",
        }}
      />
      {error && (
        <p
          style={{
            fontFamily: F.plex,
            fontSize: "15px",
            lineHeight: "24px",
            color: "var(--coral-ink)",
            margin: 0,
          }}
        >
          {error}
        </p>
      )}
    </div>
  );
}

// ── PasswordField ─────────────────────────────────────────────────────────────

interface PasswordFieldProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  error?: string;
  autoComplete?: string;
  showLabel: string;
  hideLabel: string;
}

function PasswordField({
  label,
  value,
  onChange,
  disabled,
  error,
  autoComplete,
  showLabel,
  hideLabel,
}: PasswordFieldProps) {
  const id = useId();
  const [show, setShow] = useState(false);
  const [focused, setFocused] = useState(false);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
      <label
        htmlFor={id}
        style={{
          fontFamily: F.plex,
          fontSize: "13px",
          lineHeight: "16px",
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: focused ? "var(--forest)" : "var(--slate)",
          transition: "color 150ms ease",
        }}
      >
        {label}
      </label>
      <div style={{ position: "relative" }}>
        <input
          id={id}
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          disabled={disabled}
          autoComplete={autoComplete ?? "current-password"}
          className="auth-field"
          style={{
            width: "100%",
            height: "56px",
            paddingInlineStart: "20px",
            // reserve room for "Show"/"Hide" button on both LTR and RTL
            paddingInlineEnd: "80px",
            borderRadius: "var(--radius-pill)",
            border: `1.5px solid ${
              error
                ? "var(--coral-ink)"
                : focused
                  ? "var(--forest)"
                  : "var(--line-strong)"
            }`,
            background: "var(--surface)",
            color: "var(--forest)",
            fontFamily: F.plex,
            fontSize: "17px",
            lineHeight: "28px",
            outline: "none",
            boxShadow: focused
              ? "0 0 0 3px color-mix(in srgb, var(--forest) 16%, transparent)"
              : "none",
            transition: "border-color 150ms ease, box-shadow 150ms ease",
            opacity: disabled ? 0.5 : 1,
            cursor: disabled ? "not-allowed" : "auto",
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setShow((s) => !s)}
          style={{
            position: "absolute",
            insetInlineEnd: "16px",
            top: "50%",
            transform: "translateY(-50%)",
            background: "none",
            border: "none",
            padding: "4px 8px",
            cursor: "pointer",
            fontFamily: F.plex,
            fontSize: "13px",
            fontWeight: 700,
            letterSpacing: "0.04em",
            color: "var(--slate)",
            transition: "color 150ms ease",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = "var(--forest)")}
          onMouseLeave={(e) => (e.currentTarget.style.color = "var(--slate)")}
        >
          {show ? hideLabel : showLabel}
        </button>
      </div>
      {error && (
        <p
          style={{
            fontFamily: F.plex,
            fontSize: "15px",
            lineHeight: "24px",
            color: "var(--coral-ink)",
            margin: 0,
          }}
        >
          {error}
        </p>
      )}
    </div>
  );
}

// ── OrDivider — 1px --line rule, --surface chip masks the line ─────────────────

function OrDivider({ label }: { label: string }) {
  return (
    <div
      style={{
        position: "relative",
        height: "20px",
        display: "flex",
        alignItems: "center",
      }}
      aria-hidden="true"
    >
      {/* The rule — full width, 1px, --line colour */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          top: "50%",
          height: "1px",
          background: "var(--line)",
        }}
      />
      {/* The chip — same bg as card, masks the rule, no border of its own */}
      <span
        style={{
          position: "relative",
          zIndex: 1,
          margin: "0 auto",
          background: "var(--surface)",
          padding: "0 12px",
          fontFamily: F.plex,
          fontSize: "13px",
          color: "var(--slate)",
          userSelect: "none",
        }}
      >
        {label}
      </span>
    </div>
  );
}

// ── Provider button — mark pinned start side, label centred ───────────────────

interface ProviderButtonProps {
  label: string;
  mark: React.ReactNode;
  disabled?: boolean;
  onClick: () => void;
}

function ProviderButton({
  label,
  mark,
  disabled,
  onClick,
}: ProviderButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      style={{
        position: "relative",
        width: "100%",
        height: "48px",
        borderRadius: "var(--radius-pill)",
        border: "1.5px solid var(--line-strong)",
        background: "var(--surface)",
        color: "var(--forest)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: F.plex,
        fontSize: "16px",
        fontWeight: 600,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1,
        transition: "background 150ms ease",
      }}
      onMouseEnter={(e) => {
        if (!disabled)
          (e.currentTarget as HTMLButtonElement).style.background =
            "var(--fog)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background =
          "var(--surface)";
      }}
      onClick={onClick}
    >
      <span
        style={{
          position: "absolute",
          insetInlineStart: "16px",
          display: "flex",
          alignItems: "center",
        }}
      >
        {mark}
      </span>
      {label}
    </button>
  );
}

// ── Custom checkbox — design system style ──────────────────────────────────────

interface AuthCheckboxProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  children: React.ReactNode;
}

function AuthCheckbox({
  checked,
  onChange,
  disabled,
  children,
}: AuthCheckboxProps) {
  const id = useId();
  return (
    <label
      htmlFor={id}
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: "12px",
        cursor: disabled ? "not-allowed" : "pointer",
        // 48px min tap area includes the label text line-height
        minHeight: "48px",
      }}
    >
      {/* Hidden native input for accessibility + keyboard */}
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        style={{
          position: "absolute",
          opacity: 0,
          width: 0,
          height: 0,
          pointerEvents: "none",
        }}
      />
      {/* Visual checkbox — 24×24, radius 6 */}
      <span
        style={{
          width: "24px",
          height: "24px",
          borderRadius: "6px",
          border: `1.5px solid ${checked ? "transparent" : "var(--line-strong)"}`,
          background: checked ? "var(--spring)" : "var(--surface)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          marginTop: "2px",
          transition: "background 150ms ease, border-color 150ms ease",
          cursor: disabled ? "not-allowed" : "pointer",
        }}
        role="presentation"
      >
        {checked && (
          <svg
            width="13"
            height="10"
            viewBox="0 0 13 10"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M1.5 5 L5 8.5 L11.5 1.5"
              stroke="var(--on-brand)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </span>
      {children}
    </label>
  );
}

// ── OTP Input ──────────────────────────────────────────────────────────────────

interface OtpInputProps {
  values: string[];
  onChange: (v: string[]) => void;
  onComplete: (code: string) => void;
  error: boolean;
  disabled: boolean;
}

function OtpInput({
  values,
  onChange,
  onComplete,
  error,
  disabled,
}: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>(Array(6).fill(null));

  useEffect(() => {
    if (error) refs.current[0]?.focus();
  }, [error]);

  function handleChange(i: number, raw: string) {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = [...values];
    next[i] = digit;
    onChange(next);
    if (digit && i < 5) refs.current[i + 1]?.focus();
    if (next.every((v) => v !== "") && digit) onComplete(next.join(""));
  }

  function handleKeyDown(i: number, e: React.KeyboardEvent) {
    if (e.key === "Backspace" && !values[i] && i > 0)
      refs.current[i - 1]?.focus();
  }

  function handlePaste(e: React.ClipboardEvent) {
    e.preventDefault();
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    const next = Array(6).fill("") as string[];
    for (let i = 0; i < text.length; i++) next[i] = text[i];
    onChange(next);
    refs.current[Math.min(text.length, 5)]?.focus();
    if (text.length === 6) onComplete(text);
  }

  return (
    <div
      style={{ display: "flex", gap: "8px", justifyContent: "center" }}
      dir="ltr"
    >
      {values.map((v, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]"
          maxLength={1}
          value={v}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          style={{
            width: "56px",
            height: "56px",
            textAlign: "center",
            borderRadius: "12px",
            border: `1.5px solid ${error ? "var(--coral-ink)" : "var(--line-strong)"}`,
            background: "var(--surface)",
            color: "var(--forest)",
            fontFamily: F.mono,
            fontSize: "24px",
            fontWeight: 600,
            fontVariantNumeric: "tabular-nums",
            outline: "none",
            boxShadow: error
              ? "0 0 0 3px color-mix(in srgb, var(--coral-ink) 20%, transparent)"
              : undefined,
            transition: "border-color 150ms, box-shadow 150ms",
            opacity: disabled ? 0.5 : 1,
          }}
        />
      ))}
    </div>
  );
}

// ── Queue panel background (blurred decoration) ────────────────────────────────

function QueuePanelBg() {
  const lbl: React.CSSProperties = {
    fontFamily: F.mono,
    fontSize: "11px",
    letterSpacing: "0.1em",
    textTransform: "uppercase",
    color: "var(--slate)",
  };
  const rows = [
    { t: "A-047", n: "Fatima Ouhammou", p: 1, w: 8, hot: true },
    { t: "A-048", n: "Karim Mansouri", p: 2, w: 20, hot: false },
    { t: "A-049", n: "Sara Benhaddou", p: 3, w: 32, hot: false },
    { t: "A-050", n: "Hassan El Fassi", p: 4, w: 44, hot: false },
  ];
  return (
    <div
      style={{
        background: "var(--paper)",
        borderRadius: "var(--radius-card)",
        border: "1px solid var(--line)",
        boxShadow: "0 24px 60px rgba(11,50,19,.10)",
        padding: "32px",
        display: "flex",
        flexDirection: "column",
        gap: "24px",
        // Wide enough to fully bleed off-screen after rotation/scale with no edge
        width: "900px",
        userSelect: "none",
      }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <span
            style={{
              fontFamily: F.tajawal,
              fontSize: "18px",
              fontWeight: 700,
              color: "var(--forest)",
              flex: 1,
            }}
          >
            General practice — Dr. Amina Benali
          </span>
          <span
            style={{
              width: "8px",
              height: "8px",
              borderRadius: "50%",
              background: "var(--spring)",
              flexShrink: 0,
              boxShadow:
                "0 0 0 4px color-mix(in srgb, var(--spring) 20%, transparent)",
            }}
          />
          <span
            style={{
              fontFamily: F.mono,
              fontSize: "15px",
              color: "var(--slate)",
            }}
          >
            Thu 16 Jan
          </span>
        </div>
        <div
          style={{
            height: "1px",
            background: "var(--line)",
            marginTop: "24px",
          }}
        />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr 1fr",
          gap: "16px",
        }}
      >
        {[
          { n: "7", u: "", l: "Waiting" },
          { n: "12", u: " min", l: "Avg wait" },
          { n: "23", u: "", l: "Seen today" },
        ].map(({ n, u, l }) => (
          <div
            key={l}
            style={{
              background: "var(--fog)",
              borderRadius: "12px",
              padding: "20px",
            }}
          >
            <div
              style={{
                fontFamily: F.mono,
                fontSize: "32px",
                fontWeight: 600,
                color: "var(--forest)",
                lineHeight: 1,
              }}
            >
              {n}
              <span
                style={{
                  fontSize: "15px",
                  fontWeight: 400,
                  color: "var(--slate)",
                }}
              >
                {u}
              </span>
            </div>
            <div style={{ ...lbl, marginTop: "4px" }}>{l}</div>
          </div>
        ))}
      </div>

      <div
        style={{
          background: "var(--mint-pale)",
          borderRadius: "12px",
          padding: "20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <div style={{ ...lbl, marginBottom: "6px" }}>In consultation</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: "12px" }}>
            <span
              style={{
                fontFamily: F.mono,
                fontSize: "15px",
                fontWeight: 600,
                color: "var(--forest)",
              }}
            >
              A-046
            </span>
            <span
              style={{
                fontFamily: F.plex,
                fontSize: "15px",
                fontWeight: 600,
                color: "var(--forest)",
              }}
            >
              Youssef El Amrani
            </span>
          </div>
        </div>
        <span
          style={{
            fontFamily: F.mono,
            fontSize: "15px",
            fontWeight: 600,
            color: "var(--slate)",
          }}
        >
          08:14
        </span>
      </div>

      <div>
        {rows.map(({ t, n, p, w, hot }) => (
          <div
            key={t}
            style={{
              height: "64px",
              display: "grid",
              gridTemplateColumns: "72px 1fr 36px 72px 16px",
              alignItems: "center",
              gap: "0 12px",
              borderTop: "1px solid var(--line)",
            }}
          >
            <span
              style={{
                fontFamily: F.mono,
                fontSize: "15px",
                fontWeight: 600,
                color: "var(--forest)",
              }}
            >
              {t}
            </span>
            <span
              style={{
                fontFamily: F.plex,
                fontSize: "15px",
                color: "var(--forest)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {n}
            </span>
            <span
              style={{
                fontFamily: F.mono,
                fontSize: "15px",
                color: "var(--slate)",
                textAlign: "end",
              }}
            >
              #{p}
            </span>
            <span
              style={{
                fontFamily: F.mono,
                fontSize: "15px",
                color: "var(--slate)",
                textAlign: "end",
              }}
            >
              ~{w} min
            </span>
            <span
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: hot ? "var(--spring)" : "var(--line-strong)",
                justifySelf: "center",
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Credentials form ──────────────────────────────────────────────────────────

interface CredFormProps {
  s: (typeof STRINGS)["en"];
  onTwoFactorRequired: (challenge: TwoFactorRequiredResponse) => void;
}

function CredentialsForm({ s, onTwoFactorRequired }: CredFormProps) {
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

    if (!oauthError) {
      return;
    }
    setOAuthErrorMessage(
      oauthError === "access_denied"
        ? s.errors.oauthDenied
        : s.errors.oauthFailed,
    );
    parameters.delete("oauth_error");

    const remainingSearch = parameters.toString();
    navigate(
      {
        pathname: location.pathname,
        search: remainingSearch ? `?${remainingSearch}` : "",
        hash: location.hash,
      },
      {
        replace: true,
        state: location.state,
      },
    );
  }, [
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
    s.errors.oauthDenied,
    s.errors.oauthFailed,
  ]);

  function clearError() {
    if (errorMessage) {
      setErrorMessage(null);
    }
  }

  function beginOAuth(provider: OAuthProvider): void {
    if (isLoading || oauthProvider) {
      return;
    }
    setOAuthProvider(provider);
    setErrorMessage(null);
    startOAuthLogin(provider);
    setOAuthErrorMessage(null);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();

    if (isLoading) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const result = await login({
        email,
        password,
      });

      if ("twofa_required" in result) {
        onTwoFactorRequired(result);
        return;
      }

      const user = result;

      const routeState = location.state as LoginRouteState | null;

      const requestedLocation = routeState?.from;

      const requestedPath = requestedLocation?.pathname
        ? `${requestedLocation.pathname}${requestedLocation.search ?? ""}${
            requestedLocation.hash ?? ""
          }`
        : null;

      const defaultPath = user.roles.includes("admin")
        ? "/admin"
        : user.roles.includes("receptionist")
          ? "/reception"
          : user.roles.includes("doctor")
            ? "/doctor"
            : "/dashboard";

      navigate(requestedPath ?? defaultPath, { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setErrorMessage(s.errors.credentials);
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Unable to sign in. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "24px",
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "24px",
        }}
      >
        <AuthField
          label={s.login.email}
          type="email"
          autoComplete="email"
          placeholder={s.login.emailPlaceholder}
          value={email}
          onChange={(value) => {
            setEmail(value);
            clearError();
          }}
          disabled={isLoading}
          error={errorMessage ?? undefined}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          <PasswordField
            label={s.login.password}
            value={password}
            onChange={(value) => {
              setPassword(value);
              clearError();
            }}
            disabled={isLoading}
            showLabel={s.login.show}
            hideLabel={s.login.hide}
          />

          <div style={{ textAlign: "end" }}>
            <a
              href="/forgot-password"
              style={{
                fontFamily: F.plex,
                fontSize: "15px",
                color: "var(--forest)",
                textDecoration: "underline",
                textUnderlineOffset: "3px",
              }}
            >
              {s.login.forgotPassword}
            </a>
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isLoading}
          disabled={isLoading || !email || !password}
          className="w-full"
        >
          {s.login.signIn}
        </Button>

        <OrDivider label={s.login.or} />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "10px",
          }}
        >
          {oauthErrorMessage && (
            <p
              role="alert"
              style={{
                fontFamily: F.plex,
                fontSize: "15px",
                lineHeight: "22px",
                color: "var(--coral-ink)",
                textAlign: "center",
                margin: 0,
              }}
            >
              {oauthErrorMessage}
            </p>
          )}

          <ProviderButton
            label={s.login.google}
            mark={<GoogleMark />}
            disabled={isLoading || oauthProvider !== null}
            onClick={() => beginOAuth("google")}
          />
          <ProviderButton
            label={s.login.fortytwo}
            mark={<FortytwoMark />}
            disabled={isLoading || oauthProvider !== null}
            onClick={() => beginOAuth("42")}
          />
        </div>
      </div>
    </form>
  );
}

// ── Two-factor form ───────────────────────────────────────────────────────────

interface TwoFAFormProps {
  s: (typeof STRINGS)["en"];
  challengeId: string;
  onBack: () => void;
}

function TwoFAForm({ s, challengeId, onBack }: TwoFAFormProps) {
  const [otp, setOtp] = useState<string[]>(Array(6).fill(""));

  const [isLoading, setIsLoading] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { verifyTwoFactorLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function verify(code: string) {
    if (isLoading || code.length !== 6) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const user = await verifyTwoFactorLogin({
        challenge_id: challengeId,
        code,
      });

      const routeState = location.state as LoginRouteState | null;

      const requestedLocation = routeState?.from;

      const requestedPath = requestedLocation?.pathname
        ? `${requestedLocation.pathname}${requestedLocation.search ?? ""}${
            requestedLocation.hash ?? ""
          }`
        : null;

      const defaultPath = user.roles.includes("admin")
        ? "/admin"
        : user.roles.includes("receptionist")
          ? "/reception"
          : user.roles.includes("doctor")
            ? "/doctor"
            : "/dashboard";

      navigate(requestedPath ?? defaultPath, { replace: true });
    } catch (error) {
      setOtp(Array(6).fill(""));

      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(s.errors.twoFactor);
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (otp.every((v) => v !== "")) verify(otp.join(""));
      }}
      style={{ display: "flex", flexDirection: "column", gap: "24px" }}
    >
      <p
        style={{
          fontFamily: F.plex,
          fontSize: "13px",
          fontWeight: 600,
          textTransform: "uppercase",
          letterSpacing: "0.08em",
          color: "var(--slate)",
          margin: 0,
        }}
      >
        {s.twoFactor.prompt}
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <OtpInput
          values={otp}
          onChange={setOtp}
          onComplete={verify}
          error={errorMessage !== null}
          disabled={isLoading}
        />
        {errorMessage && (
          <p
            style={{
              fontFamily: F.plex,
              fontSize: "15px",
              color: "var(--coral-ink)",
              textAlign: "center",
              margin: 0,
            }}
          >
            {errorMessage}{" "}
          </p>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isLoading}
          disabled={isLoading || !otp.every((v) => v !== "")}
          className="w-full"
        >
          {s.twoFactor.verify}
        </Button>
        <div style={{ textAlign: "center" }}>
          <button
            type="button"
            onClick={onBack}
            style={{
              fontFamily: F.plex,
              fontSize: "15px",
              color: "var(--forest)",
              background: "none",
              border: "none",
              cursor: "pointer",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            }}
          >
            {s.twoFactor.differentAccount}
          </button>
        </div>
      </div>
    </form>
  );
}

// ── Register form ─────────────────────────────────────────────────────────────

interface RegisterFormProps {
  s: (typeof STRINGS)["en"];
  lang: Lang;
  setLang: (l: Lang) => void;
}

function RegisterForm({ s, lang, setLang }: RegisterFormProps) {
  const [fullName, setFullName] = useState("");

  const [email, setEmail] = useState("");

  const [password, setPassword] = useState("");

  const [agreed, setAgreed] = useState(false);

  const [isLoading, setIsLoading] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const selId = useId();

  const strength = password.length > 0 ? passwordStrength(password) : null;

  const { register } = useAuth();
  const navigate = useNavigate();

  function clearRegistrationError() {
    if (errorMessage) {
      setErrorMessage(null);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();

    if (isLoading || !agreed || !fullName || !email || !password) {
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      await register({
        email,
        password,
        full_name: fullName,
      });

      navigate("/dashboard", { replace: true });
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Unable to create your account. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      style={{ display: "flex", flexDirection: "column", gap: "24px" }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
        <AuthField
          label={s.register.fullName}
          type="text"
          autoComplete="name"
          placeholder={s.register.namePlaceholder}
          value={fullName}
          onChange={(value) => {
            setFullName(value);
            clearRegistrationError();
          }}
          disabled={isLoading}
        />
        <AuthField
          label={s.register.email}
          type="email"
          autoComplete="email"
          placeholder={s.register.emailPlaceholder}
          value={email}
          onChange={(value) => {
            setEmail(value);
            clearRegistrationError();
          }}
          disabled={isLoading}
        />

        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <PasswordField
            label={s.register.password}
            value={password}
            onChange={(value) => {
              setPassword(value);
              clearRegistrationError();
            }}
            disabled={isLoading}
            autoComplete="new-password"
            showLabel={s.register.show}
            hideLabel={s.register.hide}
          />
          {strength && (
            <p
              style={{
                fontFamily: F.plex,
                fontSize: "15px",
                lineHeight: "24px",
                color: strength === "strong" ? "var(--forest)" : "var(--slate)",
                margin: 0,
              }}
            >
              {s.strength[strength]}
            </p>
          )}
        </div>

        {/* Language select */}
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <label
            htmlFor={selId}
            style={{
              fontFamily: F.plex,
              fontSize: "13px",
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              color: "var(--slate)",
            }}
          >
            {s.register.language}
          </label>
          <select
            id={selId}
            value={lang}
            onChange={(e) => setLang(e.target.value as Lang)}
            disabled={isLoading}
            style={{
              width: "100%",
              height: "56px",
              paddingInlineStart: "20px",
              paddingInlineEnd: "20px",
              borderRadius: "var(--radius-pill)",
              border: "1.5px solid var(--line-strong)",
              background: "var(--surface)",
              color: "var(--forest)",
              fontFamily: F.plex,
              fontSize: "17px",
              outline: "none",
              cursor: isLoading ? "not-allowed" : "pointer",
              opacity: isLoading ? 0.5 : 1,
            }}
          >
            <option value="en">English</option>
            <option value="fr">Français</option>
            <option value="ar">العربية</option>
          </select>
        </div>
      </div>

      {/* Design-system checkbox */}
      <AuthCheckbox checked={agreed} onChange={setAgreed} disabled={isLoading}>
        <span
          style={{
            fontFamily: F.plex,
            fontSize: "15px",
            lineHeight: "24px",
            color: "var(--forest)",
          }}
        >
          {s.register.agreePrefix}
          <a
            href="/privacy"
            style={{
              color: "inherit",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            }}
          >
            {s.register.privacy}
          </a>
          {s.register.and}
          <a
            href="/terms"
            style={{
              color: "inherit",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            }}
          >
            {s.register.terms}
          </a>
        </span>
      </AuthCheckbox>

      {errorMessage && (
        <p
          role="alert"
          style={{
            fontFamily: F.plex,
            fontSize: "15px",
            lineHeight: "22px",
            color: "var(--coral-ink)",
            margin: 0,
            textAlign: "center",
          }}
        >
          {errorMessage}
        </p>
      )}

      {/* Button in flex column so w-full resolves correctly; hint when disabled */}
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={isLoading}
            disabled={isLoading || !agreed || !fullName || !email || !password}
            className="w-full"
          >
            {s.register.createAccount}
          </Button>
        </div>
        {/* Show why the button is disabled when the only missing thing is the checkbox */}
        {!agreed && fullName && email && password && (
          <p
            style={{
              fontFamily: F.plex,
              fontSize: "13px",
              color: "var(--slate)",
              margin: 0,
              textAlign: "center",
            }}
          >
            {s.register.acceptHint}
          </p>
        )}
      </div>
    </form>
  );
}

// ── Login card ─────────────────────────────────────────────────────────────────

function LoginCard({ s }: { s: (typeof STRINGS)["en"] }) {
  const [twoFactorChallenge, setTwoFactorChallenge] =
    useState<TwoFactorRequiredResponse | null>(null);

  if (twoFactorChallenge) {
    return (
      <TwoFAForm
        key={twoFactorChallenge.challenge_id}
        s={s}
        challengeId={twoFactorChallenge.challenge_id}
        onBack={() => setTwoFactorChallenge(null)}
      />
    );
  }

  return <CredentialsForm s={s} onTwoFactorRequired={setTwoFactorChallenge} />;
}

// ── Auth Page ─────────────────────────────────────────────────────────────────

function AuthPage({ mode }: { mode: "login" | "register" }) {
  const [lang, setLang] = useState<Lang>(() => {
    if (typeof navigator === "undefined") return "en";
    const c = navigator.language.slice(0, 2).toLowerCase();
    if (c === "fr") return "fr";
    if (c === "ar") return "ar";
    return "en";
  });
  const { theme, toggle } = useTheme();
  const s = STRINGS[lang];
  const dir = lang === "ar" ? "rtl" : "ltr";

  return (
    <>
      <AuthStyles />
      <div
        dir={dir}
        style={{
          minHeight: "100vh",
          background: "var(--bg)",
          position: "relative",
          fontFamily: F.plex,
        }}
      >
        {/* ── Fixed background layers ── */}
        <div
          style={{
            position: "fixed",
            inset: 0,
            overflow: "hidden",
            pointerEvents: "none",
            zIndex: 0,
          }}
        >
          {/* Layer 2: queue panel — blur 32px at opacity 0.35 so rows are faintly readable */}
          <div
            className="auth-panel-bg"
            style={{
              position: "absolute",
              insetInlineEnd: 0,
              bottom: 0,
              transform: "rotate(-6deg) scale(1.3)",
              transformOrigin: "bottom right",
              filter: "blur(32px)",
              opacity: theme === "dark" ? 0.22 : 0.35,
            }}
          >
            <QueuePanelBg />
          </div>

          {/* Layer 3a: mint blob */}
          <div
            className="auth-blob-a"
            style={{
              position: "absolute",
              width: "55vw",
              height: "55vw",
              borderRadius: "50%",
              background: "var(--mint)",
              opacity: 0.32,
              filter: "blur(80px)",
              top: "-15vh",
              insetInlineStart: "-15vw",
            }}
          />

          {/* Layer 3b: spring blob */}
          <div
            className="auth-blob-b"
            style={{
              position: "absolute",
              width: "45vw",
              height: "45vw",
              borderRadius: "50%",
              background: "var(--spring)",
              opacity: 0.18,
              filter: "blur(80px)",
              bottom: "-15vh",
              insetInlineEnd: "-10vw",
            }}
          />
        </div>

        {/* ── Scrollable foreground ── */}
        <div
          style={{
            position: "relative",
            zIndex: 1,
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* Controls row — fix #1: justify-content respects dir so items always sit at physical end */}
          <div
            style={{
              display: "flex",
              // In RTL flex, flex-start = physical right; in LTR flex, flex-end = physical right
              justifyContent: dir === "rtl" ? "flex-start" : "flex-end",
              alignItems: "center",
              gap: "8px",
              padding: "16px 24px",
            }}
          >
            {/* fix #2: same pill-with-dropdown design as landing page nav */}
            <AuthLangDropdown lang={lang} setLang={setLang} />

            <button
              type="button"
              onClick={toggle}
              aria-label={
                theme === "light"
                  ? "Switch to dark mode"
                  : "Switch to light mode"
              }
              style={{
                width: "32px",
                height: "32px",
                minHeight: "44px",
                borderRadius: "var(--radius-pill)",
                border: "1px solid var(--line)",
                background: "transparent",
                color: "var(--slate)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                transition: "all 150ms ease",
              }}
              onMouseEnter={(e) => {
                (e.currentTarget as HTMLButtonElement).style.color =
                  "var(--forest)";
                (e.currentTarget as HTMLButtonElement).style.borderColor =
                  "var(--line-strong)";
              }}
              onMouseLeave={(e) => {
                (e.currentTarget as HTMLButtonElement).style.color =
                  "var(--slate)";
                (e.currentTarget as HTMLButtonElement).style.borderColor =
                  "var(--line)";
              }}
            >
              {theme === "light" ? <Moon size={15} /> : <Sun size={15} />}
            </button>
          </div>

          {/* Card area */}
          <div
            className="auth-scroll"
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              paddingTop: "8vh",
              paddingBottom: "40px",
              paddingInline: "16px",
            }}
          >
            <div
              className="auth-card"
              style={{
                width: "100%",
                maxWidth: "440px",
                background: "var(--surface)",
                borderRadius: "24px",
                padding: "40px",
                boxShadow: [
                  "0 24px 60px rgba(11,50,19,.14)",
                  "inset 0 0 0 1px var(--line)",
                  "0 0 24px 0 color-mix(in srgb, var(--surface) 40%, transparent)",
                ].join(", "),
              }}
            >
              {/* Sehaty wordmark — centred, 32px */}
              <div style={{ textAlign: "center", marginBottom: "24px" }}>
                <a
                  href="/"
                  style={{
                    fontFamily: F.tajawal,
                    fontSize: "32px",
                    fontWeight: 900,
                    color: "var(--forest)",
                    letterSpacing: "-0.02em",
                    lineHeight: 1,
                    textDecoration: "none",
                    display: "inline-block",
                  }}
                >
                  Sehaty
                </a>
              </div>

              {/* Heading + context */}
              <div style={{ marginBottom: "28px" }}>
                <h1
                  style={{
                    fontFamily: F.readex,
                    fontSize: "26px",
                    lineHeight: "32px",
                    fontWeight: 700,
                    color: "var(--forest)",
                    margin: "0 0 8px",
                    textAlign: "center",
                  }}
                >
                  {mode === "login" ? s.login.heading : s.register.heading}
                </h1>
                <p
                  style={{
                    fontFamily: F.plex,
                    fontSize: "16px",
                    lineHeight: "24px",
                    color: "var(--slate)",
                    margin: 0,
                    textAlign: "center",
                  }}
                >
                  {mode === "login" ? s.login.context : s.register.context}
                </p>
              </div>

              {/* Form */}
              {mode === "login" ? (
                <LoginCard s={s} key={lang} />
              ) : (
                <RegisterForm s={s} lang={lang} setLang={setLang} key={lang} />
              )}

              {/* Switch-mode link */}
              <p
                style={{
                  fontFamily: F.plex,
                  fontSize: "15px",
                  color: "var(--forest)",
                  textAlign: "center",
                  margin: "24px 0 0",
                }}
              >
                {mode === "login" ? (
                  <>
                    {s.login.noAccount}{" "}
                    <a
                      href="/register"
                      style={{
                        color: "inherit",
                        textDecoration: "underline",
                        textUnderlineOffset: "3px",
                      }}
                    >
                      {s.login.createAccount}
                    </a>
                  </>
                ) : (
                  <>
                    {s.register.haveAccount}{" "}
                    <a
                      href="/login"
                      style={{
                        color: "inherit",
                        textDecoration: "underline",
                        textUnderlineOffset: "3px",
                      }}
                    >
                      {s.register.signIn}
                    </a>
                  </>
                )}
              </p>
            </div>

            {/* fix #9: "23 patients seen today" note below the card */}
            <p
              style={{
                fontFamily: F.plex,
                fontSize: "13px",
                lineHeight: "20px",
                color: "var(--slate)",
                textAlign: "center",
                margin: "16px 0 0",
                maxWidth: "360px",
              }}
            >
              {s.sideNote}
            </p>
          </div>

          {/* Footer */}
          <footer style={{ padding: "16px", textAlign: "center" }}>
            <p
              style={{
                fontFamily: F.plex,
                fontSize: "13px",
                color: "var(--slate)",
                margin: 0,
              }}
            >
              <a
                href="/privacy"
                style={{ color: "inherit" }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.color = "var(--forest)")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.color = "var(--slate)")
                }
              >
                {s.footer.privacy}
              </a>
              <span style={{ margin: "0 8px" }} aria-hidden="true">
                {s.footer.sep}
              </span>
              <a
                href="/terms"
                style={{ color: "inherit" }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.color = "var(--forest)")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.color = "var(--slate)")
                }
              >
                {s.footer.terms}
              </a>
            </p>
          </footer>
        </div>
      </div>
    </>
  );
}

// ── Exports ───────────────────────────────────────────────────────────────────

export function LoginPage() {
  return <AuthPage mode="login" />;
}
export function RegisterPage() {
  return <AuthPage mode="register" />;
}
export default AuthPage;
