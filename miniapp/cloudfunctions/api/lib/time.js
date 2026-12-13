const SHANGHAI_OFFSET = 8 * 60 * 60 * 1000;

function shanghaiNow() {
  return new Date(Date.now() + SHANGHAI_OFFSET);
}

/** YYYY-MM-DD（Asia/Shanghai） */
function today() {
  return shanghaiNow().toISOString().slice(0, 10);
}

/** YYYY-MM（Asia/Shanghai） */
function currentMonth() {
  return today().slice(0, 7);
}

function monthStart(month) {
  return `${month}-01`;
}

/** 下月 1 日，作为开区间上界 */
function nextMonthStart(month) {
  const [year, m] = month.split('-').map(Number);
  return new Date(Date.UTC(year, m, 1)).toISOString().slice(0, 10);
}

function parseMonth(value) {
  if (!value) return currentMonth();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    const { BizError } = require('./response');
    throw new BizError(40000, '月份格式应为 YYYY-MM');
  }
  return value;
}

module.exports = { shanghaiNow, today, currentMonth, monthStart, nextMonthStart, parseMonth };
