const { db, _, C } = require('./db');
const { BizError } = require('./response');
const { assertReadable, isSuperAdmin, accessibleStallIds } = require('./auth');

async function getStall(stallId) {
  const res = await db.collection(C.stalls).where({ id: Number(stallId) }).limit(1).get();
  return res.data[0] || null;
}

/**
 * 解析当前用户可访问的档口。
 */
async function resolveStalls(user, stallId) {
  if (stallId) {
    assertReadable(user, stallId);
    const stall = await getStall(stallId);
    if (!stall) throw new BizError(40400, '档口不存在');
    return [stall];
  }
  if (isSuperAdmin(user)) {
    const res = await db.collection(C.stalls).limit(100).get();
    return res.data;
  }
  const ids = accessibleStallIds(user);
  if (!ids.length) return [];
  const res = await db.collection(C.stalls).where({ id: _.in(ids) }).limit(100).get();
  return res.data;
}

module.exports = { getStall, resolveStalls };
