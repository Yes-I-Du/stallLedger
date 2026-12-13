import { buildQuery, request } from "./request";
import type {
  PageResult,
  Revenue,
  RevenueSummary,
  RevenueUpsert,
} from "@/types/api";

type Query = Record<string, string | number | boolean | undefined | null>;

export const revenueApi = {
  list(params: Query) {
    return request<PageResult<Revenue>>({
      url: `/revenues${buildQuery(params)}`,
    });
  },

  /** 月度营收汇总（月 -> 日两层：月合计 + 已录/缺录天数） */
  summary(params: Query) {
    return request<RevenueSummary[]>({
      url: `/revenues/summary${buildQuery(params)}`,
    });
  },

  create(data: RevenueUpsert) {
    return request<Revenue>({ url: "/revenues", method: "POST", data });
  },

  update(id: number, data: RevenueUpsert) {
    return request<Revenue>({
      url: `/revenues/${id}`,
      method: "PUT",
      data,
    });
  },

  voidRevenue(id: number, reason: string, version: number) {
    return request<Revenue>({
      url: `/revenues/${id}/void`,
      method: "POST",
      data: { reason, version },
    });
  },
};
