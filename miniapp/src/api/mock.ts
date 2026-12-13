import { EXPENSE_ITEMS } from "@/constants/labels";
import type {
  DailyExpense,
  DailyExpenseUpsert,
  DashboardSummary,
  Employee,
  LeaveCreate,
  LeaveRecord,
  Ledger,
  Me,
  MonthlyExpense,
  MonthlyExpenseUpsert,
  PurchaseAttachment,
  PurchaseCreate,
  PurchaseRequest,
  Revenue,
  RevenueUpsert,
  School,
  Stall,
  TokenPair,
  User,
  WechatLoginResult,
} from "@/types/api";
import { addDays, currentMonth, todayISO } from "@/utils/format";
import { ApiException } from "./errors";
import type { RequestOptions } from "./http-types";

const MONTH = currentMonth();
const TODAY = todayISO();
const YESTERDAY = addDays(TODAY, -1);
const BEFORE_YESTERDAY = addDays(TODAY, -2);
const TOMORROW = addDays(TODAY, 1);

const stall: Stall = {
  id: 1,
  schoolId: 1,
  code: "1-3",
  schoolName: "商业大学",
  canteen: "一食堂",
  name: "3 号档口",
  displayName: "商业大学-一食堂-3 号档口",
  status: "OPEN",
  commissionMode: "18",
  commissionRate: 18,
};

const schools: School[] = [
  {
    id: 1,
    code: "DEMO",
    name: "商业大学",
    commissionMode: "18",
    commissionRate: 18,
    status: "ACTIVE",
  },
];

const stalls: Stall[] = [
  {
    ...stall,
    managerUserId: null,
    managerName: null,
  },
];

const user: User = {
  id: 1,
  username: "owner",
  realName: "Admin",
  role: "SUPER_ADMIN",
  status: "ACTIVE",
  bound: true,
  stallIds: [1],
};

const me: Me = {
  user,
  stalls: [stall],
  permissions: [
    "revenue:write",
    "expense:write",
    "purchase:write",
    "leave:write",
    "report:read",
  ],
};

const employees: Array<Employee & {
  isManager?: boolean;
  managerStallIds?: number[];
}> = [
  { id: 1, code: "E001", name: "李阿姨" },
  { id: 2, code: "E002", name: "辛泽" },
  { id: 3, code: "E003", name: "王小厨" },
];

// 示例基数：加上最近 3 天营收后，当月合计约 68,200
const BASE_REVENUE = 59480;

let revenues: Revenue[] = [
  {
    id: 1,
    stallId: 1,
    bizDate: TODAY,
    amount: "2860.00",
    remark: "堂食 + 外卖",
    status: "ACTIVE",
    source: "MINIAPP",
    version: 0,
  },
  {
    id: 2,
    stallId: 1,
    bizDate: YESTERDAY,
    amount: "2740.00",
    remark: "堂食",
    status: "ACTIVE",
    source: "MINIAPP",
    version: 0,
  },
  {
    id: 3,
    stallId: 1,
    bizDate: BEFORE_YESTERDAY,
    amount: "3120.00",
    remark: "堂食 + 外卖",
    status: "ACTIVE",
    source: "MINIAPP",
    version: 0,
  },
];

let monthlyExpenses: MonthlyExpense[] = [
  {
    stallId: 1,
    month: MONTH,
    itemCode: "LABOR",
    amount: "8161.29",
    source: "AUTO",
  },
  {
    stallId: 1,
    month: MONTH,
    itemCode: "WASH",
    amount: "800.00",
    source: "MANUAL",
  },
];

let dailyExpenses: DailyExpense[] = [
  {
    id: 1,
    stallId: 1,
    bizDate: YESTERDAY,
    itemCode: "PURCHASE_SCHOOL",
    amount: "15200.00",
    remark: "学校统一采购汇总",
    status: "ACTIVE",
    source: "MINIAPP",
    version: 0,
  },
  {
    id: 2,
    stallId: 1,
    bizDate: BEFORE_YESTERDAY,
    itemCode: "OTHER",
    amount: "4862.71",
    remark: "教师节活动物料",
    status: "ACTIVE",
    source: "MINIAPP",
    version: 0,
  },
];

