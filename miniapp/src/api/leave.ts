import { buildQuery, request } from "./request";
import type { LeaveCreate, LeaveRecord, PageResult } from "@/types/api";

type Query = Record<string, string | number | boolean | undefined | null>;

export const leaveApi = {
  list(params: Query) {
    return request<PageResult<LeaveRecord>>({
      url: `/leaves${buildQuery(params)}`,
    });
  },

  create(data: LeaveCreate) {
    return request<LeaveRecord>({ url: "/leaves", method: "POST", data });
  },

  update(id: number, data: LeaveCreate) {
    return request<LeaveRecord>({
      url: `/leaves/${id}`,
      method: "PUT",
      data,
    });
  },

  cancel(id: number, reason: string) {
    return request<LeaveRecord>({
      url: `/leaves/${id}/cancel`,
      method: "POST",
      data: { reason },
    });
  },
};
