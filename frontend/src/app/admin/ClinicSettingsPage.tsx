import React from "react";
import { FormField, SInput } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";

export default function ClinicSettingsPage() {
  return (
    <div>
      <div className="k">Admin</div>
      <h1 style={{ fontSize: "22px", margin: "0 0 16px" }}>Clinic settings</h1>
      <div style={{ maxWidth: "600px", display: "grid", gap: "14px" }}>
        <FormField label="Clinic name" htmlFor="cs-name">
          <SInput id="cs-name" defaultValue="Sehaty — Maârif" />
        </FormField>
        <FormField label="Address" htmlFor="cs-addr">
          <SInput id="cs-addr" defaultValue="14 rue Ibn Batouta, Maârif, Casablanca" />
        </FormField>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
          <FormField label="Opening time" htmlFor="cs-open">
            <SInput id="cs-open" type="time" defaultValue="08:30" />
          </FormField>
          <FormField label="Closing time" htmlFor="cs-close">
            <SInput id="cs-close" type="time" defaultValue="18:00" />
          </FormField>
        </div>
        <FormField label="Phone" htmlFor="cs-phone">
          <SInput id="cs-phone" type="tel" defaultValue="+212 5 22 00 00 00" />
        </FormField>
        <FormField label="Email" htmlFor="cs-email">
          <SInput id="cs-email" type="email" defaultValue="hello@sehaty.care" />
        </FormField>
        <SButton variant="primary" style={{ justifySelf: "start" }}>Save changes</SButton>
      </div>
    </div>
  );
}
