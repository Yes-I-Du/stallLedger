/**
 * 学校在指定月份生效的抽点比例。
 * 优先取 effectiveMonth <= month 的最新一条；没有则取最早的一条（未来生效），
 * 最后兜底使用 commissionMode（18/13）。
 */
function commissionRateOf(school, month) {
  if (!school) return 0;
  const rates = Array.isArray(school.commissionRates)
    ? school.commissionRates
    : [];
  const applicable = rates
    .filter((item) => String(item.effectiveMonth) <= String(month))
    .sort((a, b) =>
      String(b.effectiveMonth).localeCompare(String(a.effectiveMonth)))[0];
  if (applicable) return Number(applicable.rate) || 0;

  const earliest = [...rates].sort((a, b) =>
    String(a.effectiveMonth).localeCompare(String(b.effectiveMonth)))[0];
  if (earliest) return Number(earliest.rate) || 0;

  return Number(school.commissionMode) || 0;
}

module.exports = { commissionRateOf };
