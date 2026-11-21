import type { AnalyticsData } from "../shared/overview-types";

function cell(value: string | number | null) {
  let text = value === null ? "" : String(value);
  // Spreadsheet formula protection applies to untrusted clinic/resource names too.
  if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function analyticsCsv(data: AnalyticsData) {
  const rows: (string | number | null)[][] = [
    [
      "section",
      "metric",
      "resource_id",
      "resource_name",
      "from",
      "to",
      "value",
      "unit",
    ],
    [
      "clinic",
      "name",
      data.clinic.id,
      data.clinic.name,
      data.from,
      data.to,
      null,
      data.clinic.timezone,
    ],
    [
      "summary",
      "total_bookings",
      "",
      "",
      data.from,
      data.to,
      data.totalBookings,
      "bookings",
    ],
    [
      "summary",
      "completed_visits",
      "",
      "",
      data.from,
      data.to,
      data.completedVisits,
      "visits",
    ],
    [
      "summary",
      "average_wait",
      "",
      "",
      data.from,
      data.to,
      data.averageWaitMin,
      data.waitHistoryAvailable ? "minutes" : "unavailable",
    ],
    ...data.series.map((point) => [
      "trend",
      "bookings",
      "",
      "",
      point.from,
      point.to,
      point.bookings,
      "bookings",
    ]),
    ...Object.entries(data.outcomes).map(([status, count]) => [
      "outcome",
      status,
      "",
      "",
      data.from,
      data.to,
      count,
      "bookings",
    ]),
    ...data.resources.flatMap((resource) => [
      [
        "resource",
        "total_bookings",
        resource.id,
        resource.name,
        data.from,
        data.to,
        resource.totalBookings,
        "bookings",
      ],
      [
        "resource",
        "completed_visits",
        resource.id,
        resource.name,
        data.from,
        data.to,
        resource.completedVisits,
        "visits",
      ],
    ]),
  ];
  // BOM helps common spreadsheet applications recognize Arabic names as UTF-8.
  return (
    "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
  );
}

export function downloadAnalytics(data: AnalyticsData, format: "csv" | "json") {
  const contents =
    format === "csv" ? analyticsCsv(data) : JSON.stringify(data, null, 2);
  const url = URL.createObjectURL(
    new Blob([contents], {
      type:
        format === "csv"
          ? "text/csv;charset=utf-8"
          : "application/json;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `Sehaty-analytics-${data.from}-${data.to}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
