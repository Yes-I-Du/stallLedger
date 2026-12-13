const { cloud, db, C } = require('./db');
const { BizError } = require('./response');
const { currentMonth } = require('./time');

const ROLE_OPERATOR = 'OPERATOR';
const ROLE_ADMIN = 'ADMIN';
const ROLE_SUPER_ADMIN = 'SUPER_ADMIN';

function openid() {
  return cloud.getWXContext().OPENID;
}

async function findUserByOpenid(value) {
  if (!value) return null;
  const res = await db.collection(C.users).where({ openid: value }).limit(1).get();
  return res.data[0] || null;
}

async function requireUser(value) {
  const user = await findUserByOpenid(value || openid());
  if (!user) throw new BizError(40100, '用户未登录');
  if (user.status !== 'ACTIVE') throw new BizError(40300, '账号已停用');
  return user;
}

function isSuperAdmin(user) {
  return (user.roles || []).includes(ROLE_SUPER_ADMIN);
}

/**
 * 管理员能力只属于老板（超级管理员）。
 * 档口负责人是 OPERATOR，只能录自己档口的日常数据，不能做管理员操作。
 */
function isAdminOrSuperAdmin(user) {
  return isSuperAdmin(user);
}

function accessibleStallIds(user) {
  return Array.isArray(user.stallIds) ? user.stallIds : [];
}

function assertReadable(user, stallId) {
  if (isSuperAdmin(user)) return;
  if (!accessibleStallIds(user).includes(Number(stallId))) {
    throw new BizError(40300, '无权访问该档口');
  }
}

async function ledgerStatus(stallId, month) {
  const res = await db.collection(C.ledgers)
    .where({ stallId: Number(stallId), month }).limit(1).get();
  const ledger = res.data[0];
  return ledger && ledger.status ? ledger.status : 'OPEN';
}

/**
 * 写权限：普通用户当月且未锁定；超管可跨月/锁定，但必须填原因。
 */
async function assertWritable(user, stallId, month, reason) {
  assertReadable(user, stallId);
  const thisMonth = currentMonth();
  if (!isSuperAdmin(user) && month !== thisMonth) {
    throw new BizError(40300, '普通用户只能录入当月数据');
  }
  const status = await ledgerStatus(stallId, month);
  const locked = status !== 'OPEN';
  if (isSuperAdmin(user)) {
    if ((locked || month !== thisMonth) && !(reason && String(reason).trim())) {
      throw new BizError(40000, '跨月或已锁定月份修改必须填写原因');
    }
    return;
  }
  if (locked) throw new BizError(40900, '该月份账本已锁定，无法修改');
}

function assertVersion(actual, request) {
  if (Number(actual) !== Number(request)) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }
}

function assertAdmin(user) {
  if (!isAdminOrSuperAdmin(user)) {
    throw new BizError(40101, '仅老板可操作');
  }
}

module.exports = {
  ROLE_OPERATOR,
  ROLE_ADMIN,
  ROLE_SUPER_ADMIN,
  openid,
  findUserByOpenid,
  requireUser,
  isSuperAdmin,
  isAdminOrSuperAdmin,
  accessibleStallIds,
  assertReadable,
  assertWritable,
  assertVersion,
  assertAdmin,
  ledgerStatus,
};
