const EPS = 1e-9;

/** 四舍五入到分，返回 number（元） */
function toMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + EPS) * 100) / 100;
}

/** 输出两位小数字符串 */
function moneyStr(value) {
  return toMoney(value).toFixed(2);
}

function sum(values) {
  return toMoney(values.reduce((acc, v) => acc + toMoney(v), 0));
}

/** 校验金额：0 <= amount <= 9999999.99，且最多两位小数 */
function assertAmount(value, { allowZero = true } = {}) {
  const { BizError } = require('./response');
  const n = Number(value);
  if (!Number.isFinite(n)) throw new BizError(40000, '金额格式不正确');
  if (!allowZero && n <= 0) throw new BizError(40000, '金额必须大于 0');
  if (allowZero && n < 0) throw new BizError(40000, '金额不能小于 0');
  if (n > 9999999.99) throw new BizError(40000, '金额不能超过 9999999.99');
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) {
    throw new BizError(40000, '金额最多两位小数');
  }
  return toMoney(n);
}

module.exports = { toMoney, moneyStr, sum, assertAmount };
