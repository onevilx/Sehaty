import React from "react";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";

export default function AnalyticsPage() {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
        <div>
          <div className="k">Admin · Analytics</div>
          <h1 style={{ fontSize: "22px", margin: 0 }}>Analytics</h1>
        </div>
        <div style={{ marginInlineStart: "auto" }}>
          <SButton variant="secondary" style={{ fontSize: "12.5px", padding: "6px 10px" }}>
            <i className="ph-duotone ph-download-simple" /> Export CSV
          </SButton>
        </div>
      </div>
      <div style={{ background: "var(--color-surface)", padding: "30px", textAlign: "center" }}>
        <p className="mut" style={{ fontSize: "14px" }}>
          Charts will render here once <code>recharts</code> is wired to real analytics data from
          <code> GET /analytics/summary</code>.
        </p>
        <p className="mut" style={{ fontSize: "12.5px" }}>
          Bookings/day · Average wait trend · Doctor load · Machine utilisation
        </p>
      </div>
    </div>
  );
}
