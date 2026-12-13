const { cloud, db, _, C } = require('../lib/db');
const { BizError } = require('../lib/response');
const {
  openid, findUserByOpenid, requireUser, isSuperAdmin,
} = require('../lib/auth');
const { commissionRateOf } = require('../lib/commission');
const { stallDisplayName } = require('../lib/stall');
const { currentMonth } = require('../lib/time');

function tokenOf(user) {
  return {
    needCode: false,
    accessToken: 'cloud-session',
    refreshToken: 'cloud-session',
    tokenName: 'cloud',
    expiresIn: 0,
    userId: user.id,
    realName: user.realName,
    role: (user.roles || [])[0] || null,
  };
}

/** 系统是否已有管理员（管理员）；只有首位登录者会自动成为管理员 */
async function hasSuperAdmin() {
  const res = await db.collection(C.users).limit(100).get();
  return (res.data || []).some((user) =>
    (user.roles || []).includes('SUPER_ADMIN')
  );
}

/** 默认档口：优先营业中的第一个档口 */
async function defaultStallIds() {
  let res = await db.collection(C.stalls)
    .where({ status: 'OPEN' }).orderBy('id', 'asc').limit(1).get();
  let stall = res.data[0];
  if (!stall) {
    res = await db.collection(C.stalls).orderBy('id', 'asc').limit(1).get();
    stall = res.data[0];
  }
  return stall ? [Number(stall.id)] : [];
}

async function nextUserId() {
  const res = await db.collection(C.users).orderBy('id', 'desc').limit(1).get();
  const max = res.data[0] ? Number(res.data[0].id) || 0 : 0;
  return max + 1;
}

/** 首次登录自动建号：仅创建管理员（管理员），不再自动创建普通账号 */
async function provisionOwner({ openid: oid }) {
  const stallIds = await defaultStallIds();
  const now = new Date();
  const key = oid || String(now.getTime());
  const user = {
    id: await nextUserId(),
    username: `owner_${String(key).slice(-10)}`,
    passwordHash: null,
    openid: oid || null,
    loginCode: null,
    realName: 'Admin',
    phone: null,
    status: 'ACTIVE',
    roles: ['SUPER_ADMIN'],
    stallIds,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };
  await db.collection(C.users).add({ data: user });
  return user;
}

async function login() {
  const oid = openid();
  if (!oid) throw new BizError(40100, '无法获取微信身份');

  let user = await findUserByOpenid(oid);
  if (!user) {
    const ownerExists = await hasSuperAdmin();
    if (ownerExists) {
      // 非管理员用户：微信登录后需要管理员提供的 6 位验证码
      return {
        needCode: true,
        message: '该微信号尚未开通，请输入管理员提供的 6 位验证码（数字+字母）',
      };
    }
    user = await provisionOwner({ openid: oid });
    return tokenOf(user);
  }
  if (user.status !== 'ACTIVE') throw new BizError(40300, '账号已停用');

  await db.collection(C.users).doc(user._id).update({
    data: { lastLoginAt: new Date() },
  });
  return tokenOf(user);
}

/**
 * 微信登录 + 验证码登录（非管理员用户）。
 * 验证码由管理员创建负责人时生成，首次输入后绑定当前微信 openid。
 */
async function loginByCode(event) {
  const code = String(event.payload?.code || '').trim();
  if (!/^[0-9A-Za-z]{6}$/.test(code)) {
    throw new BizError(40000, '请输入 6 位数字+字母验证码');
  }
  const oid = openid();
  if (!oid) throw new BizError(40100, '无法获取微信身份');

  // 已绑定微信的账号直接登录，无需重复输入验证码
  let user = await findUserByOpenid(oid);
  if (user) {
    if (user.status !== 'ACTIVE') throw new BizError(40300, '账号已停用');
    await db.collection(C.users).doc(user._id).update({
      data: { lastLoginAt: new Date() },
    });
    return tokenOf(user);
  }

  const res = await db.collection(C.users)
    .where({ loginCode: code }).limit(1).get();
  user = res.data[0];
  if (!user) throw new BizError(40000, '验证码错误，请向管理员确认');
  if (user.status !== 'ACTIVE') throw new BizError(40300, '账号已停用');
  if (user.openid && user.openid !== oid) {
    throw new BizError(40900, '该验证码已绑定其他微信');
  }

  await db.collection(C.users).doc(user._id).update({
    data: {
      openid: oid,
      lastLoginAt: new Date(),
      updatedAt: new Date(),
    },
  });
  return tokenOf({ ...user, openid: oid });
}

