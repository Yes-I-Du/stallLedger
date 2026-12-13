const { db, _, C } = require('../lib/db');
const {
  requireUser, accessibleStallIds, isSuperAdmin, assertAdmin,
} = require('../lib/auth');
const { resolveStalls, getStall } = require('../lib/scope');
const { writeHistory } = require('../lib/audit');
const { commissionRateOf } = require('../lib/commission');
const { stallDisplayName } = require('../lib/stall');
const { generateLoginCode } = require('../lib/loginCode');
const { nextEmployeeCode } = require('../lib/id');
const { recalcLedger } = require('../lib/ledger');
const { addDays } = require('../lib/salary');
const { BizError } = require('../lib/response');
const { today, currentMonth } = require('../lib/time');

function monthNumber(month) {
  const [year, monthNo] = String(month).split('-').map(Number);
  return year * 12 + (monthNo - 1);
}

/** 返回 fromMonth..toMonth（含）之间的月份；最多回溯 36 个月 */
function monthsFromTo(fromMonth, toMonth) {
  if (!/^\d{4}-\d{2}$/.test(fromMonth) || !/^\d{4}-\d{2}$/.test(toMonth)) {
    return [];
  }
  const from = monthNumber(fromMonth);
  const to = monthNumber(toMonth);
  if (from > to) return [];
  const result = [];
  for (let value = Math.max(from, to - 35); value <= to; value++) {
    const year = Math.floor(value / 12);
    const month = (value % 12) + 1;
    result.push(`${year}-${String(month).padStart(2, '0')}`);
  }
  return result;
}

async function recalcMonths(stallId, months) {
  const unique = [...new Set((months || []).filter(Boolean))];
  for (const month of unique) {
    await recalcLedger(stallId, month);
  }
}

async function expenseItems() {
  const res = await db.collection(C.expenseItems).orderBy('sortOrder', 'asc').limit(100).get();
  return res.data.map((item) => ({
    code: item.code,
    name: item.name,
    calcType: item.calcType,
    granularity: item.granularity,
    enabledDefault: Number(item.enabledDefault) === 1,
    sortOrder: Number(item.sortOrder) || 0,
  }));
}

async function stalls(event) {
  const user = await requireUser();
  const query = event.query || {};
  let list = await resolveStalls(user, null);

  if (query.schoolId) list = list.filter((s) => Number(s.schoolId) === Number(query.schoolId));
  if (query.status) list = list.filter((s) => s.status === query.status);
  const keyword = query.keyword ? String(query.keyword).toLowerCase() : '';
  if (keyword) {
    list = list.filter((s) =>
      String(s.name || '').toLowerCase().includes(keyword) ||
      String(s.code || '').toLowerCase().includes(keyword));
  }
  list.sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));

  const schoolIds = [...new Set(list.map((item) => item.schoolId))];
  const schoolMap = {};
  if (schoolIds.length) {
    const res = await db.collection(C.schools).where({ id: _.in(schoolIds) }).limit(100).get();
    res.data.forEach((school) => { schoolMap[school.id] = school; });
  }
  const month = currentMonth();

  const items = list.map((stall) => {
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
  });
  return { items, total: items.length, page: 1, pageSize: items.length };
}

function schoolVO(school) {
  const rates = Array.isArray(school.commissionRates) ? school.commissionRates : [];
  const now = currentMonth();
  const sorted = [...rates].sort((a, b) =>
    String(b.effectiveMonth).localeCompare(String(a.effectiveMonth)));
  // 展示“当前生效”的比例；若只有未来生效比例，则兜底展示最近一条
  const current =
    sorted.find((item) => String(item.effectiveMonth) <= now) ||
    sorted[0] ||
    null;
  return {
    id: school.id,
    code: school.code,
    name: school.name,
    commissionMode: school.commissionMode || null,
    commissionRate: current
      ? Number(current.rate)
      : (Number(school.commissionMode) || null),
    commissionEffectiveMonth: current
      ? String(current.effectiveMonth)
      : null,
    status: school.status || 'ACTIVE',
  };
}

/** 学校列表（仅管理员） */
async function schools() {
  const user = await requireUser();
  assertAdmin(user);
  const res = await db.collection(C.schools).orderBy('id', 'asc').limit(100).get();
  const items = res.data.map(schoolVO);
  return { items, total: items.length };
}

