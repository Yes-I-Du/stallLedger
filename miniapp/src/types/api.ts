export type Role = "OPERATOR" | "ADMIN" | "SUPER_ADMIN";

export type ExpenseCalcType = "AUTO_COMMISSION" | "AUTO_LABOR" | "MANUAL";
export type ExpenseGranularity = "MONTH" | "DAY";
export type PurchaseStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "CONFIRMED"
  | "PURCHASED"
  | "POSTED"
  | "CANCELLED";
export type LeaveStatus = "ACTIVE" | "CANCELLED";
export type LeaveType = "PERSONAL" | "SICK" | "OTHER";
export type LedgerStatus = "OPEN" | "LOCKED" | "UNLOCKED";
export type TagTone = "green" | "orange" | "blue" | "gray" | "red";

export interface PageResult<T> {
  items: T[];
  total: number;
  page?: number;
  pageSize?: number;
}

export interface TokenPair {
  needCode?: false;
  accessToken: string;
  refreshToken: string;
  tokenName?: string;
  expiresIn: number;
  userId?: number;
  realName?: string;
  role?: string;
}

export interface CodeRequired {
  needCode: true;
  message?: string;
}

export type WechatLoginResult = TokenPair | CodeRequired;

export interface User {
  id: number;
  username: string;
  realName: string;
  phone?: string | null;
  role: Role;
  status: "ACTIVE" | "DISABLED";
  bound: boolean;
  stallIds: number[];
}

export interface Stall {
  id: number;
  schoolId: number;
  code: string;
  name: string;
  schoolName?: string | null;
  canteen?: string | null;
  displayName?: string | null;
  managerUserId?: number | null;
  managerName?: string | null;
  status: "OPEN" | "CLOSED";
  commissionMode?: "18" | "13";
  commissionRate?: number | null;
}

export interface School {
  id: number;
  code: string;
  name: string;
  commissionMode?: "18" | "13" | null;
  commissionRate?: number | null;
  commissionEffectiveMonth?: string | null;
  status?: string;
}

export interface SchoolCreate {
  code: string;
  name: string;
  commissionMode: "18" | "13";
  commissionRate?: number;
}

export interface SchoolUpdate {
  name?: string;
  code?: string;
  commissionMode?: "18" | "13";
  commissionRate?: number;
  effectiveMonth?: string;
  status?: "ACTIVE" | "INACTIVE";
}

export interface StallCreate {
  schoolId: number;
  canteen: string;
  code: string;
  name: string;
  status?: "OPEN" | "CLOSED";
}

export interface StallManagerAssign {
  stallId: number;
  name: string;
  phone: string;
}

export interface Me {
  user: User;
  stalls: Stall[];
  permissions: string[];
}

export interface Revenue {
  id: number;
  stallId: number;
  bizDate: string;
  amount: string;
  remark?: string | null;
  status: "ACTIVE" | "VOID";
  source: "MINIAPP" | "WEB" | "IMPORT";
  version: number;
}

export interface RevenueUpsert {
  stallId: number;
  bizDate: string;
  amount: string;
  remark?: string;
  version?: number;
}

/** 月度营收汇总：月合计 + 已录/缺录天数（日维度基于日营收记录） */
export interface RevenueSummary {
  stallId: number;
  stallName: string;
  month: string;
  revenueTotal: string;
  recordedDays: number;
  missingDays: number;
}

export interface ExpenseItem {
  code: string;
  name: string;
  calcType: ExpenseCalcType;
  granularity: ExpenseGranularity;
  enabledDefault: boolean;
  sortOrder: number;
}

export interface MonthlyExpense {
  stallId: number;
  month: string;
  itemCode: string;
  amount: string;
  remark?: string | null;
  source: "MANUAL" | "AUTO" | "AGGREGATE" | "IMPORT";
  lastCalcAt?: string | null;
}

export interface MonthlyExpenseUpsert {
  stallId: number;
  month: string;
  itemCode: string;
  amount: string;
  remark?: string;
}

export interface DailyExpense {
  id: number;
  stallId: number;
  bizDate: string;
  itemCode: string;
  amount: string;
  remark?: string | null;
  purchaseRequestId?: number | null;
  status: "ACTIVE" | "VOID";
  source: "MINIAPP" | "WEB" | "IMPORT";
  version: number;
}

