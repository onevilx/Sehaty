import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { overviewDate, overviewNumber } from "../shared/OverviewShared";
import type { AnalyticsData } from "../shared/overview-types";

export function BookingTrend({ series }: { series: AnalyticsData["series"] }) {
  const { t, i18n } = useTranslation();
  const descriptionId = useId();
  const [focused, setFocused] = useState<number | null>(null);
  const rtl = i18n.dir() === "rtl";
  const maximum = Math.max(2, ...series.map((item) => item.bookings));
  const magnitude = 10 ** Math.floor(Math.log10(maximum / 2));
  const step =
    ([1, 2, 5, 10].find((unit) => unit * magnitude >= maximum / 2) ?? 10) *
    magnitude;
  const ceiling = step * 2;
  const x = (index: number) =>
    42 +
    (rtl ? series.length - 1 - index : index) *
      (620 / Math.max(1, series.length - 1));
  const y = (value: number) => 192 - (value / ceiling) * 170;
  const number = (value: number) => overviewNumber(value, i18n.language);
  const pointLabel = (index: number) => {
    const point = series[index];
    const date = overviewDate(point.from, i18n.language);
    const label =
      point.from === point.to
        ? date
        : `${date} – ${overviewDate(point.to, i18n.language)}`;
    return t("adminOverview.bookingsAt", {
      date: label,
      count: point.bookings,
      formattedCount: number(point.bookings),
    });
  };
  return (
    <div className="overview-trend">
      <svg
        viewBox="0 0 700 245"
        role="group"
        aria-label={t("adminOverview.bookingTrends")}
        aria-describedby={descriptionId}
      >
        {[0, ceiling / 2, ceiling].map((value) => (
          <g key={value}>
            <line
              x1="42"
              x2="662"
              y1={y(value)}
              y2={y(value)}
              className="overview-chart-grid"
            />
            <text
              x={rtl ? 685 : 30}
              y={y(value) + 4}
              textAnchor={rtl ? "start" : "end"}
              className="overview-chart-label"
            >
              {number(value)}
            </text>
          </g>
        ))}
        <polyline
          fill="none"
          points={series
            .map((item, index) => `${x(index)},${y(item.bookings)}`)
            .join(" ")}
          className="overview-chart-line"
        />
        {series.map((point, index) => (
          <g key={point.from}>
            <circle
              cx={x(index)}
              cy={y(point.bookings)}
              r="5"
              className="overview-chart-point"
            />
            <circle
              role="button"
              tabIndex={0}
              aria-label={pointLabel(index)}
              cx={x(index)}
              cy={y(point.bookings)}
              r="14"
              className="overview-chart-hit"
              onFocus={() => setFocused(index)}
              onBlur={() => setFocused(null)}
              onMouseEnter={() => setFocused(index)}
              onMouseLeave={() => setFocused(null)}
              onClick={() => setFocused(focused === index ? null : index)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  setFocused(index);
                }
                if (event.key === "Escape") setFocused(null);
              }}
            />
            {(series.length <= 8 ||
              index % Math.ceil(series.length / 7) === 0 ||
              index === series.length - 1) && (
              <text
                x={x(index)}
                y="219"
                textAnchor="middle"
                className="overview-chart-label"
              >
                {overviewDate(point.from, i18n.language)}
              </text>
            )}
          </g>
        ))}
      </svg>
      <p id={descriptionId} className="overview-chart-caption">
        {t("adminOverview.localAppointmentDates")}
      </p>
      {focused !== null && series[focused] && (
        <div className="overview-chart-tooltip" role="status">
          {pointLabel(focused)}
        </div>
      )}
    </div>
  );
}

const outcomeNames = ["completed", "cancelled", "rejected", "pending"] as const;
const colors = ["#197b61", "#64877a", "#ad4650", "#b5cc65"];

export function BookingOutcomes({ data }: { data: AnalyticsData }) {
  const { t, i18n } = useTranslation();
  const number = (value: number) => overviewNumber(value, i18n.language);
  let offset = 0;
  const total = data.totalBookings;
  return (
    <div className="overview-outcomes">
      <svg
        viewBox="0 0 120 120"
        role="img"
        aria-label={t("adminOverview.outcomesSummary", { count: total })}
      >
        <circle
          cx="60"
          cy="60"
          r="45"
          fill="none"
          stroke="#e3ebe2"
          strokeWidth="12"
        />
        {outcomeNames.map((name, index) => {
          const length = total ? (data.outcomes[name] / total) * 100 : 0;
          const currentOffset = offset;
          offset += length;
          return (
            <circle
              key={name}
              cx="60"
              cy="60"
              r="45"
              pathLength="100"
              fill="none"
              stroke={colors[index]}
              strokeWidth="12"
              strokeDasharray={`${Math.max(0, length - (length < 100 ? 1 : 0))} ${100 - Math.max(0, length - (length < 100 ? 1 : 0))}`}
              strokeDashoffset={-currentOffset}
              transform="rotate(-90 60 60)"
            />
          );
        })}
        <text x="60" y="66" textAnchor="middle">
          {number(total)}
        </text>
      </svg>
      <ul>
        {outcomeNames.map((name, index) => (
          <li key={name}>
            <span
              className="overview-outcome-dot"
              style={{ background: colors[index] }}
            />
            <span>{t(`adminOverview.outcomes.${name}`)}</span>
            <strong>{number(data.outcomes[name])}</strong>
            <small>
              {new Intl.NumberFormat(i18n.language, {
                style: "percent",
                maximumFractionDigits: 0,
                numberingSystem: i18n.language.startsWith("ar")
                  ? "arab"
                  : undefined,
              }).format(total ? data.outcomes[name] / total : 0)}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}

