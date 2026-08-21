import React from "react";
import { Link } from "react-router";

export default function PrivacyPolicy() {
  return (
    <div style={{ maxWidth: "680px", margin: "0 auto", padding: "30px 34px" }}>
      <div className="k">Legal · last updated 31 July 2026</div>
      <h2 style={{ fontSize: "30px", margin: "6px 0 12px" }}>Privacy Policy</h2>
      <p style={{ fontSize: "13.5px", lineHeight: 1.65 }}>
        Sehaty operates this booking and queue service. This policy explains what we collect,
        why, how long we keep it, and how you can get it back or have it erased.
      </p>
      <h4 style={{ margin: "20px 0 6px", fontSize: "16px" }}>1. What we collect</h4>
      <ul style={{ fontSize: "13px", lineHeight: 1.65, paddingInlineStart: "20px", margin: 0 }}>
        <li><b>Account data</b> — name, email, mobile number, hashed password, preferred language, avatar.</li>
        <li><b>Booking data</b> — the resource and time you chose, your stated reason, check-in time, queue position history.</li>
        <li><b>Documents you upload</b> — identity documents, insurance cards and referral letters.</li>
        <li><b>Messages</b> — the validation conversation between you and reception.</li>
        <li><b>Technical data</b> — session tokens, browser and IP address.</li>
      </ul>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>2. Why we use it</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        To create and manage your account; to hold, review and confirm your booking; to check your documents;
        to place you in the queue; to send notifications; and to produce aggregate statistics.
        We do not profile you, advertise to you, or sell your data.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>3. Who can see your data</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        Reception staff see your booking and documents. Your doctor sees your booking and stated reason.
        Administrators can see account records and aggregate statistics. No patient can see another patient's data.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>4. How long we keep it</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        Uploaded documents are deleted 30 days after the visit. Messages are kept for one year.
        Account data is kept until you delete your account. Security events are kept for 90 days.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>5. Where it is stored</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        All data is stored in one PostgreSQL database and one private file store.
        All traffic is encrypted with HTTPS.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>6. Your rights</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        From Settings you can export everything we hold about you, delete individual documents,
        and delete your account. Account deletion removes your profile, documents and messages.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>7. Cookies</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        We set one essential cookie to keep you signed in and one to remember your language.
        There are no analytics or advertising cookies.
      </p>
      <div style={{ height: "1px", background: "var(--color-divider)", margin: "22px 0 10px" }} />
      <div style={{ display: "flex", gap: "16px", fontSize: "12px" }}>
        <Link to="/terms">Terms of Service</Link>
        <Link to="/">Back to the clinic</Link>
      </div>
    </div>
  );
}
