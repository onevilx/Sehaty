import { describe, expect, it } from "vitest";
import { analyticsCsv } from "./analytics-export";
import type { AnalyticsData } from "../shared/overview-types";

describe("Filtered analytics CSV", () => {
  it("preserves dates, totals, Arabic names and missing measurements, escaping formula cells and quotes", () => {
    const csv = analyticsCsv({
      clinic: {
        id: "clinic-main",
        name: "العيادة",
        timezone: "Africa/Casablanca",
      },
      from: "2026-10-01",
      to: "2026-10-31",
      resourceId: "doctor-a",
      totalBookings: 4,
      completedVisits: 2,
      averageWaitMin: null,
      waitHistoryAvailable: false,
      series: [{ from: "2026-10-01", to: "2026-10-01", bookings: 4 }],
      outcomes: { completed: 2, cancelled: 1, rejected: 0, pending: 1 },
      resources: [
        {
          id: "doctor-a",
          name: '=HYPERLINK("untrusted")',
          totalBookings: 4,
          completedVisits: 2,
        },
      ],
    } as AnalyticsData);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("العيادة");
    expect(csv).toContain('"2026-10-01","2026-10-31","4","bookings"');
    expect(csv).toContain(
      '"average_wait","","","2026-10-01","2026-10-31","","unavailable"',
    );
    expect(csv).toContain('"\'=HYPERLINK(""untrusted"")"');
    expect(csv).not.toContain("patientId");
  });
});
