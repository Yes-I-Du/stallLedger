import type {
  ExpenseItem,
  LeaveType,
  PurchaseStatus,
  Role,
  TagTone,
} from "@/types/api";

export const EXPENSE_ITEMS: ExpenseItem[] = [
  {
    code: "COMMISSION",
    name: "抽点",
    calcType: "AUTO_COMMISSION",
    granularity: "MONTH",
    enabledDefault: true,
    sortOrder: 10,
  },
  {
    code: "WASH",
    name: "洗消",
    calcType: "MANUAL",
    granularity: "MONTH",
    enabledDefault: true,
    sortOrder: 20,
  },
  {
    code: "WATER",
    name: "水费",
    calcType: "MANUAL",
    granularity: "MONTH",
    enabledDefault: true,
    sortOrder: 30,
  },
  {
    code: "ELECTRIC",
    name: "电费",
    calcType: "MANUAL",
    granularity: "MONTH",
    enabledDefault: true,
    sortOrder: 40,
  },
  {
    code: "GAS",
    name: "燃气费",
    calcType: "MANUAL",
    granularity: "MONTH",
    enabledDefault: true,
    sortOrder: 50,
  },
  {
    code: "LABOR",
    name: "人工",
    calcType: "AUTO_LABOR",
    granularity: "MONTH",
    enabledDefault: true,
    sortOrder: 60,
  },
  {
    code: "PURCHASE_SCHOOL",
    name: "学校进货",
    calcType: "MANUAL",
    granularity: "DAY",
    enabledDefault: true,
    sortOrder: 70,
  },
  {
    code: "PURCHASE_OUT",
    name: "学校外进货",
    calcType: "MANUAL",
    granularity: "DAY",
    enabledDefault: true,
    sortOrder: 80,
  },
  {
    code: "OTHER",
    name: "其他",
    calcType: "MANUAL",
    granularity: "DAY",
    enabledDefault: true,
    sortOrder: 90,
  },
];

export const EXPENSE_NAMES: Record<string, string> = EXPENSE_ITEMS.reduce(
  (acc, item) => {
    acc[item.code] = item.name;
    return acc;
  },
  {} as Record<string, string>
);

export const ROLE_LABELS: Record<Role, string> = {
  OPERATOR: "档口负责人",
  ADMIN: "主管",
  SUPER_ADMIN: "管理员",
};

export const PURCHASE_STATUS_LABELS: Record<PurchaseStatus, string> = {
  DRAFT: "草稿",
  SUBMITTED: "已提交",
  CONFIRMED: "学校已确认",
  PURCHASED: "已采购",
  POSTED: "已计入",
  CANCELLED: "已取消",
};

export const PURCHASE_STATUS_TONES: Record<PurchaseStatus, TagTone> = {
  DRAFT: "gray",
  SUBMITTED: "blue",
  CONFIRMED: "blue",
  PURCHASED: "orange",
  POSTED: "green",
  CANCELLED: "gray",
};

export const LEAVE_TYPE_LABELS: Record<LeaveType, string> = {
  PERSONAL: "事假",
  SICK: "病假",
  OTHER: "其他",
};

export const LEDGER_STATUS_LABELS: Record<string, string> = {
  OPEN: "未锁定",
  LOCKED: "已锁定",
  UNLOCKED: "已解锁",
};

export const LEDGER_STATUS_TONES: Record<string, TagTone> = {
  OPEN: "gray",
  LOCKED: "orange",
  UNLOCKED: "blue",
};