/** 新增学校（仅管理员） */
async function createSchool(event) {
  const user = await requireUser();
  assertAdmin(user);
  const p = event.payload || {};
  const code = String(p.code || '').trim();
  const name = String(p.name || '').trim();
  const mode = String(p.commissionMode || '18') === '13' ? '13' : '18';
  let rate = Number(p.commissionRate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) rate = Number(mode);

  if (!code) throw new BizError(40000, '学校编码不能为空');
  if (!name) throw new BizError(40000, '学校名称不能为空');

  const duplicate = await db.collection(C.schools)
    .where({ code }).limit(1).get();
  if (duplicate.data[0]) throw new BizError(40900, '学校编码已存在');

  const maxRes = await db.collection(C.schools).orderBy('id', 'desc').limit(1).get();
  const id = (maxRes.data[0] ? Number(maxRes.data[0].id) || 0 : 0) + 1;
  const school = {
    id,
    code,
    name,
    commissionMode: mode,
    commissionRates: [{ effectiveMonth: currentMonth(), rate }],
    status: 'ACTIVE',
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await db.collection(C.schools).add({ data: school });
  await writeHistory({
    entityType: 'SCHOOL', entityId: id, month: currentMonth(),
    field: 'create', newValue: `${code} ${name}`,
    operatorId: user.id, source: 'MINIAPP',
  });
  return schoolVO(school);
}

/** 修改学校名称/编码/抽点/状态（仅管理员） */
async function updateSchool(event) {
  const user = await requireUser();
  assertAdmin(user);
  const p = event.payload || {};
  const id = Number(p.id);
  if (!id) throw new BizError(40000, '学校 ID 不能为空');
  const res = await db.collection(C.schools)
    .where({ id }).limit(1).get();
  const school = res.data[0];
  if (!school) throw new BizError(40400, '学校不存在');

  const data = { updatedAt: new Date() };
  if (p.name != null) {
    const name = String(p.name).trim();
    if (!name) throw new BizError(40000, '学校名称不能为空');
    data.name = name;
  }
  if (p.code != null) {
    const code = String(p.code).trim();
    if (!code) throw new BizError(40000, '学校编码不能为空');
    if (code !== school.code) {
      const duplicate = await db.collection(C.schools)
        .where({ code }).limit(1).get();
      if (duplicate.data[0]) throw new BizError(40900, '学校编码已存在');
    }
    data.code = code;
  }
  if (p.status != null) {
    data.status = String(p.status) === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
  }
  const modeChanged = p.commissionMode != null;
  const rateChanged = p.commissionRate != null;
  if (modeChanged) {
    data.commissionMode = String(p.commissionMode) === '13' ? '13' : '18';
  }
  if (modeChanged || rateChanged) {
    const mode = data.commissionMode || school.commissionMode || '18';
    const rate = rateChanged ? Number(p.commissionRate) : Number(mode);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
      throw new BizError(40000, '抽点比例不正确');
    }
    const effectiveMonth = p.effectiveMonth != null
      ? String(p.effectiveMonth).trim()
      : currentMonth();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(effectiveMonth)) {
      throw new BizError(40000, '生效月份格式应为 YYYY-MM');
    }
    const rates = Array.isArray(school.commissionRates)
      ? [...school.commissionRates]
      : [];
    const existingIndex = rates.findIndex(
      (item) => String(item.effectiveMonth) === effectiveMonth
    );
    if (existingIndex >= 0) {
      rates[existingIndex] = { ...rates[existingIndex], rate };
    } else {
      rates.push({ effectiveMonth, rate });
    }
    data.commissionRates = rates;
  }

  await db.collection(C.schools).doc(school._id).update({ data });
  await writeHistory({
    entityType: 'SCHOOL', entityId: id, month: currentMonth(),
    field: 'update',
    oldValue: `${school.code} ${school.name}/${school.status}`,
    newValue: `${data.code || school.code} ${data.name || school.name}/${data.status || school.status}`,
    operatorId: user.id, source: 'MINIAPP',
  });
  return schoolVO({ ...school, ...data });
}

