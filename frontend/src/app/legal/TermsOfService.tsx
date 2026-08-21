import React from "react";
import { Link } from "react-router";

export default function TermsOfService() {
  return (
    <div style={{ maxWidth: "680px", margin: "0 auto", padding: "30px 34px" }}>
      <div className="k">Legal · last updated 31 July 2026</div>
      <h2 style={{ fontSize: "30px", margin: "6px 0 12px" }}>Terms of Service</h2>
      <p style={{ fontSize: "13.5px", lineHeight: 1.65 }}>
        These terms govern your use of the Sehaty booking and queue service. By creating an account you accept them.
      </p>
      <h4 style={{ margin: "20px 0 6px", fontSize: "16px" }}>1. Not for emergencies</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        This service schedules routine appointments. If you have a medical emergency, call 141
        or go to the nearest emergency department.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>2. Your account</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        You must be 18 or older. Keep your password and two-factor device to yourself.
        One person, one account.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>3. Bookings, holds and confirmation</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        Choosing a time holds it for five minutes only. A booking is not confirmed until
        reception has reviewed your documents.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>4. Documents you upload</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        Upload only documents that are yours. They must be genuine and current.
        We accept PDF, JPG, PNG and HEIC files up to 10 MB.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>5. Attendance and no-shows</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        Check in when you arrive. If you are more than 15 minutes past your slot without checking in,
        the queue moves on. Three no-shows in six months suspends online booking for 30 days.
      </p>
      <h4 style={{ margin: "18px 0 6px", fontSize: "16px" }}>6. Governing law</h4>
      <p style={{ fontSize: "13px", lineHeight: 1.65, margin: 0 }}>
        Moroccan law applies; the courts of Casablanca have jurisdiction.
        This is a specification project; the data in it is demonstration data.
      </p>
      <div style={{ height: "1px", background: "var(--color-divider)", margin: "22px 0 10px" }} />
      <div style={{ display: "flex", gap: "16px", fontSize: "12px" }}>
        <Link to="/privacy">Privacy Policy</Link>
        <Link to="/">Back to the clinic</Link>
      </div>
    </div>
  );
}
