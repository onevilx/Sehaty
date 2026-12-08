import { useTranslation } from "react-i18next";
import { SButtonLink } from "../components/ui/SButton";
import { CircleAvatar } from "./CircleAvatar";
import { useCircle } from "./CircleProvider";
import "../styles/circle.css";

export function CircleDashboardPreview() {
  const { t } = useTranslation("circle");
  const { snapshot, loading, error, presenceKnown } = useCircle();
  return (
    <section
      className="circle-theme circle-dashboard-preview"
      aria-labelledby="circle-preview-heading"
    >
      {snapshot && snapshot.friends.length > 0 && (
        <div className="circle-avatar-stack" aria-hidden="true">
          {snapshot.friends.slice(0, 3).map(({ user }) => (
            <CircleAvatar key={user.id} user={user} size={40} />
          ))}
        </div>
      )}
      <div className="circle-preview-copy">
        <h2 id="circle-preview-heading">{t("title")}</h2>
        {loading && !snapshot ? (
          <p>{t("loading")}</p>
        ) : error ? (
          <p>{t("loadFailed")}</p>
        ) : (
          snapshot && (
            <>
              <p>{t("connectionCount", { count: snapshot.friends.length })}</p>
              <p>{t("incomingCount", { count: snapshot.incoming.length })}</p>
              <p>
                {presenceKnown
                  ? t("onlineCount", {
                      count: snapshot.friends.filter((friend) => friend.online)
                        .length,
                    })
                  : t("reconnecting")}
              </p>
            </>
          )
        )}
      </div>
      <SButtonLink to="/profile?section=circle" variant="secondary">
        {t("viewCircle")}
      </SButtonLink>
    </section>
  );
}

