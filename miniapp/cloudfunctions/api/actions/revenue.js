const { db, _, C } = require('../lib/db');
const { BizError } = require('../lib/response');
const {
  requireUser, isSuperAdmin, isAdminOrSuperAdmin, accessibleStallIds,
  assertReadable, assertWritable, assertVersion,
} = require('../lib/auth');
const { resolveStalls } = require('../lib/scope');
const { recalcLedger } = require('../lib/ledger');
const { nextId } = require('../lib/id');
const { writeHistory } = require('../lib/audit');
const { assertAmount, moneyStr, toMoney } = require('../lib/money');
const { today, currentMonth, parseMonth } = require('../lib/time');

function toVO(doc) {
  return {
    id: doc.id,
    stallId: doc.stallId,
    bizDate: doc.bizDate,
    amount: moneyStr(doc.amount),
    remark: doc.remark || null,
    status: doc.status,
    source: doc.source,
    version: Number(doc.version) || 0,
    createdBy: doc.createdBy,
    createdAt: doc.createdAt,
  };
}

async function getById(id) {
  const res = await db.collection(C.revenues).where({ id: Number(id) }).limit(1).get();
  return res.data[0] || null;
}

function monthEnd(month) {
  return `${month}-31`;
}

async function list(event) {
  const user = await requireUser();
  const q = event.query || {};
  const page = Math.max(1, Number(q.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(q.pageSize) || 50));
  const status = q.status || '';
  if (status && !['ACTIVE', 'VOID'].includes(status)) {
    throw new BizError(40000, '状态只能是 ACTIVE 或 VOID');
  }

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
  if (status) condition.status = status;

  const col = db.collection(C.revenues);
  const countRes = await col.where(condition).count();
  const listRes = await col.where(condition)
    .orderBy('bizDate', 'desc').orderBy('id', 'desc')
    .skip((page - 1) * pageSize).limit(pageSize).get();
  return {
    items: listRes.data.map(toVO),
    total: countRes.total,
    page,
    pageSize,
  };
}

async function create(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const bizDate = String(p.bizDate || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bizDate)) throw new BizError(40000, '营业日期格式应为 YYYY-MM-DD');
  if (bizDate > today()) throw new BizError(40000, '不允许录入未来日期');
  const month = bizDate.slice(0, 7);
  await assertWritable(user, p.stallId, month, p.reason);
  const amount = assertAmount(p.amount);

  const dup = await db.collection(C.revenues)
    .where({ stallId: Number(p.stallId), bizDate, status: 'ACTIVE' }).count();
  if (dup.total > 0) throw new BizError(40900, '该档口当天已有营收记录');

  const id = await nextId('revenue');
  const now = new Date();
  const doc = {
    id,
    stallId: Number(p.stallId),
    bizDate,
    amount: toMoney(amount),
    remark: p.remark || null,
    status: 'ACTIVE',
    source: p.source || 'MINIAPP',
    version: 0,
    createdBy: user.id,
    updatedBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection(C.revenues).add({ data: doc });
  await writeHistory({
    entityType: 'DAILY_REVENUE', entityId: id, stallId: doc.stallId, month,
    field: 'amount', oldValue: null, newValue: amount.toFixed(2),
    reason: p.reason || null, operatorId: user.id, source: doc.source,
  });
  await recalcLedger(doc.stallId, month);
  return toVO(doc);
}

async function update(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const existing = await getById(p.id);
  if (!existing) throw new BizError(40400, '营收记录不存在');
  if (existing.status === 'VOID') throw new BizError(40000, '已作废的营收记录不能修改');
  const month = existing.bizDate.slice(0, 7);
  await assertWritable(user, existing.stallId, month, p.reason);
  assertVersion(existing.version, p.version);
  const amount = assertAmount(p.amount);

  const res = await db.collection(C.revenues)
    .where({ id: Number(p.id), version: Number(p.version) })
    .update({
      data: {
        amount: toMoney(amount),
        remark: p.remark || null,
        version: _.inc(1),
        updatedBy: user.id,
        updatedAt: new Date(),
      },
    });
  if (!res.stats || res.stats.updated === 0) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }

  await writeHistory({
    entityType: 'DAILY_REVENUE', entityId: existing.id, stallId: existing.stallId, month,
    field: 'amount', oldValue: moneyStr(existing.amount), newValue: amount.toFixed(2),
    reason: p.reason || null, operatorId: user.id, source: existing.source,
  });
  await recalcLedger(existing.stallId, month);
  return toVO(await getById(p.id));
}

