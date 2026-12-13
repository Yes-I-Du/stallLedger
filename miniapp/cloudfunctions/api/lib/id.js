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

module.exports = { nextId };
