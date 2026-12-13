const { db, _, $, C } = require('../lib/db');
const { BizError } = require('../lib/response');
const {
  requireUser, isSuperAdmin, accessibleStallIds,
  assertReadable, assertWritable, assertVersion,
} = require('../lib/auth');
const { resolveStalls } = require('../lib/scope');
const { recalcLedger, upsertMonthlyExpense } = require('../lib/ledger');
const { nextId } = require('../lib/id');
const { writeHistory } = require('../lib/audit');
const { assertAmount, moneyStr, toMoney } = require('../lib/money');
const { today, currentMonth, parseMonth } = require('../lib/time');

const STATUS_ACTIVE = 'ACTIVE';
const STATUS_VOID = 'VOID';
const ITEM_OTHER = 'OTHER';
const UTILITY_ITEMS = ['WATER', 'ELECTRIC', 'GAS'];

function toMonthlyVO(doc) {
  return {
    stallId: doc.stallId,
    month: doc.month,
    itemCode: doc.itemCode,
    amount: moneyStr(doc.amount),
    remark: doc.remark || null,
    source: doc.source,
    lastCalcAt: doc.lastCalcAt || null,
  };
}

function toDailyVO(doc) {
  return {
    id: doc.id,
    stallId: doc.stallId,
    bizDate: doc.bizDate,
    itemCode: doc.itemCode,
    amount: moneyStr(doc.amount),
    remark: doc.remark || null,
    purchaseRequestId: doc.purchaseRequestId || null,
    status: doc.status,
    source: doc.source,
    version: Number(doc.version) || 0,
    createdAt: doc.createdAt,
  };
}

async function allItems() {
  const res = await db.collection(C.expenseItems).orderBy('sortOrder', 'asc').limit(100).get();
  return res.data;
}

async function requireItem(code) {
  const res = await db.collection(C.expenseItems).doc(String(code)).get().catch(() => null);
  if (!res || !res.data) throw new BizError(40000, '支出项不存在');
  return res.data;
}

async function getDaily(id) {
  const res = await db.collection(C.expenseDailies).where({ id: Number(id) }).limit(1).get();
  return res.data[0] || null;
}

function monthEnd(month) {
  return `${month}-31`;
}

function defaultSource(item) {
  if (item.calcType === 'AUTO_COMMISSION' || item.calcType === 'AUTO_LABOR') return 'AUTO';
  return item.granularity === 'DAY' ? 'AGGREGATE' : 'MANUAL';
}

async function listMonthly(event) {
  const user = await requireUser();
  const q = event.query || {};
  if (!q.stallId) throw new BizError(40000, '档口不能为空');
  assertReadable(user, q.stallId);
  const month = parseMonth(q.month);

  const existingRes = await db.collection(C.monthlyExpenses)
    .where({ stallId: Number(q.stallId), month }).limit(100).get();
  const existing = {};
  existingRes.data.forEach((item) => { existing[item.itemCode] = item; });

  const items = (await allItems()).map((item) => {
    const doc = existing[item.code];
    if (doc) return toMonthlyVO(doc);
    return {
      stallId: Number(q.stallId),
      month,
      itemCode: item.code,
      amount: '0.00',
      remark: null,
      source: defaultSource(item),
      lastCalcAt: null,
    };
  });
  return { items, total: items.length };
}

