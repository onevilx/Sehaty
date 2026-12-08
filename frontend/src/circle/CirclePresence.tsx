import { useTranslation } from "react-i18next";
import onlineIcon from "../assets/circle/presence-online.svg";
import offlineIcon from "../assets/circle/presence-offline.svg";

export function CirclePresence({
  online,
  known,
}: {
  online: boolean;
  known: boolean;
}) {
  const { t } = useTranslation("circle");
  return (
    <span className="circle-presence">
      {known ? (
        <img
          src={online ? onlineIcon : offlineIcon}
          alt=""
          width="7"
          height="7"
        />
      ) : (
        <span className="circle-presence-unknown" aria-hidden="true" />
      )}
      {t(known ? (online ? "online" : "offline") : "reconnecting")}
    </span>
  );
}

