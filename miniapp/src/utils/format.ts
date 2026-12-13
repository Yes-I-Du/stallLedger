export function formatMoney(value: string | number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) {
    return "0.00";
  }
  const fixed = n.toFixed(2);
  const [integer, decimal] = fixed.split(".");
  return `${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${decimal}`;
}

export function formatMoneyWithSymbol(
  value: string | number | null | undefined
): string {
  return `¥${formatMoney(value)}`;
}

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function currentMonth(): string {
  return todayISO().slice(0, 7);
}

export function monthText(month: string): string {
  const [year, m] = month.split("-");
  if (!year || !m) {
    return month;
  }
  return `${year} 年 ${Number(m)} 月`;
}

export function percent(value: string | number, digits = 1): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) {
    return "0%";
  }
  return `${n.toFixed(digits)}%`;
}

export function profitTone(value: string | number): "green" | "red" {
  return Number(value) >= 0 ? "green" : "red";
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
