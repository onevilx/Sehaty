import React from "react";
import { InlineState } from "../../components/ui/InlineState";

export default function AuditLogPage() {
  return (
    <div>
      <div className="k">Admin · Security</div>
      <h1 style={{ fontSize: "22px", margin: "0 0 16px" }}>Audit log</h1>
      <InlineState
        type="empty"
        title="No audit entries yet"
        message="Audit events will appear here once user actions are logged by the backend."
      />
    </div>
  );
}