async function upsertMonthly(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const stalls = await resolveStalls(user, p.stallId);
  const stall = stalls[0];
  const item = await requireItem(p.itemCode);
  if (item.calcType !== 'MANUAL' || item.granularity !== 'MONTH') {
    throw new BizError(40000, '该支出项不支持按月手工录入');
  }
  if (UTILITY_ITEMS.includes(item.code)) {
    const schoolRes = await db.collection(C.schools).where({ id: stall.schoolId }).limit(1).get();
    const school = schoolRes.data[0];
    if (school && String(school.commissionMode) === '18') {
      throw new BizError(40000, '18 大包模式下水费、电费、燃气费包含在抽点中，不能录入');
    }
  }
  const month = parseMonth(p.month);
  await assertWritable(user, stall.id, month, p.reason);
  const amount = assertAmount(p.amount);

  const col = db.collection(C.monthlyExpenses);
  const res = await col.where({ stallId: stall.id, month, itemCode: item.code }).limit(1).get();
  const existing = res.data[0];
  const now = new Date();
  if (existing) {
    await col.doc(existing._id).update({
      data: {
        amount: toMoney(amount),
        remark: p.remark || null,
        source: 'MANUAL',
        updatedBy: user.id,
        lastCalcAt: now,
        updatedAt: now,
      },
    });
  } else {
    await col.add({
      data: {
        stallId: stall.id, month, itemCode: item.code,
        amount: toMoney(amount), remark: p.remark || null, source: 'MANUAL',
        createdBy: user.id, createdAt: now, lastCalcAt: now, updatedAt: now,
      },
    });
  }

  const old = existing ? moneyStr(existing.amount) : null;
  await writeHistory({
    entityType: 'MONTHLY_EXPENSE', entityId: existing ? existing.id || null : null,
    stallId: stall.id, month, field: 'amount', oldValue: old,
    newValue: amount.toFixed(2), reason: p.reason || null,
    operatorId: user.id, source: 'MINIAPP',
  });
  await recalcLedger(stall.id, month);
  return {
    stallId: stall.id,
    month,
    itemCode: item.code,
    amount: moneyStr(amount),
    remark: p.remark || null,
    source: 'MANUAL',
    lastCalcAt: now,
  };
}

async function listDaily(event) {
  const user = await requireUser();
  const q = event.query || {};
  const page = Math.max(1, Number(q.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(q.pageSize) || 50));
  const condition = {};
  if (q.stallId) {
    assertReadable(user, q.stallId);
    condition.stallId = Number(q.stallId);
  } else if (!isSuperAdmin(user)) {
    const ids = accessibleStallIds(user);
    if (!ids.length) return { items: [], total: 0, page, pageSize };
    condition.stallId = _.in(ids);
  }
  if (q.month) {
    const month = parseMonth(q.month);
    condition.bizDate = _.gte(`${month}-01`).and(_.lte(monthEnd(month)));
  } else if (q.dateFrom || q.dateTo) {
    let date = null;
    if (q.dateFrom) date = _.gte(q.dateFrom);
    if (q.dateTo) date = date ? date.and(_.lte(q.dateTo)) : _.lte(q.dateTo);
    condition.bizDate = date;
  } else {
    const month = currentMonth();
    condition.bizDate = _.gte(`${month}-01`).and(_.lte(monthEnd(month)));
  }
  if (q.itemCode) condition.itemCode = q.itemCode;
  if (q.status) condition.status = q.status;

  const col = db.collection(C.expenseDailies);
  const countRes = await col.where(condition).count();
  const listRes = await col.where(condition)
    .orderBy('bizDate', 'desc').orderBy('id', 'desc')
    .skip((page - 1) * pageSize).limit(pageSize).get();
  return { items: listRes.data.map(toDailyVO), total: countRes.total, page, pageSize };
}

async function createDaily(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const stalls = await resolveStalls(user, p.stallId);
  const stall = stalls[0];
  const item = await requireItem(p.itemCode);
  if (item.granularity !== 'DAY') throw new BizError(40000, '该支出项只能按月录入');
  const bizDate = String(p.bizDate || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bizDate)) throw new BizError(40000, '日期格式应为 YYYY-MM-DD');
  if (bizDate > today()) throw new BizError(40000, '不允许录入未来日期');
  const month = bizDate.slice(0, 7);
  await assertWritable(user, stall.id, month, p.reason);
  if (item.code === ITEM_OTHER && !(p.remark && String(p.remark).trim())) {
    throw new BizError(40000, '其他支出必须填写备注');
  }
  const amount = assertAmount(p.amount, { allowZero: false });

  const id = await nextId('expense');
  const now = new Date();
  const doc = {
    id, stallId: stall.id, bizDate, itemCode: item.code,
    amount: toMoney(amount), remark: p.remark || null,
    purchaseRequestId: null, status: STATUS_ACTIVE, source: p.source || 'MINIAPP',
    version: 0, createdBy: user.id, updatedBy: user.id, createdAt: now, updatedAt: now,
  };
  await db.collection(C.expenseDailies).add({ data: doc });
  await writeHistory({
    entityType: 'EXPENSE_DAILY', entityId: id, stallId: stall.id, month,
    field: 'amount', oldValue: null, newValue: amount.toFixed(2),
    reason: p.reason || null, operatorId: user.id, source: doc.source,
  });
  await syncDailyAggregate(stall.id, month, item.code);
  return toDailyVO(doc);
}

