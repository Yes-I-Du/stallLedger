const { db, C } = require('../lib/db');

const COLLECTIONS = [
  'users', 'schools', 'stalls', 'employees', 'employments', 'expenseItems',
  'revenues', 'monthlyExpenses', 'expenseDailies', 'ledgers', 'leaves',
  'purchaseRequests', 'attachments', 'changeHistories', 'auditLogs', 'configs', 'counters',
];

const EXPENSE_ITEMS = [
  { code: 'COMMISSION', name: '抽点', calcType: 'AUTO_COMMISSION', granularity: 'MONTH', enabledDefault: 1, sortOrder: 10 },
  { code: 'WASH', name: '洗消', calcType: 'MANUAL', granularity: 'MONTH', enabledDefault: 1, sortOrder: 20 },
  { code: 'WATER', name: '水费', calcType: 'MANUAL', granularity: 'MONTH', enabledDefault: 1, sortOrder: 30 },
  { code: 'ELECTRIC', name: '电费', calcType: 'MANUAL', granularity: 'MONTH', enabledDefault: 1, sortOrder: 40 },
  { code: 'GAS', name: '燃气费', calcType: 'MANUAL', granularity: 'MONTH', enabledDefault: 1, sortOrder: 50 },
  { code: 'LABOR', name: '人工', calcType: 'AUTO_LABOR', granularity: 'MONTH', enabledDefault: 1, sortOrder: 60 },
  { code: 'PURCHASE_SCHOOL', name: '学校进货', calcType: 'MANUAL', granularity: 'DAY', enabledDefault: 1, sortOrder: 70 },
  { code: 'PURCHASE_OUT', name: '学校外进货', calcType: 'MANUAL', granularity: 'DAY', enabledDefault: 1, sortOrder: 80 },
  { code: 'OTHER', name: '其他', calcType: 'MANUAL', granularity: 'DAY', enabledDefault: 1, sortOrder: 90 },
];

async function upsertOne(collection, where, data) {
  const col = db.collection(collection);
  const res = await col.where(where).limit(1).get();
  if (res.data[0]) {
    await col.doc(res.data[0]._id).update({ data: { ...data, updatedAt: new Date() } });
    return res.data[0]._id;
  }
  const addRes = await col.add({ data: { ...where, ...data, createdAt: new Date() } });
  return addRes._id;
}

/** 仅当配置不存在时写入，避免覆盖已填写的模板 ID */
async function seedConfigOnce(key, value) {
  const col = db.collection(C.configs);
  const res = await col.where({ key }).limit(1).get();
  if (res.data[0]) return false;
  await col.add({ data: { key, value: JSON.stringify(value), createdAt: new Date() } });
  return true;
}

async function seedExpenseItems() {
  const col = db.collection(C.expenseItems);
  for (const item of EXPENSE_ITEMS) {
    const doc = await col.doc(item.code).get().catch(() => null);
    if (doc && doc.data) {
      await col.doc(item.code).update({ data: item });
    } else {
      await col.add({ data: { _id: item.code, ...item } });
    }
  }
}

/**
 * 自动创建云数据库集合（已存在则跳过）。
 */
async function createCollections() {
  const results = [];
  for (const name of COLLECTIONS) {
    try {
      await db.createCollection(name);
      results.push({ name, created: true });
    } catch (error) {
      results.push({
        name,
        created: false,
        message: error.errMsg || error.message || '已存在或创建失败',
      });
    }
  }
  return { results };
}

async function seed() {
  await seedExpenseItems();

  await seedConfigOnce('subscribe.purchaseStatus', {
    templateId: '',
    page: 'pages/purchase/detail',
    miniprogramState: 'developer',
    fields: {
      thing1: '{requestNo}',
      phrase2: '{statusLabel}',
      time3: '{needDate}',
    },
  });

  const schoolId = await upsertOne(C.schools, { code: 'DEMO' }, {
    id: 1,
    name: '演示学校',
    commissionMode: '18',
    status: 'ACTIVE',
    commissionRates: [{ effectiveMonth: '2020-01', rate: 18 }],
  });

  const stallId = await upsertOne(C.stalls, { schoolId: 1, code: '1-3' }, {
    id: 1,
    canteen: '一食堂',
    name: '3 号档口',
    managerUserId: null,
    managerName: null,
    status: 'OPEN',
  });
  // 明确 id 便于种子数据互相引用
  const stallDoc = await db.collection(C.stalls).where({ schoolId: 1, code: '1-3' }).limit(1).get();
  if (stallDoc.data[0]) {
    await db.collection(C.stalls).doc(stallDoc.data[0]._id).update({ data: { id: 1 } });
  }

  // 不写入任何预置账号：首位微信/手机号登录者自动成为管理员（管理员）；
  // 员工与任职由管理员在小程序「员工管理」中录入，种子数据不再写入演示员工。

  return {
    schoolId,
    stallId: stallDoc.data[0] ? stallDoc.data[0]._id : stallId,
    expenseItems: EXPENSE_ITEMS.length,
  };
}

module.exports = {
  'init.collections': createCollections,
  'init.seed': seed,
};
