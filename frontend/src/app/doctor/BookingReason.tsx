import { useTranslation } from "react-i18next";

export function BookingReason({ reason }: { reason: string | null }) {
  const { t } = useTranslation();
  return (
    <section>
      <h3>{t("doctor.reason")}</h3>
      <p className="workspace-reason">
        {reason || t("doctor.reasonNotProvided")}
      </p>
    </section>
  );
}