async function updateDaily(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const existing = await getDaily(p.id);
  if (!existing) throw new BizError(40400, '日支出不存在');
  if (existing.status === STATUS_VOID) throw new BizError(40000, '已作废的支出不能修改');
  const month = existing.bizDate.slice(0, 7);
  await assertWritable(user, existing.stallId, month, p.reason);
  assertVersion(existing.version, p.version);
  if (existing.itemCode === ITEM_OTHER && !(p.remark && String(p.remark).trim())) {
    throw new BizError(40000, '其他支出必须填写备注');
  }
  const amount = assertAmount(p.amount, { allowZero: false });

  const res = await db.collection(C.expenseDailies)
    .where({ id: Number(p.id), version: Number(p.version) })
    .update({
      data: {
        amount: toMoney(amount), remark: p.remark || null,
        version: _.inc(1), updatedBy: user.id, updatedAt: new Date(),
      },
    });
  if (!res.stats || res.stats.updated === 0) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }
  await writeHistory({
    entityType: 'EXPENSE_DAILY', entityId: existing.id, stallId: existing.stallId, month,
    field: 'amount', oldValue: moneyStr(existing.amount), newValue: amount.toFixed(2),
    reason: p.reason || null, operatorId: user.id, source: existing.source,
  });
  await syncDailyAggregate(existing.stallId, month, existing.itemCode);
  return toDailyVO(await getDaily(p.id));
}

async function voidDaily(event) {
  const user = await requireUser();
  const p = event.payload || {};
  if (!p.reason || !String(p.reason).trim()) throw new BizError(40000, '作废原因不能为空');
  const existing = await getDaily(p.id);
  if (!existing) throw new BizError(40400, '日支出不存在');
  if (existing.status === STATUS_VOID) throw new BizError(40000, '该支出已作废');
  const month = existing.bizDate.slice(0, 7);
  await assertWritable(user, existing.stallId, month, p.reason);
  assertVersion(existing.version, p.version);

  const res = await db.collection(C.expenseDailies)
    .where({ id: Number(p.id), version: Number(p.version) })
    .update({ data: { status: STATUS_VOID, version: _.inc(1), updatedBy: user.id, updatedAt: new Date() } });
  if (!res.stats || res.stats.updated === 0) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }
  await writeHistory({
    entityType: 'EXPENSE_DAILY', entityId: existing.id, stallId: existing.stallId, month,
    field: 'status', oldValue: STATUS_ACTIVE, newValue: STATUS_VOID,
    reason: p.reason, operatorId: user.id, source: existing.source,
  });
  await syncDailyAggregate(existing.stallId, month, existing.itemCode);
  return toDailyVO(await getDaily(p.id));
}

async function syncDailyAggregate(stallId, month, itemCode) {
  const agg = await db.collection(C.expenseDailies).aggregate()
    .match({
      stallId: Number(stallId), itemCode, status: STATUS_ACTIVE,
      bizDate: _.gte(`${month}-01`).and(_.lte(monthEnd(month))),
    })
    .group({ _id: null, total: $.sum('$amount') })
    .end();
  const total = agg.list.length ? toMoney(agg.list[0].total) : 0;
  await upsertMonthlyExpense(stallId, month, itemCode, total, 'AGGREGATE');
  await recalcLedger(stallId, month);
}

module.exports = {
  'expense.listMonthly': listMonthly,
  'expense.upsertMonthly': upsertMonthly,
  'expense.listDaily': listDaily,
  'expense.createDaily': createDaily,
  'expense.updateDaily': updateDaily,
  'expense.voidDaily': voidDaily,
  syncDailyAggregate,
};