export interface DailyExpenseUpsert {
  stallId: number;
  bizDate: string;
  itemCode: string;
  amount: string;
  remark?: string;
  version?: number;
}

export interface PurchaseItem {
  id?: number;
  name: string;
  spec?: string;
  quantity: string;
  unit: string;
  estPrice?: string;
  estAmount?: string;
  actualPrice?: string;
  actualAmount?: string;
  remark?: string;
}

export interface PurchaseAttachment {
  id: string;
  fileName: string;
  fileID: string;
  url?: string;
  size: number;
  uploadedBy?: number;
  createdAt?: string;
}

export interface PurchaseRequest {
  id: number;
  requestNo: string;
  stallId: number;
  needDate: string;
  expectedDate?: string | null;
  status: PurchaseStatus;
  remark?: string | null;
  totalEstAmount: string;
  totalActualAmount: string;
  items?: PurchaseItem[];
  attachments?: PurchaseAttachment[];
  version: number;
}

export interface PurchaseCreate {
  stallId: number;
  needDate: string;
  expectedDate?: string;
  remark?: string;
  items: PurchaseItem[];
}

export interface LeaveRecord {
  id: number;
  employeeId: number;
  stallId: number;
  startDate: string;
  endDate: string;
  days: number;
  leaveType: LeaveType;
  reason: string;
  status: LeaveStatus;
  version: number;
}

export interface LeaveCreate {
  employeeId: number;
  stallId: number;
  startDate: string;
  endDate: string;
  days: number;
  leaveType: LeaveType;
  reason: string;
}

export interface Ledger {
  stallId: number;
  month: string;
  revenueTotal: string;
  commissionTotal: string;
  washTotal: string;
  utilityTotal: string;
  laborTotal: string;
  purchaseTotal: string;
  otherTotal: string;
  expenseTotal: string;
  profit: string;
  status: LedgerStatus;
  commissionRate?: string | null;
  commissionOverridden?: boolean;
}

export interface ReportStallSummary extends Ledger {
  code: string;
  name: string;
  canteen?: string | null;
  displayName?: string | null;
  managerName?: string | null;
}

export interface ReportSchoolSummary {
  schoolId: number;
  schoolName: string;
  revenueTotal: string;
  expenseTotal: string;
  profit: string;
  stalls: ReportStallSummary[];
}

export interface ReportOverview {
  month: string;
  total: {
    revenueTotal: string;
    expenseTotal: string;
    profit: string;
    stallCount: number;
  };
  schools: ReportSchoolSummary[];
}

export interface TodoItem {
  id: string;
  title: string;
  desc: string;
  tone: TagTone;
  action?: string;
}

export interface DashboardSummary {
  month: string;
  scope?: "STALL" | "ALL";
  stallId?: number | null;
  revenueTotal: string;
  expenseTotal: string;
  profit: string;
  totalStalls: number;
  lockedStalls: number;
  pendingPurchaseRequests: number;
  missingRevenues: number;
  todayRevenue?: string;
  todayEntered?: boolean;
  todos?: TodoItem[];
}

export interface Employee {
  id: number;
  code: string;
  name: string;
}

export interface EmployeeDetail {
  id: number;
  code: string;
  name: string;
  phone?: string | null;
  hireDate?: string | null;
  leaveDate?: string | null;
  status: string;
  remark?: string | null;
  stallId?: number | null;
  stallName?: string | null;
  monthlySalary?: string | null;
  employmentStartDate?: string | null;
  isManager?: boolean;
  managerStallIds?: number[];
  userId?: number | null;
  loginCode?: string | null;
  accountBound?: boolean;
}

export interface EmployeeCreate {
  /** 兼容旧字段；当前由后端自动生成 6 位工号，前端不再传 */
  code?: string;
  name: string;
  phone?: string;
  hireDate: string;
  stallId: number;
  monthlySalary: number | string;
  remark?: string;
  isManager?: boolean;
  managerStallIds?: number[];
}

export interface EmployeeUpdate {
  code?: string;
  name?: string;
  phone?: string;
  monthlySalary?: number | string;
  /** 调薪生效日期；工资有变化时使用 */
  salaryEffectiveDate?: string;
  remark?: string;
  status?: "ACTIVE" | "RESIGNED";
  /** 离职日期，status=RESIGNED 时必填 */
  leaveDate?: string;
  isManager?: boolean;
  managerStallIds?: number[];
  reason?: string;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  requestId?: string;
}