let purchaseRequests: PurchaseRequest[] = [
  {
    id: 3,
    requestNo: `PR-${TODAY.replace(/-/g, "")}-003`,
    stallId: 1,
    needDate: TOMORROW,
    expectedDate: TOMORROW,
    status: "SUBMITTED",
    remark: "周末备货",
    totalEstAmount: "420.00",
    totalActualAmount: "0.00",
    version: 0,
    items: [
      { id: 1, name: "土豆", spec: "中号", quantity: "50", unit: "kg", estPrice: "3.00", estAmount: "150.00" },
      { id: 2, name: "青菜", quantity: "30", unit: "kg", estPrice: "3.00", estAmount: "90.00" },
      { id: 3, name: "鸡蛋", quantity: "20", unit: "kg", estPrice: "9.00", estAmount: "180.00" },
    ],
  },
  {
    id: 2,
    requestNo: `PR-${TODAY.replace(/-/g, "")}-002`,
    stallId: 1,
    needDate: TOMORROW,
    expectedDate: TOMORROW,
    status: "PURCHASED",
    remark: "",
    totalEstAmount: "1260.00",
    totalActualAmount: "1298.00",
    version: 1,
    items: [
      { id: 4, name: "五花肉", quantity: "20", unit: "kg", estPrice: "30.00", estAmount: "600.00", actualPrice: "31.00", actualAmount: "620.00" },
      { id: 5, name: "大米", quantity: "30", unit: "袋", estPrice: "22.00", estAmount: "660.00", actualPrice: "22.60", actualAmount: "678.00" },
    ],
  },
  {
    id: 1,
    requestNo: `PR-${YESTERDAY.replace(/-/g, "")}-011`,
    stallId: 1,
    needDate: YESTERDAY,
    expectedDate: YESTERDAY,
    status: "POSTED",
    remark: "",
    totalEstAmount: "2400.00",
    totalActualAmount: "2356.50",
    version: 2,
    items: [
      { id: 6, name: "时令蔬菜", quantity: "80", unit: "kg", estPrice: "18.00", estAmount: "1440.00", actualPrice: "17.50", actualAmount: "1400.00" },
      { id: 7, name: "鸡蛋", quantity: "40", unit: "kg", estPrice: "9.00", estAmount: "360.00", actualPrice: "8.90", actualAmount: "356.00" },
    ],
  },
];

let leaves: LeaveRecord[] = [
  {
    id: 1,
    employeeId: 1,
    stallId: 1,
    startDate: TODAY,
    endDate: TODAY,
    days: 1,
    leaveType: "PERSONAL",
    reason: "家中有事",
    status: "ACTIVE",
    version: 0,
  },
];

function money(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}

function nextId<T extends { id: number }>(list: T[]): number {
  return list.reduce((max, item) => Math.max(max, item.id), 0) + 1;
}

function sum(list: number[]): number {
  return list.reduce((total, value) => total + value, 0);
}

function revenueTotalFor(month: string): number {
  const base = month === MONTH ? BASE_REVENUE : 0;
  return (
    base +
    sum(
      revenues
        .filter((item) => item.status === "ACTIVE" && item.bizDate.startsWith(month))
        .map((item) => Number(item.amount))
    )
  );
}

function monthlyFor(month: string): MonthlyExpense[] {
  const revenue = revenueTotalFor(month);
  const getStored = (code: string) =>
    monthlyExpenses.find((item) => item.month === month && item.itemCode === code);
  const dailyTotal = (codes: string[]) =>
    sum(
      dailyExpenses
        .filter(
          (item) =>
            item.status === "ACTIVE" &&
            item.bizDate.startsWith(month) &&
            codes.includes(item.itemCode)
        )
        .map((item) => Number(item.amount))
    );

  return EXPENSE_ITEMS.map((item) => {
    let amount = 0;
    let source: MonthlyExpense["source"] = "MANUAL";

    switch (item.code) {
      case "COMMISSION":
        amount = revenue * 0.18;
        source = "AUTO";
        break;
      case "LABOR":
        amount = Number(getStored("LABOR")?.amount ?? "0");
        source = "AUTO";
        break;
      case "WASH":
        amount = Number(getStored("WASH")?.amount ?? "0");
        break;
      case "WATER":
      case "ELECTRIC":
      case "GAS":
        amount = Number(getStored(item.code)?.amount ?? "0");
        break;
      case "PURCHASE_SCHOOL":
        amount = dailyTotal(["PURCHASE_SCHOOL"]);
        source = "AGGREGATE";
        break;
      case "PURCHASE_OUT":
        amount = dailyTotal(["PURCHASE_OUT"]);
        source = "AGGREGATE";
        break;
      case "OTHER":
        amount = dailyTotal(["OTHER"]);
        source = "AGGREGATE";
        break;
    }

    return {
      stallId: 1,
      month,
      itemCode: item.code,
      amount: money(amount),
      source,
      lastCalcAt: new Date().toISOString(),
    };
  });
}

