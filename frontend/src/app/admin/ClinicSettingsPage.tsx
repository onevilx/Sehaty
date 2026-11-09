import React from "react";
import { useTranslation } from "react-i18next";
import { FormField, SInput } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";

export default function ClinicSettingsPage() {
  const { t } = useTranslation();
  return (
    <div>
      <div className="k">Admin</div>
      <h1 style={{ fontSize: "22px", margin: "0 0 16px" }}>Clinic settings</h1>
      <div style={{ maxWidth: "600px", display: "grid", gap: "14px" }}>
        <FormField label="Clinic name" htmlFor="cs-name">
          <SInput readOnly id="cs-name" defaultValue="Sehaty — Maârif" />
        </FormField>
        <FormField label="Address" htmlFor="cs-addr">
          <SInput
            readOnly
            id="cs-addr"
            defaultValue="14 rue Ibn Batouta, Maârif, Casablanca"
          />
        </FormField>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "14px",
          }}
        >
          <FormField label="Opening time" htmlFor="cs-open">
            <SInput readOnly id="cs-open" type="time" defaultValue="08:30" />
          </FormField>
          <FormField label="Closing time" htmlFor="cs-close">
            <SInput readOnly id="cs-close" type="time" defaultValue="18:00" />
          </FormField>
        </div>
        <FormField label="Phone" htmlFor="cs-phone">
          <SInput
            readOnly
            id="cs-phone"
            type="tel"
            defaultValue="+212 5 22 00 00 00"
          />
        </FormField>
        <FormField label="Email" htmlFor="cs-email">
          <SInput
            readOnly
            id="cs-email"
            type="email"
            defaultValue="hello@sehaty.care"
          />
        </FormField>
        <p id="clinic-settings-unavailable">{t("common.featureUnavailable")}</p>
        <SButton
          variant="primary"
          disabled
          aria-describedby="clinic-settings-unavailable"
          style={{ justifySelf: "start" }}
        >
          Save changes
        </SButton>
      </div>
    </div>
  );
}
