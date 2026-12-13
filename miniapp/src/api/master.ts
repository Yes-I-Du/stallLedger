import { request } from "./request";
import type {
  Employee,
  EmployeeCreate,
  EmployeeDetail,
  EmployeeUpdate,
  ExpenseItem,
  School,
  SchoolCreate,
  SchoolUpdate,
  Stall,
  StallCreate,
  StallManagerAssign,
} from "@/types/api";

export const masterApi = {
  stalls() {
    return request<{ items: Stall[]; total?: number }>({
      url: "/stalls?mine=true",
    });
  },

  schools() {
    return request<{ items: School[]; total: number }>({
      url: "/schools",
    });
  },

  createSchool(data: SchoolCreate) {
    return request<School>({
      url: "/schools",
      method: "POST",
      data,
    });
  },

  updateSchool(id: number, data: SchoolUpdate) {
    return request<School>({
      url: `/schools/${id}`,
      method: "POST",
      data: { id, ...data },
    });
  },

  createStall(data: StallCreate) {
    return request<Stall>({
      url: "/stalls",
      method: "POST",
      data,
    });
  },

  updateStall(
    id: number,
    data: {
      canteen?: string;
      name?: string;
      code?: string;
      status?: "OPEN" | "CLOSED";
    }
  ) {
    return request<Stall>({
      url: `/stalls/${id}`,
      method: "POST",
      data: { id, ...data },
    });
  },

  assignStallManager(data: StallManagerAssign) {
    return request<{
      stallId: number;
      managerUserId: number;
      managerName: string;
      loginCode?: string | null;
    }>({
      url: `/stalls/${data.stallId}/manager`,
      method: "POST",
      data,
    });
  },

  clearStallManager(stallId: number) {
    return request<boolean>({
      url: `/stalls/${stallId}/manager/clear`,
      method: "POST",
      data: { stallId },
    });
  },

  employees() {
    return request<{ items: Employee[]; total?: number }>({
      url: "/employees",
    });
  },

  manageEmployees() {
    return request<{ items: EmployeeDetail[]; total: number }>({
      url: "/employees/manage",
    });
  },

  createEmployee(data: EmployeeCreate) {
    return request<EmployeeDetail>({
      url: "/employees",
      method: "POST",
      data,
    });
  },

  updateEmployee(id: number, data: EmployeeUpdate) {
    return request<EmployeeDetail>({
      url: `/employees/${id}`,
      method: "PUT",
      data,
    });
  },

  deleteEmployee(id: number) {
    return request<boolean>({
      url: `/employees/${id}/delete`,
      method: "POST",
    });
  },

  expenseItems() {
    return request<ExpenseItem[]>({ url: "/expense-items" });
  },
};