/** 新增档口（仅管理员） */
async function createStall(event) {
  const user = await requireUser();
  assertAdmin(user);
  const p = event.payload || {};
  const schoolId = Number(p.schoolId);
  const canteen = String(p.canteen || '').trim();
  const code = String(p.code || '').trim();
  const name = String(p.name || '').trim();
  const status = String(p.status || 'OPEN') === 'CLOSED' ? 'CLOSED' : 'OPEN';

  if (!schoolId) throw new BizError(40000, '请选择学校');
  if (!canteen) throw new BizError(40000, '食堂名称不能为空');
  if (!code) throw new BizError(40000, '档口编码不能为空');
  if (!name) throw new BizError(40000, '档口名称不能为空');

  const schoolRes = await db.collection(C.schools)
    .where({ id: schoolId }).limit(1).get();
  const school = schoolRes.data[0];
  if (!school) throw new BizError(40400, '学校不存在');

  const duplicate = await db.collection(C.stalls)
    .where({ schoolId, code }).limit(1).get();
  if (duplicate.data[0]) {
    throw new BizError(40900, '该学校下已有相同档口编码');
  }

  const maxRes = await db.collection(C.stalls).orderBy('id', 'desc').limit(1).get();
  const id = (maxRes.data[0] ? Number(maxRes.data[0].id) || 0 : 0) + 1;
  const stall = {
    id,
    schoolId,
    canteen,
    code,
    name,
    managerUserId: null,
    managerName: null,
    status,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await db.collection(C.stalls).add({ data: stall });
  await writeHistory({
    entityType: 'STALL', entityId: id, stallId: id,
    month: currentMonth(), field: 'create',
    newValue: `${canteen}-${code} ${name}`, operatorId: user.id, source: 'MINIAPP',
  });
  return {
    id, schoolId, canteen, code, name,
    schoolName: school.name || null,
    displayName: stallDisplayName(school.name, canteen, name),
    managerUserId: null, managerName: null, status,
    commissionMode: school.commissionMode || null,
  };
}

/** 修改档口名称/状态（仅管理员） */
async function updateStall(event) {
  const user = await requireUser();
  assertAdmin(user);
  const p = event.payload || {};
  const id = Number(p.id);
  if (!id) throw new BizError(40000, '档口 ID 不能为空');
  const stall = await getStall(id);
  if (!stall) throw new BizError(40400, '档口不存在');

  const data = { updatedAt: new Date() };
  if (p.canteen != null) {
    const canteen = String(p.canteen).trim();
    if (!canteen) throw new BizError(40000, '食堂名称不能为空');
    data.canteen = canteen;
  }
  if (p.name != null) {
    const name = String(p.name).trim();
    if (!name) throw new BizError(40000, '档口名称不能为空');
    data.name = name;
  }
  if (p.code != null) {
    const code = String(p.code).trim();
    if (!code) throw new BizError(40000, '档口编码不能为空');
    if (code !== stall.code) {
      const duplicate = await db.collection(C.stalls)
        .where({ schoolId: stall.schoolId, code }).limit(1).get();
      if (duplicate.data[0]) {
        throw new BizError(40900, '该学校下已有相同档口编码');
      }
    }
    data.code = code;
  }
  if (p.status != null) {
    data.status = String(p.status) === 'CLOSED' ? 'CLOSED' : 'OPEN';
  }
  await db.collection(C.stalls).doc(stall._id).update({ data });
  const schoolRes = await db.collection(C.schools)
    .where({ id: stall.schoolId }).limit(1).get();
  const school = schoolRes.data[0] || null;
  const nextCanteen = data.canteen || stall.canteen || null;
  const nextName = data.name || stall.name;
  await writeHistory({
    entityType: 'STALL', entityId: id, stallId: id,
    month: currentMonth(), field: 'update',
    oldValue: `${stall.canteen || ''}-${stall.code} ${stall.name}/${stall.status}`,
    newValue: `${nextCanteen || ''}-${data.code || stall.code} ${nextName}/${data.status || stall.status}`,
    operatorId: user.id, source: 'MINIAPP',
  });
  return {
    id, schoolId: stall.schoolId,
    canteen: nextCanteen,
    code: data.code || stall.code,
    name: nextName,
    schoolName: school ? (school.name || null) : null,
    displayName: stallDisplayName(school ? school.name : '', nextCanteen, nextName),
    managerUserId: stall.managerUserId || null,
    managerName: stall.managerName || null,
    status: data.status || stall.status,
  };
}

/** 设置档口负责人（仅管理员）：按手机号复用/创建负责人账号 */
async function assignStallManager(event) {
  const user = await requireUser();
  assertAdmin(user);
  const p = event.payload || {};
  const stallId = Number(p.stallId);
  const name = String(p.name || '').trim();
  const phone = String(p.phone || '').trim();

  if (!stallId) throw new BizError(40000, '档口 ID 不能为空');
  if (!name) throw new BizError(40000, '负责人姓名不能为空');
  if (!/^\d{6,20}$/.test(phone)) {
    throw new BizError(40000, '负责人手机号格式不正确');
  }
  const stall = await getStall(stallId);
  if (!stall) throw new BizError(40400, '档口不存在');

  const managerUser = await ensureManagerUser(phone, name, [stallId]);
  await assignStallManagers([stallId], managerUser, name);
  await writeHistory({
    entityType: 'STALL', entityId: stallId, stallId,
    month: currentMonth(), field: 'manager',
    newValue: `${name} ${phone}`, operatorId: user.id, source: 'MINIAPP',
  });
  return {
    stallId,
    managerUserId: managerUser.id,
    managerName: name,
    loginCode: managerUser.loginCode || null,
  };
}

/** 清除档口负责人（仅管理员） */
async function clearStallManager(event) {
  const user = await requireUser();
  assertAdmin(user);
  const stallId = Number(event.payload?.stallId);
  if (!stallId) throw new BizError(40000, '档口 ID 不能为空');
  const stall = await getStall(stallId);
  if (!stall) throw new BizError(40400, '档口不存在');

  const managerUserId = Number(stall.managerUserId) || 0;
  if (managerUserId) {
    await detachStallFromEmployee(managerUserId, stallId);
    const managerRes = await db.collection(C.users)
      .where({ id: managerUserId }).limit(1).get();
    const manager = managerRes.data[0];
    if (manager && !isSuperAdmin(manager)) {
      const ids = Array.isArray(manager.stallIds)
        ? manager.stallIds.map(Number)
        : [];
      await db.collection(C.users).doc(manager._id).update({
        data: {
          stallIds: ids.filter((id) => id !== stallId),
          updatedAt: new Date(),
        },
      });
    }
  }
  await db.collection(C.stalls).doc(stall._id).update({
    data: { managerUserId: null, managerName: null, updatedAt: new Date() },
  });
  await writeHistory({
    entityType: 'STALL', entityId: stallId, stallId,
    month: currentMonth(), field: 'manager',
    oldValue: stall.managerName || null, newValue: null,
    operatorId: user.id, source: 'MINIAPP',
  });
  return true;
}

async function employees(event) {
  const user = await requireUser();
  const query = event.query || {};
  let scopeIds;
  if (query.stallId) {
    // 复用 resolveStalls 的越权校验
    const one = await resolveStalls(user, query.stallId);
    scopeIds = one.map((s) => s.id);
  } else if (isSuperAdmin(user)) {
    const all = await db.collection(C.stalls).limit(100).get();
    scopeIds = all.data.map((s) => s.id);
  } else {
    scopeIds = accessibleStallIds(user);
  }
  if (!scopeIds.length) return { items: [], total: 0, page: 1, pageSize: 0 };

  const now = today();
  const empRes = await db.collection(C.employments)
    .where({ stallId: _.in(scopeIds) }).limit(1000).get();
  const employeeIds = [...new Set(
    empRes.data
      .filter((e) => e.startDate <= now && (!e.endDate || e.endDate >= now))
      .map((e) => e.employeeId)
  )];
  if (!employeeIds.length) return { items: [], total: 0, page: 1, pageSize: 0 };

  const status = query.status || 'ACTIVE';
  const keyword = query.keyword ? String(query.keyword).toLowerCase() : '';
  const res = await db.collection(C.employees)
    .where({ id: _.in(employeeIds), status }).limit(1000).get();
  const items = res.data
    .filter((e) => !keyword ||
      String(e.name || '').toLowerCase().includes(keyword) ||
      String(e.code || '').toLowerCase().includes(keyword))
    .sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')))
    .map((e) => ({
      id: e.id,
      code: e.code,
      name: e.name,
      phone: e.phone || null,
      status: e.status,
    }));
  return { items, total: items.length, page: 1, pageSize: items.length };
}

function employeeVO(employee, employment, stallName, account) {
  return {
    id: employee.id,
    code: employee.code,
    name: employee.name,
    phone: employee.phone || null,
    hireDate: employee.hireDate || null,
    leaveDate: employee.leaveDate || null,
    status: employee.status || 'ACTIVE',
    remark: employee.remark || null,
    stallId: employment ? employment.stallId : null,
    stallName: stallName || null,
    monthlySalary:
      employment && employment.monthlySalary != null
        ? String(employment.monthlySalary)
        : null,
    employmentStartDate: employment ? employment.startDate : null,
    isManager: !!employee.isManager,
    managerStallIds: Array.isArray(employee.managerStallIds)
      ? employee.managerStallIds
      : [],
    userId: employee.userId || null,
    loginCode:
      employee.loginCode || (account ? account.loginCode : null) || null,
    accountBound: !!(account && account.openid),
  };
}

async function findUserByPhone(phone) {
  if (!phone) return null;
  const res = await db.collection(C.users).where({ phone }).limit(1).get();
  return res.data[0] || null;
}

/** 负责人账号：按手机号复用或新建，负责档口写入 stallIds，并保证有登录验证码 */
async function ensureManagerUser(phone, name, stallIds) {
  const existing = await findUserByPhone(phone);
  if (existing) {
    if (isSuperAdmin(existing)) return existing;
    const merged = [...new Set([
      ...(Array.isArray(existing.stallIds) ? existing.stallIds.map(Number) : []),
      ...stallIds,
    ])];
    const loginCode = existing.loginCode || (await generateLoginCode());
    await db.collection(C.users).doc(existing._id).update({
      data: {
        status: 'ACTIVE',
        realName: existing.realName || name,
        stallIds: merged,
        loginCode,
        updatedAt: new Date(),
      },
    });
    return {
      ...existing,
      status: 'ACTIVE',
      stallIds: merged,
      loginCode,
    };
  }

  const maxRes = await db.collection(C.users).orderBy('id', 'desc').limit(1).get();
  const id = (maxRes.data[0] ? Number(maxRes.data[0].id) || 0 : 0) + 1;
  const now = new Date();
  const managerUser = {
    id,
    username: `mgr_${phone}`,
    passwordHash: null,
    openid: null,
    loginCode: await generateLoginCode(),
    realName: name,
    phone,
    status: 'ACTIVE',
    roles: ['OPERATOR'],
    stallIds,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null,
  };
  await db.collection(C.users).add({ data: managerUser });
  return managerUser;
}

/** 从某账号的员工记录中移除一个负责档口 */
async function detachStallFromEmployee(userId, stallId) {
  if (!userId) return;
  const res = await db.collection(C.employees)
    .where({ userId: Number(userId) }).limit(10).get();
  for (const employee of res.data || []) {
    const ids = (employee.managerStallIds || []).map(Number);
    if (!ids.includes(Number(stallId))) continue;
    const next = ids.filter((id) => id !== Number(stallId));
    await db.collection(C.employees).doc(employee._id).update({
      data: {
        managerStallIds: next,
        isManager: next.length > 0,
        updatedAt: new Date(),
      },
    });
  }
}

/** 把负责档口同步到该账号对应的员工记录 */
async function attachStallsToManagerEmployee(managerUser, stallIds) {
  if (!managerUser || !managerUser.id || !stallIds.length) return;
  const res = await db.collection(C.employees)
    .where({ userId: Number(managerUser.id) }).limit(10).get();
  for (const employee of res.data || []) {
    const ids = [...new Set([
      ...(employee.managerStallIds || []).map(Number),
      ...stallIds.map(Number),
    ])];
    await db.collection(C.employees).doc(employee._id).update({
      data: {
        isManager: true,
        managerStallIds: ids,
        loginCode: managerUser.loginCode || employee.loginCode || null,
        updatedAt: new Date(),
      },
    });
  }
}

/** 一个档口只有一个负责人：清掉其他账号的负责权，再回写档口负责人 */
async function assignStallManagers(stallIds, managerUser, managerName) {
  const usersRes = await db.collection(C.users).limit(1000).get();
  for (const other of usersRes.data) {
    if (Number(other.id) === Number(managerUser.id) || isSuperAdmin(other)) continue;
    const ids = Array.isArray(other.stallIds) ? other.stallIds.map(Number) : [];
    const next = ids.filter((id) => !stallIds.includes(id));
    if (next.length !== ids.length) {
      await db.collection(C.users).doc(other._id).update({
        data: { stallIds: next, updatedAt: new Date() },
      });
    }
  }
  for (const id of stallIds) {
    const stall = await getStall(id);
    if (!stall) continue;
    if (stall.managerUserId &&
      Number(stall.managerUserId) !== Number(managerUser.id)) {
      await detachStallFromEmployee(stall.managerUserId, id);
    }
    await db.collection(C.stalls).doc(stall._id).update({
      data: {
        managerUserId: managerUser.id,
        managerName: managerName || managerUser.realName || null,
        updatedAt: new Date(),
      },
    });
  }
  await attachStallsToManagerEmployee(managerUser, stallIds);
}

/** 员工管理列表（管理员）：包含全部状态与未来入职的员工 */
async function manageEmployees() {
  const user = await requireUser();
  assertAdmin(user);

  let scopeIds;
  if (isSuperAdmin(user)) {
    const all = await db.collection(C.stalls).limit(100).get();
    scopeIds = all.data.map((stall) => stall.id);
  } else {
    scopeIds = accessibleStallIds(user);
  }
  if (!scopeIds.length) return { items: [], total: 0 };

  const empRes = await db.collection(C.employments)
    .where({ stallId: _.in(scopeIds) }).limit(1000).get();
  const grouped = new Map();
  empRes.data.forEach((employment) => {
    const list = grouped.get(employment.employeeId) || [];
    list.push(employment);
    grouped.set(employment.employeeId, list);
  });
  const byEmployee = new Map();
  const todayStr = today();
  grouped.forEach((list, employeeId) => {
    const current = pickEmployment(list, todayStr);
    if (current) byEmployee.set(employeeId, current);
  });
  const employeeIds = [...byEmployee.keys()];
  if (!employeeIds.length) return { items: [], total: 0 };

  const stallIds = [
    ...new Set([...byEmployee.values()].map((employment) => employment.stallId)),
  ];
  const [employeeRes, stallRes] = await Promise.all([
    db.collection(C.employees).where({ id: _.in(employeeIds) }).limit(1000).get(),
    db.collection(C.stalls).where({ id: _.in(stallIds) }).limit(100).get(),
  ]);
  const schoolIds = [...new Set(
    stallRes.data.map((stall) => Number(stall.schoolId))
  )];
  const schoolRes = schoolIds.length
    ? await db.collection(C.schools).where({ id: _.in(schoolIds) }).limit(100).get()
    : { data: [] };
  const schoolNames = {};
  schoolRes.data.forEach((school) => {
    schoolNames[Number(school.id)] = school.name;
  });
  const stallNames = {};
  stallRes.data.forEach((stall) => {
    stallNames[stall.id] = stallDisplayName(
      schoolNames[Number(stall.schoolId)],
      stall.canteen,
      stall.name
    );
  });

  const userIds = [...new Set(
    employeeRes.data.map((employee) => employee.userId).filter(Boolean)
  )];
  const accountMap = {};
  if (userIds.length) {
    const userRes = await db.collection(C.users)
      .where({ id: _.in(userIds) }).limit(1000).get();
    userRes.data.forEach((account) => {
      accountMap[Number(account.id)] = account;
    });
  }

  const items = employeeRes.data
    .map((employee) => {
      const employment = byEmployee.get(employee.id);
      return employeeVO(
        employee,
        employment,
        stallNames[employment.stallId],
        accountMap[Number(employee.userId)] || null
      );
    })
    .sort((a, b) => String(a.code).localeCompare(String(b.code)));
  return { items, total: items.length };
}

/** 新增员工 + 首条任职记录（管理员） */
async function createEmployee(event) {
  const user = await requireUser();
  assertAdmin(user);

  const p = event.payload || {};
  const name = String(p.name || '').trim();
  const hireDate = String(p.hireDate || '').trim();
  const phone = String(p.phone || '').trim();
  const remark = String(p.remark || '').trim();
  const stallId = Number(p.stallId);
  const monthlySalary = Number(p.monthlySalary);
  const isManager = !!p.isManager;
  const managerStallIds = Array.isArray(p.managerStallIds)
    ? [...new Set(p.managerStallIds.map(Number).filter(Boolean))]
    : [];

  if (!name) throw new BizError(40000, '姓名不能为空');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hireDate)) {
    throw new BizError(40000, '入职日期格式不正确');
  }
  if (phone && !/^\d{6,20}$/.test(phone)) {
    throw new BizError(40000, '手机号格式不正确');
  }
  if (!stallId) throw new BizError(40000, '请选择档口');
  if (!Number.isFinite(monthlySalary) || monthlySalary < 0) {
    throw new BizError(40000, '月工资标准不正确');
  }
  if (isManager) {
    if (!phone) throw new BizError(40000, '档口负责人必须填写手机号');
    if (!managerStallIds.length) throw new BizError(40000, '请选择负责人负责的档口');
    const managerStallRes = await db.collection(C.stalls)
      .where({ id: _.in(managerStallIds) }).limit(100).get();
    if (managerStallRes.data.length !== managerStallIds.length) {
      throw new BizError(40400, '负责档口中存在无效档口');
    }
  }

  const stalls = await resolveStalls(user, stallId);
  const stall = stalls[0];
  if (!stall) throw new BizError(40400, '档口不存在');

  const code = await nextEmployeeCode();
  const maxRes = await db.collection(C.employees)
    .orderBy('id', 'desc').limit(1).get();
  const id = (maxRes.data[0] ? Number(maxRes.data[0].id) || 0 : 0) + 1;
  const now = new Date();
  const employee = {
    id, code, name,
    phone: phone || null,
    hireDate,
    leaveDate: null,
    status: 'ACTIVE',
    remark: remark || null,
    isManager,
    managerStallIds: isManager ? managerStallIds : [],
    userId: null,
    loginCode: null,
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  const employeeAdd = await db.collection(C.employees).add({ data: employee });
  employee._id = employeeAdd._id;

  const employment = {
    employeeId: id,
    stallId: stall.id,
    startDate: hireDate,
    endDate: null,
    monthlySalary,
    remark: remark || null,
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection(C.employments).add({ data: employment });

  let managerUser = null;
  if (isManager) {
    managerUser = await ensureManagerUser(phone, name, managerStallIds);
    await assignStallManagers(managerStallIds, managerUser, name);
    employee.userId = managerUser.id;
    employee.loginCode = managerUser.loginCode || null;
    await db.collection(C.employees).doc(employeeAdd._id).update({
      data: {
        userId: managerUser.id,
        loginCode: employee.loginCode,
        updatedAt: new Date(),
      },
    });
  }

  await recalcMonths(stall.id, monthsFromTo(hireDate.slice(0, 7), currentMonth()));
  await writeHistory({
    entityType: 'EMPLOYEE', entityId: id, stallId: stall.id,
    month: hireDate.slice(0, 7), field: 'create',
    oldValue: null,
    newValue: `${code} ${name}${isManager ? '（档口负责人）' : ''}`,
    reason: remark || null, operatorId: user.id, source: 'MINIAPP',
  });
  return employeeVO(employee, employment, stall.name, managerUser);
}

/** 选中“当前”任职：优先覆盖今天的薪资段，否则取最近开始的一段 */
function pickEmployment(list, date) {
  const sorted = [...list].sort((a, b) =>
    String(b.startDate || '').localeCompare(String(a.startDate || ''))
  );
  const covering = sorted.find(
    (item) => item.startDate <= date && (!item.endDate || item.endDate >= date)
  );
  if (covering) return covering;
  return sorted.find((item) => item.startDate <= date) || sorted[0] || null;
}

/** 关闭某负责人负责的档口（仅匹配 managerUserId） */
async function clearManagedStalls(stallIds, managerUserId) {
  for (const stallId of stallIds) {
    const stall = await getStall(stallId);
    if (stall && managerUserId && Number(stall.managerUserId) === Number(managerUserId)) {
      await db.collection(C.stalls).doc(stall._id).update({
        data: { managerUserId: null, managerName: null, updatedAt: new Date() },
      });
    }
  }
}

/** 编辑员工：基本信息、调薪（薪资段）、离职、负责人设置（管理员） */
async function updateEmployee(event) {
  const user = await requireUser();
  assertAdmin(user);

  const p = event.payload || {};
  const id = Number(p.id);
  if (!id) throw new BizError(40000, '员工 ID 不能为空');

  const employeeRes = await db.collection(C.employees).where({ id }).limit(1).get();
  const employee = employeeRes.data[0];
  if (!employee) throw new BizError(40400, '员工不存在');

  const code = String(employee.code || '').trim();
  const name = String(p.name === undefined ? employee.name : p.name).trim();
  const phone = p.phone === undefined
    ? String(employee.phone || '').trim()
    : String(p.phone || '').trim();
  const remark = p.remark === undefined
    ? String(employee.remark || '').trim()
    : String(p.remark || '').trim();
  if (!name) throw new BizError(40000, '姓名不能为空');
  if (phone && !/^\d{6,20}$/.test(phone)) {
    throw new BizError(40000, '手机号格式不正确');
  }
  const duplicate = await db.collection(C.employees).where({ code }).limit(2).get();
  if (duplicate.data.some((item) => Number(item.id) !== id)) {
    throw new BizError(40900, '工号已存在');
  }

  const employmentRes = await db.collection(C.employments)
    .where({ employeeId: id }).limit(200).get();
  const employments = employmentRes.data;
  if (!employments.length) {
    throw new BizError(40900, '该员工缺少任职记录，请先补录任职');
  }
  const todayStr = today();
  const currentEmployment = pickEmployment(employments, todayStr);

  const nextStatus = String(p.status || employee.status || 'ACTIVE');
  let leaveDate = employee.leaveDate || null;
  if (nextStatus === 'RESIGNED') {
    if (employee.status !== 'RESIGNED') {
      const requested = String(p.leaveDate || todayStr);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(requested)) {
        throw new BizError(40000, '离职日期格式不正确');
      }
      if (requested < employee.hireDate) {
        throw new BizError(40000, '离职日期不能早于入职日期');
      }
      if (requested > todayStr) {
        throw new BizError(40000, '离职日期不能晚于今天');
      }
      leaveDate = requested;
    }
  } else if (employee.status === 'RESIGNED') {
    throw new BizError(40000, '已离职员工不能直接恢复在职，请重新建档');
  }

  // 调薪：关闭当前薪资段，按生效日新增薪资段
  let salaryChanged = false;
  let salaryEffectiveMonth = null;
  let salaryStallId = null;
  if (nextStatus === 'ACTIVE' && p.monthlySalary !== undefined &&
    p.monthlySalary !== null && String(p.monthlySalary).trim() !== '') {
    const salary = Number(p.monthlySalary);
    if (!Number.isFinite(salary) || salary < 0 || salary > 9999999.99) {
      throw new BizError(40000, '月工资标准不正确');
    }
    const oldSalary = Number(currentEmployment.monthlySalary) || 0;
    if (Math.abs(salary - oldSalary) > 0.0001) {
      const effective = String(p.salaryEffectiveDate || todayStr);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effective)) {
        throw new BizError(40000, '调薪生效日期格式不正确');
      }
      if (effective < currentEmployment.startDate) {
        throw new BizError(40000, '调薪生效日期不能早于当前任职开始日期');
      }
      if (currentEmployment.endDate && effective > currentEmployment.endDate) {
        throw new BizError(40000, '调薪生效日期不能晚于当前任职结束日期');
      }
      salaryChanged = true;
      salaryEffectiveMonth = effective.slice(0, 7);
      salaryStallId = Number(currentEmployment.stallId);
      if (effective <= currentEmployment.startDate) {
        await db.collection(C.employments)
          .doc(currentEmployment._id)
          .update({ data: { monthlySalary: salary, updatedAt: new Date() } });
      } else {
        await db.collection(C.employments)
          .doc(currentEmployment._id)
          .update({
            data: { endDate: addDays(effective, -1), updatedAt: new Date() },
          });
        await db.collection(C.employments).add({
          data: {
            employeeId: id,
            stallId: Number(currentEmployment.stallId),
            startDate: effective,
            endDate: currentEmployment.endDate || null,
            monthlySalary: salary,
            remark: remark || '调薪',
            createdBy: user.id,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });
      }
    }
  }

  // 负责人/登录账号
  let nextIsManager = p.isManager === undefined
    ? !!employee.isManager
    : !!p.isManager;
  let nextManagerStallIds = Array.isArray(p.managerStallIds)
    ? [...new Set(p.managerStallIds.map(Number).filter(Boolean))]
    : (Array.isArray(employee.managerStallIds)
      ? employee.managerStallIds.map(Number)
      : []);
  if (nextStatus === 'RESIGNED') nextIsManager = false;

  let managerAccountId = Number(employee.userId) || 0;
  if (!managerAccountId && employee.isManager && employee.phone) {
    const account = await findUserByPhone(String(employee.phone));
    if (account && !isSuperAdmin(account)) managerAccountId = Number(account.id);
  }

  let managerUser = null;
  if (nextIsManager) {
    if (!phone) throw new BizError(40000, '档口负责人必须填写手机号');
    if (!nextManagerStallIds.length) {
      throw new BizError(40000, '请选择负责人负责的档口');
    }
    if (managerAccountId) {
      const managerRes = await db.collection(C.users)
        .where({ id: managerAccountId }).limit(1).get();
      managerUser = managerRes.data[0] || null;
    }
    if (managerUser) {
      await db.collection(C.users).doc(managerUser._id).update({
        data: {
          realName: name,
          phone,
          status: 'ACTIVE',
          stallIds: nextManagerStallIds,
          updatedAt: new Date(),
        },
      });
      managerUser = {
        ...managerUser,
        realName: name,
        phone,
        status: 'ACTIVE',
        stallIds: nextManagerStallIds,
      };
    } else {
      managerUser = await ensureManagerUser(phone, name, nextManagerStallIds);
    }
    const previousIds = (employee.managerStallIds || []).map(Number);
    const removed = previousIds.filter((sid) => !nextManagerStallIds.includes(sid));
    await clearManagedStalls(removed, managerUser.id);
    await assignStallManagers(nextManagerStallIds, managerUser, name);
  } else if (employee.isManager) {
    const managedIds = (employee.managerStallIds || []).map(Number);
    const managedRes = managerAccountId
      ? await db.collection(C.stalls)
        .where({ managerUserId: managerAccountId }).limit(100).get()
      : { data: [] };
    await clearManagedStalls(
      managedIds.concat((managedRes.data || []).map((stall) => Number(stall.id))),
      managerAccountId
    );
    if (managerAccountId) {
      const managerRes = await db.collection(C.users)
        .where({ id: managerAccountId }).limit(1).get();
      const manager = managerRes.data[0];
      if (manager && !isSuperAdmin(manager)) {
        await db.collection(C.users).doc(manager._id).update({
          data: {
            stallIds: [],
            status: nextStatus === 'RESIGNED' ? 'INACTIVE' : 'ACTIVE',
            updatedAt: new Date(),
          },
        });
      }
    }
  }

  const employeeUpdate = {
    name,
    phone: phone || null,
    remark: remark || null,
    status: nextStatus,
    leaveDate: nextStatus === 'RESIGNED' ? leaveDate : null,
    isManager: nextIsManager,
    managerStallIds: nextIsManager ? nextManagerStallIds : [],
    updatedAt: new Date(),
  };
  if (nextIsManager && managerUser) {
    employeeUpdate.userId = managerUser.id;
    employeeUpdate.loginCode = managerUser.loginCode || employee.loginCode || null;
  }
  await db.collection(C.employees).doc(employee._id).update({
    data: employeeUpdate,
  });

  if (nextStatus === 'RESIGNED') {
    for (const employment of employments) {
      if (!employment.endDate || employment.endDate > leaveDate) {
        await db.collection(C.employments).doc(employment._id).update({
          data: { endDate: leaveDate, updatedAt: new Date() },
        });
      }
    }
  }

  // 重算人工：调薪/离职可能回溯历史月份
  const monthSet = new Set([currentMonth()]);
  if (salaryChanged && salaryEffectiveMonth && salaryStallId) {
    monthsFromTo(salaryEffectiveMonth, currentMonth()).forEach((m) => monthSet.add(m));
  }
  if (nextStatus === 'RESIGNED' && leaveDate) {
    monthsFromTo(leaveDate.slice(0, 7), currentMonth()).forEach((m) => monthSet.add(m));
  }
  const stallIds = [...new Set(employments.map((item) => Number(item.stallId)))];
  for (const stallId of stallIds) {
    await recalcMonths(stallId, [...monthSet]);
  }

  const historyStallId = Number(currentEmployment.stallId);
  const stall = await getStall(historyStallId);
  const updatedEmployee = { ...employee, ...employeeUpdate };
  const latestEmployment = pickEmployment(
    (await db.collection(C.employments)
      .where({ employeeId: id }).limit(200).get()).data,
    todayStr
  );
  await writeHistory({
    entityType: 'EMPLOYEE', entityId: id, stallId: historyStallId,
    month: currentMonth(), field: 'update',
    oldValue: `${employee.code} ${employee.name}`,
    newValue: `${code} ${name}${nextStatus === 'RESIGNED' ? '（离职）' : ''}`,
    reason: p.reason || null, operatorId: user.id, source: 'MINIAPP',
  });
  return employeeVO(
    updatedEmployee,
    latestEmployment || currentEmployment,
    stall ? stall.name : null,
    managerUser
  );
}

