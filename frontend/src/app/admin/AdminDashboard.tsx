import React from "react";
import { KpiCard } from "../../components/ui/AppCard";
import { StatusBadge } from "../../components/ui/StatusBadge";

export default function AdminDashboard() {
  return (
    <div>
      <div className="k">Admin</div>
      <h1 style={{ fontSize: "22px", margin: "0 0 16px", letterSpacing: "-0.02em" }}>
        Operations dashboard
      </h1>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "12px", marginBottom: "20px" }}>
        <KpiCard label="Waiting now" value={14} trend={{ direction: "up", text: "+3 vs. this hour yesterday" }} />
        <KpiCard label="Average wait" value={21} unit="min" />
        <KpiCard label="Seen today" value={47} />
        <KpiCard label="Bookings today" value={62} />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "16px" }}>
        <div style={{ background: "var(--color-surface)", padding: "16px" }}>
          <div className="k" style={{ marginBottom: "12px" }}>Doctor load (live)</div>
          {[
            { name: "Dr Leila Benomar", seen: 16, waiting: 4 },
            { name: "Dr Youssef Naciri", seen: 14, waiting: 3 },
            { name: "Dr Amina Fassi", seen: 17, waiting: 7 },
          ].map((d) => (
            <div
              key={d.name}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 0",
                borderBottom: "1px solid var(--color-divider)",
                fontSize: "13px",
              }}
            >
              <b style={{ flex: 1 }}>{d.name}</b>
              <span className="num">{d.seen} seen</span>
              <StatusBadge status="QUEUED" label={`${d.waiting} waiting`} />
            </div>
          ))}
        </div>
        <div style={{ background: "var(--color-surface)", padding: "16px" }}>
          <div className="k" style={{ marginBottom: "12px" }}>Machine utilisation</div>
          {[
            { name: "X-Ray", used: 8, capacity: 12 },
            { name: "ECG", used: 11, capacity: 15 },
            { name: "Ultrasound", used: 3, capacity: 8 },
          ].map((m) => (
            <div key={m.name} style={{ marginBottom: "10px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12.5px", marginBottom: "4px" }}>
                <span>{m.name}</span>
                <span className="num mut">{m.used}/{m.capacity}</span>
              </div>
              <div style={{ height: "4px", background: "color-mix(in srgb, var(--color-text) 12%, transparent)", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(m.used / m.capacity) * 100}%`, background: "var(--color-accent)" }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
