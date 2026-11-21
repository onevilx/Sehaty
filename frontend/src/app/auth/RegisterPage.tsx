import { localizeError } from "../../i18n/errors";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";

import backArrowAr from "../../assets/auth/back-ar.svg";
import backArrowEn from "../../assets/auth/back-en.svg";
import mobileAccent from "../../assets/auth/mobile-accent.svg";
import foregroundPlants from "../../assets/landing/plants.svg";
import patientRoom from "../../assets/landing/room-patient.svg";
import { ApiError } from "../../auth/auth-api";
import { useAuth } from "../../auth/AuthContext";
import { getLanguageCode } from "../../i18n/languages";
import {
  initialLanguage,
  LanguageMenu,
  LoginInput,
  SehatyLoginLogo,
  type LoginLanguage,
} from "./LoginPage";
import "./auth-login.css";
import "./auth-register.css";

type PasswordStrength = "weak" | "fair" | "strong";

interface RegisterCopy {
  back: string;
  heading: string;
  context: string;
  fullName: string;
  fullNamePlaceholder: string;
  email: string;
  emailPlaceholder: string;
  password: string;
  showPassword: string;
  hidePassword: string;
  weakPassword: string;
  strongPassword: string;
  createAccount: string;
  haveAccount: string;
  signIn: string;
  tagline: string;
  contact: string;
  privacy: string;
  terms: string;
  selectLanguage: string;
  unknownError: string;
}

const REGISTER_COPY: Record<LoginLanguage, RegisterCopy> = {
  en: {
    back: "Back to Sehaty",
    heading: "Your care starts here.",
    context: "Create a patient account for your visits.",
    fullName: "Full name",
    fullNamePlaceholder: "Your full name",
    email: "Email",
    emailPlaceholder: "you@example.com",
    password: "Password",
    showPassword: "Show password",
    hidePassword: "Hide password",
    weakPassword:
      "Weak password. Use uppercase letters, numbers, and symbols to make it stronger.",
    strongPassword: "Strong password.",
    createAccount: "Create account",
    haveAccount: "Already have an account?",
    signIn: "Sign in",
    tagline: "Care has a human side.",
    contact: "Contact",
    privacy: "Privacy Policy",
    terms: "Terms",
    selectLanguage: "Select language",
    unknownError: "Unable to create your account. Please try again.",
  },
  fr: {
    back: "Retour à Sehaty",
    heading: "Votre parcours de soins commence ici.",
    context: "Créez un compte patient pour vos visites.",
    fullName: "Nom complet",
    fullNamePlaceholder: "Votre nom complet",
    email: "E-mail",
    emailPlaceholder: "vous@exemple.com",
    password: "Mot de passe",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
    passwordHint: "Utilisez un mot de passe fort et unique.",
    weakPassword: "Ajoutez un chiffre ou un symbole.",
    fairPassword: "Ajoutez encore un mot pour le renforcer.",
    strongPassword: "Mot de passe solide.",
    createAccount: "Créer un compte",
    haveAccount: "Vous avez déjà un compte ?",
    signIn: "Se connecter",
    tagline: "Le soin a un côté humain.",
    contact: "Contact",
    privacy: "Confidentialité",
    terms: "Conditions",
    selectLanguage: "Choisir la langue",
    unknownError: "Création du compte impossible. Veuillez réessayer.",
  },
  ar: {
    back: "العودة إلى الرئيسية",
    heading: "تبدأ رعايتك من هنا.",
    context: "أنشئ حساباً للمرضى لمتابعة زياراتك.",
    fullName: "الاسم الكامل",
    fullNamePlaceholder: "اسمك الكامل",
    email: "البريد الإلكتروني",
    emailPlaceholder: "you@example.com",
    password: "كلمة المرور",
    showPassword: "إظهار كلمة المرور",
    hidePassword: "إخفاء كلمة المرور",
    weakPassword:
      "كلمة المرور ضعيفة. استخدم أحرفًا كبيرة وأرقامًا ورموزًا لجعلها أقوى.",
    strongPassword: "كلمة مرور قوية.",
    createAccount: "إنشاء حساب",
    haveAccount: "لديك حساب؟",
    signIn: "سجّل الدخول",
    tagline: "للرعاية جانب إنساني.",
    contact: "التواصل",
    privacy: "سياسة الخصوصية",
    terms: "شروط الخدمة",
    selectLanguage: "اختر اللغة",
    unknownError: "تعذر إنشاء الحساب. يرجى المحاولة مرة أخرى.",
  },
};

