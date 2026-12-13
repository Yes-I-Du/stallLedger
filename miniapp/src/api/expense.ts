import { buildQuery, request } from "./request";
import type {
  DailyExpense,
  DailyExpenseUpsert,
  ExpenseItem,
  MonthlyExpense,
  MonthlyExpenseUpsert,
  PageResult,
} from "@/types/api";

type Query = Record<string, string | number | boolean | undefined | null>;

export const expenseApi = {
  items() {
    return request<ExpenseItem[]>({ url: "/expense-items" });
  },

  monthly(params: Query) {
    // 旧版云函数曾直接返回数组；现统一返回 { items, total }。
    // 统一归一化为 { items, total }，避免页面读取 .items 时报 undefined。
    return request<MonthlyExpense[] | { items: MonthlyExpense[]; total?: number }>({
      url: `/expenses/monthly${buildQuery(params)}`,
    }).then((result) =>
      Array.isArray(result)
        ? { items: result, total: result.length }
        : { items: result?.items || [], total: result?.total || 0 }
    );
  },

  upsertMonthly(data: MonthlyExpenseUpsert) {
    return request<MonthlyExpense>({
      url: "/expenses/monthly",
      method: "PUT",
      data,
    });
  },

  daily(params: Query) {
    return request<PageResult<DailyExpense>>({
      url: `/expenses/daily${buildQuery(params)}`,
    });
  },

  createDaily(data: DailyExpenseUpsert) {
    return request<DailyExpense>({
      url: "/expenses/daily",
      method: "POST",
      data,
    });
  },

  updateDaily(id: number, data: DailyExpenseUpsert) {
    return request<DailyExpense>({
      url: `/expenses/daily/${id}`,
      method: "PUT",
      data,
    });
  },

  voidDaily(id: number, reason: string, version: number) {
    return request<DailyExpense>({
      url: `/expenses/daily/${id}/void`,
      method: "POST",
      data: { reason, version },
    });
  },
};
