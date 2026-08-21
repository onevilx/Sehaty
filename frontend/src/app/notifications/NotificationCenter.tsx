import React, { useState } from "react";
import { SButton } from "../../components/ui/SButton";
import { SAvatar } from "../../components/ui/SAvatar";
import { InlineState } from "../../components/ui/InlineState";

const DEMO_NOTIFICATIONS = [
  { id: "1", type: "booking.approved", title: "Booking approved", body: "Your appointment with Dr Benomar on Tuesday 09:20 is confirmed.", time: "2 min ago", read: false },
  { id: "2", type: "document.validated", title: "Documents valid", body: "All 3 documents for your appointment have been approved.", time: "15 min ago", read: false },
  { id: "3", type: "queue.moved", title: "Queue updated", body: "You moved to position 5. Estimated wait: 18 min.", time: "1 hr ago", read: true },
  { id: "4", type: "booking.reminder", title: "Appointment tomorrow", body: "Don't forget your appointment with Dr Naciri tomorrow at 10:00.", time: "3 hrs ago", read: true },
];

export default function NotificationCenter() {
  const [notifications, setNotifications] = useState(DEMO_NOTIFICATIONS);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const markRead = (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "16px" }}>
        <div>
          <div className="k">Notifications</div>
          <h1 style={{ fontSize: "22px", margin: 0, letterSpacing: "-0.02em" }}>
            Notification centre
          </h1>
        </div>
        <div style={{ marginInlineStart: "auto", display: "flex", gap: "8px" }}>
          {unreadCount > 0 && (
            <SButton variant="secondary" onClick={markAllRead} style={{ fontSize: "12.5px", padding: "6px 10px" }}>
              Mark all as read
            </SButton>
          )}
        </div>
      </div>

      {notifications.length === 0 ? (
        <InlineState type="empty" title="No notifications" message="You're all caught up." />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => markRead(n.id)}
              style={{
                display: "flex",
                gap: "12px",
                padding: "12px 14px",
                background: n.read ? "transparent" : "var(--color-accent-100)",
                cursor: "pointer",
                borderBottom: "1px solid var(--color-divider)",
              }}
            >
              <div
                style={{
                  width: "8px",
                  height: "8px",
                  borderRadius: "50%",
                  background: n.read ? "transparent" : "var(--color-accent)",
                  marginTop: "6px",
                  flexShrink: 0,
                }}
              />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "13px", fontWeight: 600 }}>{n.title}</div>
                <div className="mut" style={{ fontSize: "12.5px", marginTop: "2px" }}>{n.body}</div>
                <div className="mut" style={{ fontSize: "11px", marginTop: "4px" }}>{n.time}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
