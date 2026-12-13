const { db, _, C } = require('./db');

/**
 * 业务自增 ID（数字），存储在 counters 集合。
 * 并发极端情况下可能重复，开发阶段可接受；生产可改为事务。
 */
async function nextId(name) {
  const doc = await db.collection(C.counters).doc(name).get().catch(() => null);
  if (!doc || !doc.data) {
    try {
      await db.collection(C.counters).add({ data: { _id: name, seq: 1 } });
      return 1;
    } catch (e) {
      // 并发创建：继续走递增
    }
  }
  await db.collection(C.counters).doc(name).update({ data: { seq: _.inc(1) } });
  const after = await db.collection(C.counters).doc(name).get();
  return after.data.seq;
}

/**
 * 初始化员工工号计数器：取现有 6 位数字工号的最大值。
 * 旧工号（如 E002）不参与，新工号统一从 000001 开始。
 */
async function ensureEmployeeCodeCounter() {
  const ref = db.collection(C.counters).doc('employeeCode');
  const existing = await ref.get().catch(() => null);
  if (existing && existing.data) return;

  const res = await db.collection(C.employees).limit(1000).get();
  let max = 0;
  for (const item of res.data || []) {
    const code = String(item.code || '');
    if (/^\d{6}$/.test(code)) {
      max = Math.max(max, Number(code));
    }
  }
  try {
    await db.collection(C.counters).add({ data: { _id: 'employeeCode', seq: max } });
  } catch (error) {
    const again = await ref.get().catch(() => null);
    if (!again || !again.data) throw error;
  }
}

/**
 * 自动生成 6 位自增员工工号（000001 起）。
 * 使用数据库事务保证并发下不重复；事务不可用时退化为计数器 + 唯一索引。
 */
async function nextEmployeeCode() {
  await ensureEmployeeCodeCounter();

  let seq;
  try {
    seq = await db.runTransaction(async (transaction) => {
      const ref = transaction.collection(C.counters).doc('employeeCode');
      const res = await ref.get();
      const next = Number(res.data.seq || 0) + 1;
      if (next > 999999) throw new Error('员工编号已用尽');
      await ref.update({ data: { seq: next } });
      return next;
    });
  } catch (error) {
    if (String(error.message || '').includes('员工编号已用尽')) throw error;
    seq = await nextId('employeeCode');
  }

  if (!Number.isFinite(Number(seq)) || Number(seq) < 1) {
    seq = await nextId('employeeCode');
  }
  if (Number(seq) > 999999) throw new Error('员工编号已用尽');
  return String(seq).padStart(6, '0');
}

module.exports = { nextId, nextEmployeeCode };