function ledger(month: string): Ledger {
  const items = monthlyFor(month);
  const get = (code: string) =>
    Number(items.find((item) => item.itemCode === code)?.amount ?? 0);
  const revenue = revenueTotalFor(month);
  const commission = get("COMMISSION");
  const wash = get("WASH");
  const utility = get("WATER") + get("ELECTRIC") + get("GAS");
  const labor = get("LABOR");
  const purchase = get("PURCHASE_SCHOOL") + get("PURCHASE_OUT");
  const other = get("OTHER");
  const expense = commission + wash + utility + labor + purchase + other;

  return {
    stallId: 1,
    month,
    revenueTotal: money(revenue),
    commissionTotal: money(commission),
    washTotal: money(wash),
    utilityTotal: money(utility),
    laborTotal: money(labor),
    purchaseTotal: money(purchase),
    otherTotal: money(other),
    expenseTotal: money(expense),
    profit: money(revenue - expense),
    status: month === MONTH ? "OPEN" : "LOCKED",
    commissionRate: "18.00",
    commissionOverridden: false,
  };
}

function dashboard(): DashboardSummary {
  const current = ledger(MONTH);
  const todayRevenue = sum(
    revenues
      .filter((item) => item.status === "ACTIVE" && item.bizDate === TODAY)
      .map((item) => Number(item.amount))
  );

  return {
    month: MONTH,
    revenueTotal: current.revenueTotal,
    expenseTotal: current.expenseTotal,
    profit: current.profit,
    totalStalls: 1,
    lockedStalls: 0,
    pendingPurchaseRequests: purchaseRequests.filter(
      (item) => item.status === "SUBMITTED" || item.status === "CONFIRMED"
    ).length,
    missingRevenues: 0,
    todayRevenue: money(todayRevenue),
    todayEntered: revenues.some(
      (item) => item.status === "ACTIVE" && item.bizDate === TODAY
    ),
    todos: [
      {
        id: "lock",
        title: "上月账本已锁定",
        desc: "仅超管可更正",
        tone: "orange",
      },
      {
        id: "purchase",
        title: "1 条报单待学校确认",
        desc: "明天到货",
        tone: "blue",
      },
    ],
  };
}

function parseQuery(queryString?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!queryString) {
    return result;
  }
  queryString.split("&").forEach((pair) => {
    const [key, value] = pair.split("=");
    if (key) {
      result[decodeURIComponent(key)] = decodeURIComponent(value || "");
    }
  });
  return result;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tokenPair(): TokenPair {
  return {
    needCode: false,
    accessToken: "mock-access-token",
    refreshToken: "mock-refresh-token",
    expiresIn: 7200,
  };
}

function listRevenues(query: Record<string, string>) {
  const month = query.month || MONTH;
  const items = revenues
    .filter((item) => item.bizDate.startsWith(month))
    .filter((item) => !query.status || item.status === query.status)
    .sort((a, b) => b.bizDate.localeCompare(a.bizDate));
  return { items, total: items.length };
}

function summaryRevenues(query: Record<string, string>) {
  const month = query.month || MONTH;
  const stallId = Number(query.stallId) || 1;
  const items = revenues.filter(
    (item) =>
      item.stallId === stallId &&
      item.status === "ACTIVE" &&
      item.bizDate.startsWith(month)
  );
  const recorded = new Set(items.map((item) => item.bizDate));
  const total = items.reduce((acc, item) => acc + Number(item.amount || 0), 0);
  const [year, monthNo] = month.split("-").map(Number);
  const daysInMonth = new Date(year, monthNo, 0).getDate();
  const limitDay =
    month === MONTH ? Number(TODAY.slice(8, 10)) : daysInMonth;
  let missing = 0;
  for (let day = 1; day <= limitDay; day++) {
    const date = `${month}-${String(day).padStart(2, "0")}`;
    if (!recorded.has(date)) missing++;
  }
  return [
    {
      stallId,
      stallName: "3 号档口",
      month,
      revenueTotal: money(total),
      recordedDays: recorded.size,
      missingDays: missing,
    },
  ];
}

