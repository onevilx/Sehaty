import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { useAuth } from "../../auth/AuthContext";
import ProfileAvatarSection from "../profile/ProfileAvatarSection";

type AccountSection = "profile" | "security" | "preferences";

interface AccountSettingsShellProps {
  activeSection: AccountSection;
  children: ReactNode;
}

function getWorkspacePath(roles: string[]): string {
  if (roles.includes("admin")) {
    return "/admin";
  }

  if (roles.includes("doctor")) {
    return "/doctor";
  }

  return "/dashboard";
}

export default function AccountSettingsShell({
  activeSection,
  children,
}: AccountSettingsShellProps) {
  const { user } = useAuth();
  const { t } = useTranslation();

  if (!user) {
    return null;
  }

  const tabs = [
    { key: "profile", label: t("account.tabs.profile"), to: "/profile" },
    { key: "security", label: t("account.tabs.security"), to: "/settings" },
    {
      key: "preferences",
      label: t("account.tabs.preferences"),
      to: "/profile?section=preferences",
    },
  ] as const;

  return (
    <section className="account-page">
      <header className="account-page-heading">
        <Link
          className="account-back-button"
          to={getWorkspacePath(user.roles)}
        >
          {t("account.backToWorkspace")}
        </Link>

        <h1>{t("account.title")}</h1>
        <p>{t("account.subtitle")}</p>
      </header>

      <ProfileAvatarSection />

      <nav className="account-tabs" aria-label={t("account.navigationLabel")}>
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            className={tab.key === activeSection ? "is-active" : undefined}
            to={tab.to}
            aria-current={tab.key === activeSection ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {children}
    </section>
  );
}
