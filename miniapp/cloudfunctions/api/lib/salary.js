const { db, _, C } = require('./db');
const { toMoney } = require('./money');

function parseDate(value) {
  const [year, month, day] = String(value).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(value, days) {
  const date = parseDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return formatDate(date);
}

function daysInclusive(start, end) {
  return Math.round((parseDate(end) - parseDate(start)) / 86400000) + 1;
}

function monthStart(month) {
  return `${month}-01`;
}

function monthEnd(month) {
  const [year, monthNo] = month.split('-').map(Number);
  return formatDate(new Date(Date.UTC(year, monthNo, 0)));
}

function daysInMonth(month) {
  return Number(monthEnd(month).slice(8, 10));
}

/**
 * 计算某档口某月的人工支出。
 * 按任职（薪资段）与当月交集折算：日工资 = S / 当月自然天数；
 * 工资 = 日工资 × 在岗天数 - 日工资 × 请假天数，按段四舍五入后求和。
 *
 * @param {number} stallId
 * @param {string} month YYYY-MM
 * @returns {Promise<number>} 元，两位小数
 */
async function computeLabor(stallId, month) {
  const start = monthStart(month);
  const end = monthEnd(month);
  const monthDays = daysInMonth(month);

  const employmentRes = await db.collection(C.employments)
    .where({ stallId: Number(stallId) })
    .limit(1000)
    .get();
  const segments = employmentRes.data.filter(
    (item) => item.startDate && item.startDate <= end &&
      (!item.endDate || item.endDate >= start)
  );
  if (!segments.length) return 0;

  const employeeIds = [...new Set(segments.map((item) => Number(item.employeeId)))];
  const leaveRes = await db.collection(C.leaves)
    .where({
      stallId: Number(stallId),
      status: 'ACTIVE',
      employeeId: _.in(employeeIds),
      startDate: _.lte(end),
      endDate: _.gte(start),
    })
    .limit(1000)
    .get();
  const leaves = leaveRes.data || [];

  let total = 0;
  for (const segment of segments) {
    const segmentStart = segment.startDate > start ? segment.startDate : start;
    const segmentEnd = segment.endDate && segment.endDate < end
      ? segment.endDate
      : end;
    if (segmentEnd < segmentStart) continue;

    const employedDays = daysInclusive(segmentStart, segmentEnd);
    const salary = Number(segment.monthlySalary) || 0;

    let leaveDays = 0;
    for (const leave of leaves) {
      if (Number(leave.employeeId) !== Number(segment.employeeId)) continue;
      const leaveStart = leave.startDate > segmentStart ? leave.startDate : segmentStart;
      const leaveEnd = leave.endDate < segmentEnd ? leave.endDate : segmentEnd;
      if (leaveEnd < leaveStart) continue;

      const overlapDays = daysInclusive(leaveStart, leaveEnd);
      const totalCalendarDays = daysInclusive(leave.startDate, leave.endDate);
      const statedDays = Number(leave.days);
      const effectiveDays = Number.isFinite(statedDays) && statedDays >= 0
        ? (totalCalendarDays > 0 ? statedDays * overlapDays / totalCalendarDays : 0)
        : overlapDays;
      leaveDays += effectiveDays;
    }
    if (leaveDays > employedDays) leaveDays = employedDays;

    const dailySalary = monthDays > 0 ? salary / monthDays : 0;
    const gross = toMoney(dailySalary * employedDays);
    const deduction = toMoney(dailySalary * leaveDays);
    total += toMoney(Math.max(0, gross - deduction));
  }

  return toMoney(total);
}

module.exports = { computeLabor, addDays, monthStart, monthEnd, daysInMonth };
