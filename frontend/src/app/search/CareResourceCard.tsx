import { Link } from "react-router";
import { usePatientTranslation } from "../../i18n/patient";
import doctorA from "../../assets/find-care/doctor-a.svg";
import doctorB from "../../assets/find-care/doctor-b.svg";
import doctorC from "../../assets/find-care/doctor-c.svg";
import machineA from "../../assets/find-care/machine-a.svg";
import machineB from "../../assets/find-care/machine-b.svg";
import type { CareResource } from "./search-types";

const STATUS_LABELS: Record<string, string> = {
  ONLINE: "Online",
  OFFLINE: "Offline",
  PAUSED: "Paused",
  BROKEN: "Broken",
  MAINTENANCE: "Maintenance",
  RETIRED: "Retired",
};

export default function CareResourceCard({
  resource,
}: {
  resource: CareResource;
}) {
  const { text } = usePatientTranslation();
  const doctor = resource.type === "DOCTOR";
  const illustrations = doctor
    ? [doctorA, doctorB, doctorC]
    : [machineA, machineB];
  // Decorative Figma artwork, not a photograph or a claim about the real equipment.
  const seed = Array.from(resource.id).reduce(
    (sum, letter) => sum + letter.charCodeAt(0),
    0,
  );
  const artwork = illustrations[seed % illustrations.length];
  const status = STATUS_LABELS[resource.status];

  return (
    <article className="care-card" aria-labelledby={`resource-${resource.id}`}>
      <div className="care-card-info">
        <div className="care-artwork" aria-hidden="true">
          <img src={artwork} alt="" />
        </div>
        <div className="care-identity">
          <h2 id={`resource-${resource.id}`} dir="auto">
            {resource.name}
          </h2>
          <p>{text(doctor ? "Doctor" : "Machine")}</p>
        </div>
        <div className="care-duration">
          <span className="care-duration-desktop">
            {text(doctor ? "Typical appointment" : "Estimated session")}
          </span>
          <span className="care-duration-mobile">
            {text(doctor ? "Typical visit" : "Estimated session")}
          </span>
          <strong>
            {text("{{minutes}} min", { minutes: resource.avgServiceMin })}
          </strong>
        </div>
        <div className="care-operational-status">
          <span>{text("Resource status")}</span>
          <span
            className="care-status"
            data-online={resource.status === "ONLINE"}
          >
            <span aria-hidden="true">●</span>
            {text(status || "Status unavailable")}
          </span>
        </div>
      </div>
      <Link
        className="care-book-link"
        to={`/book?resourceId=${encodeURIComponent(resource.id)}`}
      >
        {text("View available times")}
      </Link>
    </article>
  );
}