/** 删除员工及其任职记录（管理员）；有请假记录时拒绝，避免破坏历史 */
async function deleteEmployee(event) {
  const user = await requireUser();
  assertAdmin(user);

  const id = Number(event.payload?.id);
  if (!id) throw new BizError(40000, '员工 ID 不能为空');

  const employeeRes = await db.collection(C.employees)
    .where({ id }).limit(1).get();
  const employee = employeeRes.data[0];
  if (!employee) throw new BizError(40400, '员工不存在');

  const employments = await db.collection(C.employments)
    .where({ employeeId: id }).limit(100).get();
  if (!isSuperAdmin(user)) {
    const allowed = accessibleStallIds(user);
    const readable = employments.data.some((employment) =>
      allowed.includes(Number(employment.stallId))
    );
    if (!readable) throw new BizError(40300, '无权删除该员工');
  }

  const leaveRes = await db.collection(C.leaves)
    .where({ employeeId: id }).limit(1).get();
  if (leaveRes.data[0]) {
    throw new BizError(40900, '该员工已有请假记录，不能删除，请改为停用');
  }

  // 若该员工是档口负责人：停用其登录账号并解除其负责的所有档口
  let managerUserId = Number(employee.userId) || 0;
  if (!managerUserId && employee.phone) {
    const byPhone = await findUserByPhone(String(employee.phone));
    if (byPhone && !isSuperAdmin(byPhone)) {
      managerUserId = Number(byPhone.id);
    }
  }
  if (managerUserId) {
    const managerRes = await db.collection(C.users)
      .where({ id: managerUserId }).limit(1).get();
    const managerUser = managerRes.data[0];
    if (managerUser && !isSuperAdmin(managerUser)) {
      await db.collection(C.users).doc(managerUser._id).update({
        data: { status: 'INACTIVE', stallIds: [], updatedAt: new Date() },
      });
    }
    const managedRes = await db.collection(C.stalls)
      .where({ managerUserId }).limit(100).get();
    for (const stall of managedRes.data) {
      await db.collection(C.stalls).doc(stall._id).update({
        data: { managerUserId: null, managerName: null, updatedAt: new Date() },
      });
    }
  }

  for (const employment of employments.data) {
    await db.collection(C.employments).doc(employment._id).remove();
  }
  await db.collection(C.employees).doc(employee._id).remove();

  const startMonths = employments.data
    .map((employment) => String(employment.startDate || '').slice(0, 7))
    .filter(Boolean)
    .sort();
  if (startMonths.length) {
    const affectedStalls = [...new Set(
      employments.data.map((employment) => Number(employment.stallId))
    )];
    for (const stallId of affectedStalls) {
      await recalcMonths(stallId, monthsFromTo(startMonths[0], currentMonth()));
    }
  }

  await writeHistory({
    entityType: 'EMPLOYEE', entityId: id,
    stallId: employments.data[0] ? employments.data[0].stallId : 0,
    month: today().slice(0, 7), field: 'delete',
    oldValue: `${employee.code} ${employee.name}`, newValue: null,
    reason: String(event.payload?.reason || '').trim() || null,
    operatorId: user.id, source: 'MINIAPP',
  });
  return true;
}

module.exports = {
  'master.expenseItems': expenseItems,
  'master.stalls': stalls,
  'master.schools': schools,
  'master.createSchool': createSchool,
  'master.updateSchool': updateSchool,
  'master.createStall': createStall,
  'master.updateStall': updateStall,
  'master.assignStallManager': assignStallManager,
  'master.clearStallManager': clearStallManager,
  'master.employees': employees,
  'master.manageEmployees': manageEmployees,
  'master.createEmployee': createEmployee,
  'master.updateEmployee': updateEmployee,
  'master.deleteEmployee': deleteEmployee,
};