function createRevenue(data: RevenueUpsert): Revenue {
  const existing = revenues.find(
    (item) =>
      item.stallId === (data.stallId || 1) &&
      item.bizDate === data.bizDate &&
      item.status === "ACTIVE"
  );
  if (existing) {
    existing.amount = data.amount;
    existing.remark = data.remark;
    existing.version += 1;
    return existing;
  }

  const item: Revenue = {
    id: nextId(revenues),
    stallId: data.stallId || 1,
    bizDate: data.bizDate,
    amount: data.amount,
    remark: data.remark,
    status: "ACTIVE",
    source: "MINIAPP",
    version: 0,
  };
  revenues.push(item);
  return item;
}

function updateRevenue(id: number, data: RevenueUpsert): Revenue {
  const item = revenues.find((revenue) => revenue.id === id);
  if (!item) {
    throw new ApiException("NOT_FOUND", "营收录入不存在");
  }
  item.amount = data.amount;
  item.remark = data.remark;
  item.version += 1;
  return item;
}

function upsertMonthly(data: MonthlyExpenseUpsert): MonthlyExpense {
  const existing = monthlyExpenses.find(
    (item) =>
      item.stallId === data.stallId &&
      item.month === data.month &&
      item.itemCode === data.itemCode
  );
  if (existing) {
    existing.amount = data.amount;
    existing.remark = data.remark;
    existing.source = "MANUAL";
    return existing;
  }

  const item: MonthlyExpense = {
    stallId: data.stallId,
    month: data.month,
    itemCode: data.itemCode,
    amount: data.amount,
    remark: data.remark,
    source: "MANUAL",
    lastCalcAt: new Date().toISOString(),
  };
  monthlyExpenses.push(item);
  return item;
}

function createDaily(data: DailyExpenseUpsert): DailyExpense {
  const item: DailyExpense = {
    id: nextId(dailyExpenses),
    stallId: data.stallId,
    bizDate: data.bizDate,
    itemCode: data.itemCode,
    amount: data.amount,
    remark: data.remark,
    status: "ACTIVE",
    source: "MINIAPP",
    version: 0,
  };
  dailyExpenses.push(item);
  return item;
}

function listDaily(query: Record<string, string>) {
  const month = query.month || MONTH;
  const items = dailyExpenses
    .filter((item) => item.bizDate.startsWith(month))
    .filter((item) => !query.itemCode || item.itemCode === query.itemCode)
    .sort((a, b) => b.bizDate.localeCompare(a.bizDate));
  return { items, total: items.length };
}

function listPurchases(query: Record<string, string>) {
  const items = purchaseRequests
    .filter((item) => !query.status || item.status === query.status)
    .filter((item) => !query.month || item.needDate.startsWith(query.month))
    .sort((a, b) => b.needDate.localeCompare(a.needDate));
  return { items, total: items.length };
}

function createPurchase(data: PurchaseCreate): PurchaseRequest {
  const items = data.items.map((item) => ({
    ...item,
    estAmount:
      item.estAmount ||
      money(Number(item.quantity || 0) * Number(item.estPrice || 0)),
  }));
  const total = sum(items.map((item) => Number(item.estAmount || 0)));
  const id = nextId(purchaseRequests);

  const request: PurchaseRequest = {
    id,
    requestNo: `PR-${TODAY.replace(/-/g, "")}-${String(id).padStart(3, "0")}`,
    stallId: data.stallId,
    needDate: data.needDate,
    expectedDate: data.expectedDate,
    status: "DRAFT",
    remark: data.remark,
    totalEstAmount: money(total),
    totalActualAmount: "0.00",
    items,
    version: 0,
  };
  purchaseRequests.unshift(request);
  return request;
}