async function me() {
  const user = await requireUser();
  const isOwner = isSuperAdmin(user);
  const ids = Array.isArray(user.stallIds) ? user.stallIds : [];
  let stalls = [];
  if (isOwner) {
    // 管理员可见全部档口；负责人只看自己负责的档口
    const res = await db.collection(C.stalls).limit(100).get();
    stalls = res.data;
  } else if (ids.length) {
    const res = await db.collection(C.stalls).where({ id: _.in(ids) }).limit(100).get();
    stalls = res.data;
  }

  const schoolIds = [...new Set(stalls.map((item) => item.schoolId))];
  const schoolMap = {};
  if (schoolIds.length) {
    const res = await db.collection(C.schools).where({ id: _.in(schoolIds) }).limit(100).get();
    res.data.forEach((school) => {
      schoolMap[school.id] = school;
    });
  }
  const month = currentMonth();

  return {
    user: {
      id: user.id,
      username: user.username,
      realName: user.realName,
      phone: user.phone || null,
      role: (user.roles || [])[0] || null,
      isOwner,
      status: user.status,
      bound: !!user.openid,
      stallIds: isOwner ? stalls.map((stall) => Number(stall.id)) : ids,
    },
    stalls: stalls.map((stall) => {
      const school = schoolMap[stall.schoolId];
      return {
        id: stall.id,
        schoolId: stall.schoolId,
        code: stall.code,
        name: stall.name,
        schoolName: school ? (school.name || null) : null,
        canteen: stall.canteen || null,
        displayName: stallDisplayName(
          school ? school.name : '',
          stall.canteen,
          stall.name
        ),
        managerUserId: stall.managerUserId || null,
        managerName: stall.managerName || null,
        status: stall.status,
        commissionMode: school ? (school.commissionMode || null) : null,
        commissionRate: school ? commissionRateOf(school, month) : null,
      };
    }),
    permissions: [],
  };
}

/** 编辑当前登录人的姓名/手机号，并同步其负责人员工记录与档口负责人名称 */
async function updateProfile(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const realName = String(p.realName || '').trim();
  if (!realName) throw new BizError(40000, '姓名不能为空');
  if (realName.length > 20) throw new BizError(40000, '姓名不能超过 20 个字符');
  const phone = p.phone === undefined
    ? (user.phone || '')
    : String(p.phone || '').trim();
  if (phone && !/^\d{6,20}$/.test(phone)) {
    throw new BizError(40000, '手机号格式不正确');
  }

  await db.collection(C.users).doc(user._id).update({
    data: { realName, phone: phone || null, updatedAt: new Date() },
  });

  const employeeRes = await db.collection(C.employees)
    .where({ userId: Number(user.id) }).limit(20).get();
  for (const employee of employeeRes.data) {
    await db.collection(C.employees).doc(employee._id).update({
      data: { name: realName, phone: phone || null, updatedAt: new Date() },
    });
  }

  const stallRes = await db.collection(C.stalls)
    .where({ managerUserId: Number(user.id) }).limit(100).get();
  for (const stall of stallRes.data) {
    await db.collection(C.stalls).doc(stall._id).update({
      data: { managerName: realName, updatedAt: new Date() },
    });
  }

  return { realName, phone: phone || null };
}

async function logout() {
  return true;
}

/** 轻量连通性/云会话预热接口（不需要登录） */
async function ping() {
  return { ok: true, now: Date.now() };
}

module.exports = {
  'auth.login': login,
  'auth.loginByCode': loginByCode,
  'auth.ping': ping,
  'auth.me': me,
  'auth.updateProfile': updateProfile,
  'auth.logout': logout,
};
