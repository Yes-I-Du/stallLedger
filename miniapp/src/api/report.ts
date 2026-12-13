import { buildQuery, request } from "./request";
import type { DashboardSummary, Ledger, ReportOverview } from "@/types/api";

export const reportApi = {
  dashboard(stallId?: number) {
    return request<DashboardSummary>({
      url: `/dashboard/summary${buildQuery({ stallId })}`,
    });
  },

  ledger(month: string) {
    return request<Ledger[]>({
      url: `/reports/monthly-ledger${buildQuery({ month })}`,
    });
  },

  overview(month: string) {
    return request<ReportOverview>({
      url: `/reports/overview${buildQuery({ month })}`,
    });
  },
};
