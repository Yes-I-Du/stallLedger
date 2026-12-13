const { db, _, C } = require('../lib/db');
const { requireUser } = require('../lib/auth');
const { resolveStalls } = require('../lib/scope');
const { moneyStr, toMoney } = require('../lib/money');
const { today, currentMonth, parseMonth } = require('../lib/time');

function countMissing(month, recorded) {
  const current = currentMonth();
  if (month > current) return 0;
  const [year, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const limitDay = month === current ? Number(today().slice(8, 10)) : daysInMonth;
  let missing = 0;
  for (let day = 1; day <= limitDay; day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    if (!recorded.has(date)) missing++;
  }
  return missing;
}

async function countPending(stallIds) {
  const condition = { status: _.in(['SUBMITTED', 'CONFIRMED', 'PURCHASED']) };
  if (stallIds) {
    if (!stallIds.length) return 0;
    condition.stallId = _.in(stallIds);
  }
  const res = await db.collection(C.purchaseRequests).where(condition).count();
  return res.total;
}

async function summary(event) {
  const user = await requireUser();
  const q = event.query || {};
  const month = parseMonth(q.month);
  const stalls = await resolveStalls(user, q.stallId);
  const stallIds = stalls.map((s) => s.id);

  let revenueTotal = 0;
  let expenseTotal = 0;
  let todayRevenue = 0;
  let todayEntered = false;
  let lockedStalls = 0;
  let missingRevenues = 0;
  const current = currentMonth();
  const todayStr = today();

  for (const stall of stalls) {
    const revRes = await db.collection(C.revenues).where({
      stallId: stall.id,
      status: 'ACTIVE',
      bizDate: _.gte(`${month}-01`).and(_.lte(`${month}-31`)),
    }).limit(1000).get();
    revenueTotal += revRes.data.reduce((acc, item) => acc + Number(item.amount || 0), 0);

    const ledgerRes = await db.collection(C.ledgers)
      .where({ stallId: stall.id, month }).limit(1).get();
    const ledger = ledgerRes.data[0];
    if (ledger) {
      expenseTotal += Number(ledger.expenseTotal || 0);
      if (ledger.status && ledger.status !== 'OPEN') lockedStalls++;
    } else {
      const meRes = await db.collection(C.monthlyExpenses)
        .where({ stallId: stall.id, month }).limit(100).get();
      expenseTotal += meRes.data.reduce((acc, item) => acc + Number(item.amount || 0), 0);
    }

    if (month === current) {
      const todayRes = await db.collection(C.revenues)
        .where({ stallId: stall.id, bizDate: todayStr, status: 'ACTIVE' }).limit(1).get();
      const row = todayRes.data[0];
      if (row) {
        todayEntered = true;
        todayRevenue += Number(row.amount || 0);
      }
    }

    const dates = new Set(revRes.data.map((item) => item.bizDate));
    missingRevenues += countMissing(month, dates);
  }

  const pending = await countPending(stallIds);
  const todos = [];
  if (month === current && !todayEntered) {
    todos.push({ id: 'missing', title: '今日营收未录', desc: '去录入今天的营收', tone: 'orange', action: 'revenue' });
  } else if (missingRevenues > 0) {
    todos.push({
      id: 'missing', title: `有 ${missingRevenues} 天营收未录`,
      desc: '查看缺录日期', tone: 'orange', action: 'revenue',
    });
  }
  if (pending > 0) {
    todos.push({
      id: 'purchase', title: `有 ${pending} 张报单待处理`,
      desc: '学校确认 / 回填 / 计入', tone: 'blue', action: 'purchase',
    });
  }
  if (lockedStalls > 0) {
    todos.push({
      id: 'lock', title: `有 ${lockedStalls} 个档口已锁定`,
      desc: '已锁定月份仅超管可更正', tone: 'gray', action: 'report',
    });
  }

  return {
    month,
    scope: q.stallId ? 'STALL' : 'ALL',
    stallId: q.stallId ? Number(q.stallId) : null,
    revenueTotal: moneyStr(revenueTotal),
    expenseTotal: moneyStr(expenseTotal),
    profit: moneyStr(toMoney(revenueTotal - expenseTotal)),
    totalStalls: stalls.length,
    lockedStalls,
    pendingPurchaseRequests: pending,
    missingRevenues,
    todayRevenue: moneyStr(todayRevenue),
    todayEntered,
    todos,
  };
}

module.exports = {
  'dashboard.summary': summary,
};
