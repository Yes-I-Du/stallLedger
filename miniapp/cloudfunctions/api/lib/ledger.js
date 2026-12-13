const { db, _, $, C } = require('./db');
const { toMoney } = require('./money');
const { computeLabor } = require('./salary');

async function upsertMonthlyExpense(stallId, month, itemCode, amount, source) {
  const col = db.collection(C.monthlyExpenses);
  const res = await col.where({ stallId, month, itemCode }).limit(1).get();
  const now = new Date();
  if (res.data[0]) {
    await col.doc(res.data[0]._id).update({
      data: { amount: toMoney(amount), source, lastCalcAt: now },
    });
  } else {
    await col.add({
      data: {
        stallId, month, itemCode, amount: toMoney(amount), source,
        remark: null, createdAt: now, lastCalcAt: now,
      },
    });
  }
}

async function resolveRate(stall, month) {
  if (!stall) return 0;
  const res = await db.collection(C.schools).where({ id: stall.schoolId }).limit(1).get();
  const school = res.data[0];
  if (!school) return 0;
  const rates = (school.commissionRates || [])
    .filter((item) => item.effectiveMonth <= month)
    .sort((a, b) => b.effectiveMonth.localeCompare(a.effectiveMonth));
  if (rates.length) return Number(rates[0].rate) || 0;
  return Number(school.commissionMode) || 0;
}

/**
 * 重算某档口某月账本，并回写 ledgers。
 * @param {number} stallId
 * @param {string} month YYYY-MM
 */
async function recalcLedger(stallId, month) {
  const stallRes = await db.collection(C.stalls).where({ id: Number(stallId) }).limit(1).get();
  const stall = stallRes.data[0];

  const agg = await db.collection(C.revenues).aggregate()
    .match({
      stallId: Number(stallId),
      status: 'ACTIVE',
      bizDate: _.gte(`${month}-01`).and(_.lte(`${month}-31`)),
    })
    .group({ _id: null, total: $.sum('$amount') })
    .end();
  const revenueTotal = agg.list.length ? toMoney(agg.list[0].total) : 0;

  const meRes = await db.collection(C.monthlyExpenses)
    .where({ stallId: Number(stallId), month }).limit(100).get();
  const expenses = {};
  meRes.data.forEach((item) => {
    expenses[item.itemCode] = toMoney(item.amount);
  });

  const ledgerRes = await db.collection(C.ledgers)
    .where({ stallId: Number(stallId), month }).limit(1).get();
  const existing = ledgerRes.data[0];
  const overridden = existing && Number(existing.commissionOverridden) === 1;

  let commissionTotal;
  let commissionRate;
  if (overridden) {
    commissionTotal = toMoney(expenses.COMMISSION || 0);
    commissionRate = existing.commissionRate == null ? null : Number(existing.commissionRate);
  } else {
    commissionRate = toMoney(await resolveRate(stall, month));
    commissionTotal = toMoney((revenueTotal * commissionRate) / 100);
    await upsertMonthlyExpense(stallId, month, 'COMMISSION', commissionTotal, 'AUTO');
  }

  const washTotal = toMoney(expenses.WASH || 0);
  const utilityTotal = toMoney(
    (expenses.WATER || 0) + (expenses.ELECTRIC || 0) + (expenses.GAS || 0)
  );
  // 人工由任职记录 + 请假自动折算，并回写 monthly_expense(LABOR, AUTO)
  const laborTotal = await computeLabor(stallId, month);
  await upsertMonthlyExpense(stallId, month, 'LABOR', laborTotal, 'AUTO');
  const purchaseTotal = toMoney(
    (expenses.PURCHASE_SCHOOL || 0) + (expenses.PURCHASE_OUT || 0)
  );
  const otherTotal = toMoney(expenses.OTHER || 0);
  const expenseTotal = toMoney(
    commissionTotal + washTotal + utilityTotal + laborTotal + purchaseTotal + otherTotal
  );
  const profit = toMoney(revenueTotal - expenseTotal);

  const now = new Date();
  const data = {
    stallId: Number(stallId),
    month,
    revenueTotal,
    commissionTotal,
    washTotal,
    utilityTotal,
    laborTotal,
    purchaseTotal,
    otherTotal,
    expenseTotal,
    profit,
    commissionRate,
    commissionOverridden: overridden ? 1 : 0,
    lastCalcAt: now,
    updatedAt: now,
  };

  if (existing) {
    await db.collection(C.ledgers).doc(existing._id).update({ data });
  } else {
    await db.collection(C.ledgers).add({
      data: { ...data, status: 'OPEN', createdAt: now, version: 0 },
    });
  }
  return data;
}

module.exports = { recalcLedger, upsertMonthlyExpense, resolveRate };
