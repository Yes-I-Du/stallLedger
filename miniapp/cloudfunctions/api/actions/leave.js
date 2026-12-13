const { db, _, C } = require('../lib/db');
const { BizError } = require('../lib/response');
const {
  requireUser, isSuperAdmin, accessibleStallIds,
  assertReadable, assertWritable, assertVersion,
} = require('../lib/auth');
const { resolveStalls } = require('../lib/scope');
const { recalcLedger } = require('../lib/ledger');
const { nextId } = require('../lib/id');
const { writeHistory } = require('../lib/audit');
const { currentMonth, parseMonth } = require('../lib/time');

const STATUS_ACTIVE = 'ACTIVE';
const STATUS_CANCELLED = 'CANCELLED';
const LEAVE_TYPES = ['PERSONAL', 'SICK', 'OTHER'];

function toVO(doc) {
  return {
    id: doc.id,
    employeeId: doc.employeeId,
    stallId: doc.stallId,
    startDate: doc.startDate,
    endDate: doc.endDate,
    days: Number(doc.days),
    leaveType: doc.leaveType,
    reason: doc.reason,
    status: doc.status,
    version: Number(doc.version) || 0,
  };
}

async function getLeave(id) {
  const res = await db.collection(C.leaves).where({ id: Number(id) }).limit(1).get();
  return res.data[0] || null;
}

function validateRange(startDate, endDate, days, leaveType) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new BizError(40000, '日期格式应为 YYYY-MM-DD');
  }
  if (endDate < startDate) throw new BizError(40000, '结束日期不能早于开始日期');
  const n = Number(days);
  if (!Number.isFinite(n) || n < 0.5) throw new BizError(40000, '请假天数必须大于 0');
  if (!LEAVE_TYPES.includes(leaveType)) throw new BizError(40000, '请假类型不合法');
}

async function assertEmploymentAndOverlap(employeeId, stallId, startDate, endDate, excludeId) {
  const empRes = await db.collection(C.employments)
    .where({ employeeId: Number(employeeId), stallId: Number(stallId) }).limit(100).get();
  const covering = empRes.data.filter(
    (e) => e.startDate <= endDate && (!e.endDate || e.endDate >= startDate)
  );
  if (!covering.length) {
    throw new BizError(40000, '请假区间不在该员工此档口的任职区间内');
  }
  const leaveRes = await db.collection(C.leaves)
    .where({ employeeId: Number(employeeId), status: STATUS_ACTIVE }).limit(1000).get();
  const overlap = leaveRes.data.filter(
    (e) => e.startDate <= endDate && e.endDate >= startDate &&
      (excludeId == null || Number(e.id) !== Number(excludeId))
  );
  if (overlap.length) throw new BizError(40900, '请假区间与已有有效记录重叠');
}

async function recalcLeave(stallId, startDate, endDate, previousStart) {
  const months = new Set([startDate.slice(0, 7), endDate.slice(0, 7)]);
  if (previousStart) months.add(previousStart.slice(0, 7));
  for (const month of months) {
    await recalcLedger(stallId, month);
  }
}

async function list(event) {
  const user = await requireUser();
  const q = event.query || {};
  const page = Math.max(1, Number(q.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(q.pageSize) || 50));
  const month = parseMonth(q.month);
  const condition = {
    startDate: _.lte(`${month}-31`),
    endDate: _.gte(`${month}-01`),
  };
  if (q.stallId) {
    assertReadable(user, q.stallId);
    condition.stallId = Number(q.stallId);
  } else if (!isSuperAdmin(user)) {
    const ids = accessibleStallIds(user);
    if (!ids.length) return { items: [], total: 0, page, pageSize };
    condition.stallId = _.in(ids);
  }
  if (q.employeeId) condition.employeeId = Number(q.employeeId);
  if (q.status) condition.status = q.status;

  const col = db.collection(C.leaves);
  const countRes = await col.where(condition).count();
  const listRes = await col.where(condition)
    .orderBy('startDate', 'desc').orderBy('id', 'desc')
    .skip((page - 1) * pageSize).limit(pageSize).get();
  return { items: listRes.data.map(toVO), total: countRes.total, page, pageSize };
}

