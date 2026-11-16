import { Link } from "react-router";
import { usePatientTranslation } from "../../i18n/patient";
import { usePatientQueue } from "./usePatientQueue";
import { SButton } from "../../components/ui/SButton";
import type { PatientBooking } from "../appointments/types";

const COPY = {
  NOT_CHECKED_IN: {
    title: "You are not checked in yet.",
    message: "Reception will help you check in when you arrive.",
  },
  WAITING: {
    title: "You are waiting for your consultation.",
    message:
      "Stay nearby. Reception or your doctor will call you when it is your turn.",
  },
  CALLED: {
    title: "You have been called.",
    message:
      "Please follow your care team's instructions and go to the consultation area.",
  },
  IN_PROGRESS: {
    title: "Your consultation is in progress.",
    message: "Your care team is handling your visit.",
  },
  DONE: {
    title: "Your visit is complete.",
    message:
      "Your appointment information and documents remain available here.",
  },
};

export default function PatientQueueCard({
  booking,
}: {
  booking: PatientBooking;
}) {
  const { text, locale } = usePatientTranslation();
  const { data, loading, error, connection, updatedAt, refresh } =
    usePatientQueue(booking.id);
  const copy = data ? COPY[data.status] : null;
  const disconnected = connection !== "connected";
  const lastUpdated =
    updatedAt === null
      ? null
      : new Intl.DateTimeFormat(locale, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        }).format(updatedAt);

  return (
    <section
      className="patient-queue-card"
      aria-labelledby="patient-queue-status"
    >
      <div className="patient-queue-toolbar">
        <h2 id="patient-queue-status">{text("Your queue status")}</h2>
        <SButton variant="secondary" disabled={loading} onClick={refresh}>
          {text("Refresh status")}
        </SButton>
      </div>
      {disconnected && (
        <p className="patient-queue-warning" role="status">
          {text(
            "Live connection interrupted. Status is checked periodically; refresh if needed.",
          )}
        </p>
      )}
      {loading && <p role="status">{text("Loading your queue status…")}</p>}
      {error && (
        <div className="patient-queue-warning" role="alert">
          <p>
            {text(
              "Your queue status could not be refreshed. Contact Reception if you need help.",
            )}
          </p>
          {data && (
            <p>{text("The information below is the last known status.")}</p>
          )}
        </div>
      )}
      {data && copy && (
        <>
          <div
            className="patient-queue-summary"
            data-status={data.status}
            aria-live="polite"
          >
            <h3>{text(copy.title)}</h3>
            <p>{text(copy.message)}</p>
            {data.status === "WAITING" && data.peopleAhead === 0 && (
              <p>
                {text(
                  "No patients are ahead of you. Please wait to be called.",
                )}
              </p>
            )}
          </div>
          {data.status === "WAITING" && (
            <>
              <dl
                className="patient-queue-metrics"
                aria-label={text("Your waiting information")}
              >
                <div>
                  <dt>{text("Your position")}</dt>
                  <dd>
                    {new Intl.NumberFormat(locale).format(data.currentRank!)}
                  </dd>
                </div>
                <div>
                  <dt>{text("People ahead")}</dt>
                  <dd>
                    {new Intl.NumberFormat(locale).format(data.peopleAhead!)}
                  </dd>
                </div>
                <div>
                  <dt>{text("Estimated wait")}</dt>
                  <dd>
                    {text("{{minutes}} min", {
                      minutes: new Intl.NumberFormat(locale).format(
                        data.estimatedMinutes!,
                      ),
                    })}
                  </dd>
                </div>
              </dl>
              <p className="patient-queue-secondary">
                {text(
                  "Waiting time is an estimate and can change. It is not an appointment countdown.",
                )}
              </p>
            </>
          )}
        </>
      )}
      {lastUpdated && (
        <p className="patient-queue-secondary">
          {text("Last updated: {{time}}", { time: lastUpdated })}
        </p>
      )}
      <Link to={`/appointments?bookingId=${encodeURIComponent(booking.id)}`}>
        {text("View visit details")}
      </Link>
    </section>
  );
}
