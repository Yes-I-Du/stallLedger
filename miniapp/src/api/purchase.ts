import { buildQuery, request } from "./request";
import type {
  PageResult,
  PurchaseAttachment,
  PurchaseCreate,
  PurchaseRequest,
} from "@/types/api";

type Query = Record<string, string | number | boolean | undefined | null>;

export interface PurchaseActualPayload {
  purchasedAt: string;
  items: Array<{
    itemId: number;
    actualPrice: string;
    actualAmount: string;
  }>;
}

export const purchaseApi = {
  list(params: Query) {
    return request<PageResult<PurchaseRequest>>({
      url: `/purchase-requests${buildQuery(params)}`,
    });
  },

  detail(id: number) {
    return request<PurchaseRequest>({ url: `/purchase-requests/${id}` });
  },

  create(data: PurchaseCreate) {
    return request<PurchaseRequest>({
      url: "/purchase-requests",
      method: "POST",
      data,
    });
  },

  submit(id: number) {
    return request<PurchaseRequest>({
      url: `/purchase-requests/${id}/submit`,
      method: "POST",
    });
  },

  confirm(id: number) {
    return request<PurchaseRequest>({
      url: `/purchase-requests/${id}/confirm`,
      method: "POST",
    });
  },

  purchase(id: number, data: PurchaseActualPayload) {
    return request<PurchaseRequest>({
      url: `/purchase-requests/${id}/purchase`,
      method: "POST",
      data,
    });
  },

  post(id: number) {
    return request<PurchaseRequest>({
      url: `/purchase-requests/${id}/post`,
      method: "POST",
    });
  },

  cancel(id: number, reason: string) {
    return request<PurchaseRequest>({
      url: `/purchase-requests/${id}/cancel`,
      method: "POST",
      data: { reason },
    });
  },

  addAttachment(
    id: number,
    data: { fileID: string; fileName: string; size: number }
  ) {
    return request<PurchaseAttachment>({
      url: `/purchase-requests/${id}/attachments`,
      method: "POST",
      data,
    });
  },

  removeAttachment(id: number, attachmentId: string) {
    return request<boolean>({
      url: `/purchase-requests/${id}/attachments/remove`,
      method: "POST",
      data: { attachmentId },
    });
  },
};