async function create(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const empRes = await db.collection(C.employees).where({ id: Number(p.employeeId) }).limit(1).get();
  const employee = empRes.data[0];
  if (!employee) throw new BizError(40400, '员工不存在');
  if (employee.status !== 'ACTIVE') throw new BizError(40000, '员工已离职或停用');

  validateRange(p.startDate, p.endDate, p.days, p.leaveType);
  const stalls = await resolveStalls(user, p.stallId);
  const stall = stalls[0];
  const month = p.startDate.slice(0, 7);
  await assertWritable(user, stall.id, month, p.changeReason);
  await assertEmploymentAndOverlap(p.employeeId, stall.id, p.startDate, p.endDate, null);

  const id = await nextId('leave');
  const now = new Date();
  const doc = {
    id, employeeId: Number(p.employeeId), stallId: stall.id,
    startDate: p.startDate, endDate: p.endDate, days: Number(p.days),
    leaveType: p.leaveType, reason: p.reason, status: STATUS_ACTIVE,
    createdBy: user.id, createdAt: now, updatedBy: user.id, updatedAt: now, version: 0,
  };
  await db.collection(C.leaves).add({ data: doc });
  await writeHistory({
    entityType: 'LEAVE_RECORD', entityId: id, stallId: stall.id, month,
    field: 'status', oldValue: null, newValue: STATUS_ACTIVE,
    reason: p.changeReason || null, operatorId: user.id, source: 'MINIAPP',
  });
  await recalcLeave(stall.id, p.startDate, p.endDate);
  return toVO(doc);
}

async function update(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const existing = await getLeave(p.id);
  if (!existing) throw new BizError(40400, '请假记录不存在');
  if (existing.status === STATUS_CANCELLED) throw new BizError(40000, '已撤销的请假不能修改');

  validateRange(p.startDate, p.endDate, p.days, p.leaveType);
  const oldMonth = existing.startDate.slice(0, 7);
  const newMonth = p.startDate.slice(0, 7);
  await assertWritable(user, existing.stallId, oldMonth, p.changeReason);
  if (newMonth !== oldMonth) {
    await assertWritable(user, existing.stallId, newMonth, p.changeReason);
  }
  assertVersion(existing.version, p.version);
  await assertEmploymentAndOverlap(
    existing.employeeId, existing.stallId, p.startDate, p.endDate, existing.id
  );

  const res = await db.collection(C.leaves)
    .where({ id: Number(p.id), version: Number(p.version) })
    .update({
      data: {
        startDate: p.startDate, endDate: p.endDate, days: Number(p.days),
        leaveType: p.leaveType, reason: p.reason,
        version: _.inc(1), updatedBy: user.id, updatedAt: new Date(),
      },
    });
  if (!res.stats || res.stats.updated === 0) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }
  await writeHistory({
    entityType: 'LEAVE_RECORD', entityId: existing.id, stallId: existing.stallId,
    month: newMonth, field: 'dates',
    oldValue: `${existing.startDate}~${existing.endDate}`,
    newValue: `${p.startDate}~${p.endDate}`,
    reason: p.changeReason || null, operatorId: user.id, source: 'MINIAPP',
  });
  await recalcLeave(existing.stallId, p.startDate, p.endDate, existing.startDate);
  return toVO(await getLeave(p.id));
}

async function cancel(event) {
  const user = await requireUser();
  const p = event.payload || {};
  if (!p.reason || !String(p.reason).trim()) throw new BizError(40000, '撤销原因不能为空');
  const existing = await getLeave(p.id);
  if (!existing) throw new BizError(40400, '请假记录不存在');
  if (existing.status === STATUS_CANCELLED) throw new BizError(40000, '该请假已撤销');

  const month = existing.startDate.slice(0, 7);
  await assertWritable(user, existing.stallId, month, p.reason);
  assertVersion(existing.version, p.version);

  const res = await db.collection(C.leaves)
    .where({ id: Number(p.id), version: Number(p.version) })
    .update({
      data: {
        status: STATUS_CANCELLED, version: _.inc(1),
        updatedBy: user.id, updatedAt: new Date(),
      },
    });
  if (!res.stats || res.stats.updated === 0) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }
  await writeHistory({
    entityType: 'LEAVE_RECORD', entityId: existing.id, stallId: existing.stallId, month,
    field: 'status', oldValue: STATUS_ACTIVE, newValue: STATUS_CANCELLED,
    reason: p.reason, operatorId: user.id, source: 'MINIAPP',
  });
  await recalcLeave(existing.stallId, existing.startDate, existing.endDate);
  return toVO(await getLeave(p.id));
}

module.exports = {
  'leave.list': list,
  'leave.create': create,
  'leave.update': update,
  'leave.cancel': cancel,
};