function passwordStrength(password: string): PasswordStrength | null {
  if (!password) return null;

  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;

  if (score >= 4) return "strong";
  if (score >= 2) return "fair";
  return "weak";
}

function RegisterForm({
  copy,
  arabic,
}: {
  copy: RegisterCopy;
  arabic: boolean;
}) {
  const { t } = useTranslation();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { register } = useAuth();
  const navigate = useNavigate();
  const strength = passwordStrength(password);
  const passwordMessage = strength
    ? strength === "strong"
      ? copy.strongPassword
      : copy.weakPassword
    : "";

  function clearError() {
    if (errorMessage) setErrorMessage(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isLoading || !fullName.trim() || !email.trim() || !password) return;
    if (fullName.trim().length < 2 || fullName.trim().length > 100) {
      setErrorMessage(t("interface.fullNameLength"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage(t("interface.emailInvalid"));
      return;
    }
    if (password.length < 8 || password.length > 128) {
      setErrorMessage(t("interface.passwordLength"));
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      await register({ full_name: fullName, email, password });
      navigate("/dashboard", { replace: true });
    } catch (error) {
      if (error instanceof ApiError || error instanceof Error) {
        setErrorMessage(localizeError(error));
      } else {
        setErrorMessage(copy.unknownError);
      }
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <form className="auth-register-form" onSubmit={submit} noValidate>
      <div className="auth-register-fields">
        <LoginInput
          label={copy.fullName}
          type="text"
          value={fullName}
          placeholder={copy.fullNamePlaceholder}
          autoComplete="name"
          disabled={isLoading}
          direction={arabic ? "rtl" : "auto"}
          onChange={(value) => {
            setFullName(value);
            clearError();
          }}
        />
        <LoginInput
          label={copy.email}
          type="email"
          value={email}
          placeholder={copy.emailPlaceholder}
          autoComplete="email"
          disabled={isLoading}
          onChange={(value) => {
            setEmail(value);
            clearError();
          }}
        />
        <LoginInput
          label={copy.password}
          type="password"
          value={password}
          autoComplete="new-password"
          disabled={isLoading}
          showPasswordLabel={copy.showPassword}
          hidePasswordLabel={copy.hidePassword}
          onChange={(value) => {
            setPassword(value);
            clearError();
          }}
        />
      </div>

      <p
        className="auth-register-strength"
        data-strength={strength ?? "empty"}
        aria-live="polite"
      >
        {passwordMessage}
      </p>

      {errorMessage && (
        <p className="auth-login-alert" role="alert">
          {errorMessage}
        </p>
      )}

      <button
        className="auth-login-submit"
        type="submit"
        disabled={isLoading || !fullName.trim() || !email.trim() || !password}
      >
        {isLoading && (
          <span className="auth-login-spinner" aria-hidden="true" />
        )}
        <span>{copy.createAccount}</span>
      </button>
    </form>
  );
}

export default function RegisterPage() {
  const { i18n } = useTranslation();
  const language = getLanguageCode(
    i18n.resolvedLanguage || i18n.language || initialLanguage(),
  );
  const arabic = language === "ar";
  const copy = REGISTER_COPY[language];

  return (
    <div
      className="auth-login-page auth-register-page"
      dir={arabic ? "rtl" : "ltr"}
      lang={language}
    >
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

      <header className="auth-login-header">
        <SehatyLoginLogo arabic={arabic} />
        <LanguageMenu
          language={language}
          onChange={(nextLanguage) => void i18n.changeLanguage(nextLanguage)}
          label={copy.selectLanguage}
        />
      </header>

      <main className="auth-login-card auth-register-card">
        <div className="auth-login-intro">
          <Link className="auth-login-back" to="/">
            {!arabic && <img src={backArrowEn} width="14" height="11" alt="" />}
            <span>{copy.back}</span>
            {arabic && <img src={backArrowAr} width="14" height="11" alt="" />}
          </Link>
          <h1>{copy.heading}</h1>
          <p>{copy.context}</p>
        </div>

        <RegisterForm key={language} copy={copy} arabic={arabic} />

        <p className="auth-register-signin">
          <span>{copy.haveAccount}</span> <Link to="/login">{copy.signIn}</Link>
        </p>
      </main>

      <p className="auth-login-tagline">{copy.tagline}</p>

      <footer className="auth-login-footer">
        <Link to="/#contact">{copy.contact}</Link>
        <Link to="/privacy">{copy.privacy}</Link>
        <Link to="/terms">{copy.terms}</Link>
      </footer>
    </div>
  );
}