function submitPurchase(id: number): PurchaseRequest {
  const item = purchaseRequests.find((request) => request.id === id);
  if (!item) {
    throw new ApiException("NOT_FOUND", "报单不存在");
  }
  if (item.status !== "DRAFT") {
    throw new ApiException("PURCHASE_STATUS_INVALID", "当前状态不允许提交");
  }
  item.status = "SUBMITTED";
  item.version += 1;
  return item;
}

const purchaseAttachments: Array<PurchaseAttachment & { requestId: number }> = [];

function purchaseDetail(id: number): PurchaseRequest {
  const item = purchaseRequests.find((request) => request.id === id);
  if (!item) {
    throw new ApiException("NOT_FOUND", "报单不存在");
  }
  return {
    ...item,
    attachments: purchaseAttachments
      .filter((attachment) => attachment.requestId === id)
      .map(({ requestId: _requestId, ...attachment }) => attachment),
  };
}

function addPurchaseAttachment(
  id: number,
  data: { fileID: string; fileName: string; size: number }
): PurchaseAttachment {
  const request = purchaseRequests.find((item) => item.id === id);
  if (!request) {
    throw new ApiException("NOT_FOUND", "报单不存在");
  }
  const existing = purchaseAttachments.find(
    (attachment) => attachment.requestId === id && attachment.fileID === data.fileID
  );
  if (existing) {
    const { requestId: _requestId, ...attachment } = existing;
    return attachment;
  }
  if (purchaseAttachments.filter((item) => item.requestId === id).length >= 9) {
    throw new ApiException("PURCHASE_ATTACHMENT_LIMIT", "每个报单最多上传 9 个附件");
  }
  const attachment: PurchaseAttachment & { requestId: number } = {
    id: `mock-${Date.now()}-${purchaseAttachments.length}`,
    requestId: id,
    fileName: data.fileName,
    fileID: data.fileID,
    url: data.fileID,
    size: data.size,
    uploadedBy: 2,
    createdAt: new Date().toISOString(),
  };
  purchaseAttachments.push(attachment);
  const { requestId: _requestId, ...result } = attachment;
  return result;
}

function removePurchaseAttachment(id: number, attachmentId: string): boolean {
  const index = purchaseAttachments.findIndex(
    (attachment) =>
      attachment.requestId === id && attachment.id === attachmentId
  );
  if (index < 0) {
    throw new ApiException("NOT_FOUND", "附件不存在");
  }
  purchaseAttachments.splice(index, 1);
  return true;
}

function listLeaves(query: Record<string, string>) {
  const month = query.month || MONTH;
  const items = leaves
    .filter(
      (item) =>
        item.startDate.startsWith(month) || item.endDate.startsWith(month)
    )
    .filter((item) => !query.status || item.status === query.status)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
  return { items, total: items.length };
}

function createLeave(data: LeaveCreate): LeaveRecord {
  const item: LeaveRecord = {
    id: nextId(leaves),
    employeeId: data.employeeId,
    stallId: data.stallId,
    startDate: data.startDate,
    endDate: data.endDate,
    days: data.days,
    leaveType: data.leaveType,
    reason: data.reason,
    status: "ACTIVE",
    version: 0,
  };
  leaves.unshift(item);
  return item;
}

/**
 * 本地 Mock：不依赖后端即可跑通页面。
 * 通过 .env 的 VITE_USE_MOCK=true 开启。
 */