async function voidRevenue(event) {
  const user = await requireUser();
  const p = event.payload || {};
  if (!p.reason || !String(p.reason).trim()) throw new BizError(40000, '作废原因不能为空');
  const existing = await getById(p.id);
  if (!existing) throw new BizError(40400, '营收记录不存在');
  if (existing.status === 'VOID') throw new BizError(40000, '该记录已作废');
  const month = existing.bizDate.slice(0, 7);
  await assertWritable(user, existing.stallId, month, p.reason);
  assertVersion(existing.version, p.version);

  const res = await db.collection(C.revenues)
    .where({ id: Number(p.id), version: Number(p.version) })
    .update({
      data: {
        status: 'VOID',
        version: _.inc(1),
        updatedBy: user.id,
        updatedAt: new Date(),
      },
    });
  if (!res.stats || res.stats.updated === 0) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }
  await writeHistory({
    entityType: 'DAILY_REVENUE', entityId: existing.id, stallId: existing.stallId, month,
    field: 'status', oldValue: 'ACTIVE', newValue: 'VOID',
    reason: p.reason, operatorId: user.id, source: existing.source,
  });
  await recalcLedger(existing.stallId, month);
  return toVO(await getById(p.id));
}

async function summary(event) {
  const user = await requireUser();
  const q = event.query || {};
  const month = parseMonth(q.month);
  const stalls = await resolveStalls(user, q.stallId);
  const result = [];
  for (const stall of stalls) {
    const res = await db.collection(C.revenues)
      .where({
        stallId: stall.id,
        status: 'ACTIVE',
        bizDate: _.gte(`${month}-01`).and(_.lte(monthEnd(month))),
      })
      .limit(1000).get();
    const dates = new Set(res.data.map((item) => item.bizDate));
    const total = toMoney(res.data.reduce((acc, item) => acc + Number(item.amount || 0), 0));
    result.push({
      stallId: stall.id,
      stallName: stall.name,
      month,
      revenueTotal: moneyStr(total),
      recordedDays: dates.size,
      missingDays: missingDates(month, dates).length,
    });
  }
  return result;
}

function missingDates(month, recorded) {
  const current = currentMonth();
  if (month > current) return [];
  const [year, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const limitDay = month === current ? Number(today().slice(8, 10)) : daysInMonth;
  const result = [];
  for (let day = 1; day <= limitDay; day++) {
    const date = `${month}-${String(day).padStart(2, '0')}`;
    if (!recorded.has(date)) result.push(date);
  }
  return result;
}

async function missing(event) {
  const user = await requireUser();
  if (!isAdminOrSuperAdmin(user)) throw new BizError(40101, '请求权限错误');
  const q = event.query || {};
  const month = parseMonth(q.month);
  const stalls = await resolveStalls(user, q.stallId);
  const result = [];
  for (const stall of stalls) {
    const res = await db.collection(C.revenues)
      .where({
        stallId: stall.id,
        status: 'ACTIVE',
        bizDate: _.gte(`${month}-01`).and(_.lte(monthEnd(month))),
      })
      .limit(1000).get();
    const dates = new Set(res.data.map((item) => item.bizDate));
    const datesMissing = missingDates(month, dates);
    result.push({
      stallId: stall.id,
      stallName: stall.name,
      month,
      missingDates: datesMissing,
      missingCount: datesMissing.length,
    });
  }
  return result;
}

module.exports = {
  'revenue.list': list,
  'revenue.create': create,
  'revenue.update': update,
  'revenue.void': voidRevenue,
  'revenue.summary': summary,
  'revenue.missing': missing,
};