export async function mockRequest<T>(options: RequestOptions): Promise<T> {
  await delay(180);

  const [path, queryString] = options.url.split("?");
  const query = parseQuery(queryString);
  const method = options.method || "GET";
  const body = (options.data || {}) as Record<string, unknown>;

  if (method === "POST" && path === "/auth/wechat/login") {
    // 模拟 cloud 模式：首次登录自动建号并直接返回会话
    user.bound = true;
    return tokenPair() as T;
  }

  if (method === "POST" && path === "/auth/code/login") {
    if (!body.code || !/^\d{6}$/.test(String(body.code))) {
      throw new ApiException("LOGIN_CODE_INVALID", "请输入 6 位数字验证码");
    }
    user.bound = true;
    return tokenPair() as T;
  }

  if (method === "POST" && path === "/auth/web/login") {
    return tokenPair() as T;
  }

  if (method === "POST" && path === "/auth/refresh") {
    return tokenPair() as T;
  }

  if (method === "POST" && path === "/auth/logout") {
    return undefined as T;
  }

  if (method === "POST" && path === "/auth/phone/login") {
    if (!body.code) {
      throw new ApiException("PHONE_CODE_INVALID", "手机号授权码不能为空");
    }
    user.phone = "13800000000";
    user.bound = true;
    return tokenPair() as T;
  }

  if (method === "POST" && path === "/auth/phone") {
    if (!body.code) {
      throw new ApiException("PHONE_CODE_INVALID", "手机号授权码不能为空");
    }
    user.phone = "13800000000";
    return { phone: user.phone } as T;
  }

  if (method === "GET" && path === "/auth/me") {
    return me as T;
  }

  if (method === "PUT" && path === "/auth/profile") {
    const payload = body as { realName?: string; phone?: string };
    const realName = String(payload.realName || "").trim();
    if (!realName) {
      throw new ApiException("INVALID_PARAM", "姓名不能为空");
    }
    user.realName = realName;
    if (payload.phone !== undefined) {
      user.phone = String(payload.phone || "").trim() || null;
    }
    me.user = user;
    return { realName: user.realName, phone: user.phone } as T;
  }

  if (method === "GET" && path === "/dashboard/summary") {
    return dashboard() as T;
  }

  if (method === "GET" && path === "/stalls") {
    return { items: stalls, total: stalls.length } as T;
  }

  if (method === "GET" && path === "/schools") {
    return { items: schools, total: schools.length } as T;
  }

  if (method === "POST" && path === "/schools") {
    const payload = body as unknown as {
      code: string;
      name: string;
      commissionMode?: "18" | "13";
      commissionRate?: number;
    };
    if (schools.some((item) => item.code === payload.code)) {
      throw new ApiException("SCHOOL_CODE_EXISTS", "学校编码已存在");
    }
    const mode = payload.commissionMode === "13" ? "13" : "18";
    const created: School = {
      id: nextId(schools),
      code: payload.code,
      name: payload.name,
      commissionMode: mode,
      commissionRate: payload.commissionRate ?? Number(mode),
      status: "ACTIVE",
    };
    schools.push(created);
    return created as T;
  }

  if (method === "POST" && /^\/schools\/\d+$/.test(path)) {
    const id = Number(path.split("/")[2]);
    const item = schools.find((row) => row.id === id);
    if (!item) throw new ApiException("NOT_FOUND", "学校不存在");
    const payload = body as unknown as {
      name?: string;
      code?: string;
      commissionMode?: "18" | "13";
      commissionRate?: number;
      status?: string;
    };
    if (payload.name) item.name = payload.name;
    if (payload.code) item.code = payload.code;
    if (payload.commissionMode) item.commissionMode = payload.commissionMode;
    if (payload.commissionRate != null) {
      item.commissionRate = payload.commissionRate;
    }
    if (payload.status) item.status = payload.status;
    return { ...item } as T;
  }

  if (method === "POST" && path === "/stalls") {
    const payload = body as unknown as {
      schoolId: number;
      canteen: string;
      code: string;
      name: string;
      status?: "OPEN" | "CLOSED";
    };
    if (
      stalls.some(
        (item) =>
          Number(item.schoolId) === Number(payload.schoolId) &&
          item.code === payload.code
      )
    ) {
      throw new ApiException("STALL_CODE_EXISTS", "该学校下已有相同档口编码");
    }
    const school = schools.find(
      (item) => Number(item.id) === Number(payload.schoolId)
    );
    const created: Stall = {
      id: nextId(stalls),
      schoolId: payload.schoolId,
      schoolName: school?.name || null,
      canteen: payload.canteen,
      code: payload.code,
      name: payload.name,
      displayName: [school?.name, payload.canteen, payload.name]
        .filter(Boolean)
        .join("-"),
      managerUserId: null,
      managerName: null,
      status: payload.status || "OPEN",
    };
    stalls.push(created);
    return created as T;
  }

  if (method === "POST" && /^\/stalls\/\d+$/.test(path)) {
    const id = Number(path.split("/")[2]);
    const item = stalls.find((row) => row.id === id);
    if (!item) throw new ApiException("NOT_FOUND", "档口不存在");
    const payload = body as unknown as {
      canteen?: string;
      name?: string;
      code?: string;
      status?: "OPEN" | "CLOSED";
    };
    if (payload.canteen) item.canteen = payload.canteen;
    if (payload.name) item.name = payload.name;
    if (payload.code) item.code = payload.code;
    if (payload.status) item.status = payload.status;
    item.displayName = [item.schoolName, item.canteen, item.name]
      .filter(Boolean)
      .join("-");
    return { ...item } as T;
  }

  if (method === "POST" && /^\/stalls\/\d+\/manager$/.test(path)) {
    const id = Number(path.split("/")[2]);
    const item = stalls.find((row) => row.id === id);
    if (!item) throw new ApiException("NOT_FOUND", "档口不存在");
    const payload = body as unknown as { name: string; phone: string };
    item.managerName = payload.name;
    item.managerUserId = 900 + id;
    return {
      stallId: id,
      managerUserId: item.managerUserId,
      managerName: payload.name,
    } as T;
  }

  if (method === "POST" && /^\/stalls\/\d+\/manager\/clear$/.test(path)) {
    const id = Number(path.split("/")[2]);
    const item = stalls.find((row) => row.id === id);
    if (!item) throw new ApiException("NOT_FOUND", "档口不存在");
    item.managerName = null;
    item.managerUserId = null;
    return true as T;
  }

  if (method === "GET" && path === "/employees/manage") {
    return {
      items: employees.map((item) => ({
        ...item,
        phone: null,
        hireDate: TODAY,
        leaveDate: null,
        status: "ACTIVE",
        stallId: stall.id,
        stallName: stall.name,
        monthlySalary: "6000",
        employmentStartDate: TODAY,
        isManager: !!item.isManager,
        managerStallIds: item.managerStallIds || [],
      })),
      total: employees.length,
    } as T;
  }

  if (method === "POST" && path === "/employees") {
    const payload = body as unknown as {
      code: string;
      name: string;
      phone?: string;
      hireDate: string;
      stallId: number;
      monthlySalary: number;
      remark?: string;
      isManager?: boolean;
      managerStallIds?: number[];
    };
    const maxCode = employees.reduce(
      (max, item) =>
        /^\d{6}$/.test(item.code) ? Math.max(max, Number(item.code)) : max,
      0
    );
    const code = payload.code || String(maxCode + 1).padStart(6, "0");
    if (employees.some((item) => item.code === code)) {
      throw new ApiException("EMPLOYEE_CODE_EXISTS", "工号已存在");
    }
    const created: Employee & {
      isManager?: boolean;
      managerStallIds?: number[];
    } = {
      id: nextId(employees),
      code,
      name: payload.name,
      isManager: !!payload.isManager,
      managerStallIds: payload.managerStallIds || [],
    };
    employees.push(created);
    return {
      ...created,
      phone: payload.phone || null,
      hireDate: payload.hireDate,
      leaveDate: null,
      status: "ACTIVE",
      stallId: payload.stallId,
      stallName: stall.name,
      monthlySalary: String(payload.monthlySalary),
      employmentStartDate: payload.hireDate,
    } as T;
  }

  if (method === "PUT" && /^\/employees\/\d+$/.test(path)) {
    const id = Number(path.split("/")[2]);
    const item = employees.find((row) => row.id === id);
    if (!item) throw new ApiException("NOT_FOUND", "员工不存在");
    const payload = body as unknown as {
      code?: string;
      name?: string;
      phone?: string;
      monthlySalary?: number | string;
      remark?: string;
      status?: "ACTIVE" | "RESIGNED";
      leaveDate?: string;
      isManager?: boolean;
      managerStallIds?: number[];
    };
    if (payload.code && employees.some(
      (row) => row.code === payload.code && row.id !== id
    )) {
      throw new ApiException("EMPLOYEE_CODE_EXISTS", "工号已存在");
    }
    if (payload.code) item.code = payload.code;
    if (payload.name) item.name = payload.name;
    if (payload.isManager !== undefined) item.isManager = payload.isManager;
    if (payload.managerStallIds) {
      item.managerStallIds = payload.managerStallIds;
    }
    return {
      ...item,
      phone: payload.phone || null,
      hireDate: TODAY,
      leaveDate: payload.leaveDate || null,
      status: payload.status || "ACTIVE",
      remark: payload.remark || null,
      stallId: stall.id,
      stallName: stall.name,
      monthlySalary:
        payload.monthlySalary != null ? String(payload.monthlySalary) : "6000",
      employmentStartDate: TODAY,
    } as T;
  }

  if (method === "POST" && /^\/employees\/\d+\/delete$/.test(path)) {
    const id = Number(path.split("/")[2]);
    const index = employees.findIndex((item) => item.id === id);
    if (index < 0) {
      throw new ApiException("NOT_FOUND", "员工不存在");
    }
    employees.splice(index, 1);
    return true as T;
  }

  if (method === "GET" && path === "/employees") {
    return { items: employees, total: employees.length } as T;
  }

  if (method === "GET" && path === "/expense-items") {
    return EXPENSE_ITEMS as T;
  }

  if (method === "GET" && path === "/revenues") {
    return listRevenues(query) as T;
  }

  if (method === "GET" && path === "/revenues/summary") {
    return summaryRevenues(query) as T;
  }

  if (method === "POST" && path === "/revenues") {
    return createRevenue(body as unknown as RevenueUpsert) as T;
  }

  if (method === "PUT" && /^\/revenues\/\d+$/.test(path)) {
    const id = Number(path.split("/")[2]);
    return updateRevenue(id, body as unknown as RevenueUpsert) as T;
  }

  if (method === "GET" && path === "/expenses/monthly") {
    const month = query.month || MONTH;
    return { items: monthlyFor(month), total: EXPENSE_ITEMS.length } as T;
  }

  if (method === "PUT" && path === "/expenses/monthly") {
    return upsertMonthly(body as unknown as MonthlyExpenseUpsert) as T;
  }

  if (method === "GET" && path === "/expenses/daily") {
    return listDaily(query) as T;
  }

  if (method === "POST" && path === "/expenses/daily") {
    return createDaily(body as unknown as DailyExpenseUpsert) as T;
  }

  if (method === "GET" && path === "/purchase-requests") {
    return listPurchases(query) as T;
  }

  if (method === "POST" && path === "/purchase-requests") {
    return createPurchase(body as unknown as PurchaseCreate) as T;
  }

  if (method === "GET" && /^\/purchase-requests\/\d+$/.test(path)) {
    const id = Number(path.split("/")[2]);
    return purchaseDetail(id) as T;
  }

  if (method === "POST" && /^\/purchase-requests\/\d+\/attachments$/.test(path)) {
    const id = Number(path.split("/")[2]);
    return addPurchaseAttachment(
      id,
      body as unknown as { fileID: string; fileName: string; size: number }
    ) as T;
  }

  if (
    method === "POST" &&
    /^\/purchase-requests\/\d+\/attachments\/remove$/.test(path)
  ) {
    const id = Number(path.split("/")[2]);
    const payload = body as unknown as { attachmentId: string };
    return removePurchaseAttachment(id, payload.attachmentId) as T;
  }

  if (method === "POST" && /^\/purchase-requests\/\d+\/submit$/.test(path)) {
    const id = Number(path.split("/")[2]);
    return submitPurchase(id) as T;
  }

  if (method === "GET" && path === "/leaves") {
    return listLeaves(query) as T;
  }

  if (method === "POST" && path === "/leaves") {
    return createLeave(body as unknown as LeaveCreate) as T;
  }

  if (method === "GET" && path === "/reports/monthly-ledger") {
    const month = query.month || MONTH;
    return [ledger(month)] as T;
  }

  if (method === "GET" && path === "/reports/overview") {
    const month = query.month || MONTH;
    const current = ledger(month);
    return {
      month,
      total: {
        revenueTotal: current.revenueTotal,
        expenseTotal: current.expenseTotal,
        profit: current.profit,
        stallCount: 1,
      },
      schools: [
        {
          schoolId: stall.schoolId,
          schoolName: "商业大学",
          revenueTotal: current.revenueTotal,
          expenseTotal: current.expenseTotal,
          profit: current.profit,
          stalls: [
            {
              ...current,
              code: stall.code,
              name: stall.name,
              managerName: "Admin",
            },
          ],
        },
      ],
    } as T;
  }

  if (method === "GET" && path === "/health") {
    return { status: "UP", version: "mock" } as T;
  }

  throw new ApiException(
    "MOCK_NOT_FOUND",
    `Mock 未实现：${method} ${path}`
  );
}
