const { db, _, C } = require('../lib/db');
const { requireUser } = require('../lib/auth');
const { resolveStalls } = require('../lib/scope');
const { moneyStr } = require('../lib/money');
const { stallDisplayName } = require('../lib/stall');
const { parseMonth } = require('../lib/time');

function empty(stallId, month) {
  return {
    stallId,
    month,
    revenueTotal: '0.00',
    commissionTotal: '0.00',
    washTotal: '0.00',
    utilityTotal: '0.00',
    laborTotal: '0.00',
    purchaseTotal: '0.00',
    otherTotal: '0.00',
    expenseTotal: '0.00',
    profit: '0.00',
    status: 'OPEN',
    commissionRate: null,
    commissionOverridden: false,
  };
}

function toVO(doc) {
  return {
    stallId: doc.stallId,
    month: doc.month,
    revenueTotal: moneyStr(doc.revenueTotal),
    commissionTotal: moneyStr(doc.commissionTotal),
    washTotal: moneyStr(doc.washTotal),
    utilityTotal: moneyStr(doc.utilityTotal),
    laborTotal: moneyStr(doc.laborTotal),
    purchaseTotal: moneyStr(doc.purchaseTotal),
    otherTotal: moneyStr(doc.otherTotal),
    expenseTotal: moneyStr(doc.expenseTotal),
    profit: moneyStr(doc.profit),
    status: doc.status || 'OPEN',
    commissionRate: doc.commissionRate == null ? null : Number(doc.commissionRate).toFixed(2),
    commissionOverridden: Number(doc.commissionOverridden) === 1,
  };
}

async function monthlyLedger(event) {
  const user = await requireUser();
  const q = event.query || {};
  const month = parseMonth(q.month);
  const stalls = await resolveStalls(user, q.stallId);
  stalls.sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));

  const result = [];
  for (const stall of stalls) {
    const res = await db.collection(C.ledgers)
      .where({ stallId: stall.id, month }).limit(1).get();
    result.push(res.data[0] ? toVO(res.data[0]) : empty(stall.id, month));
  }
  return result;
}

/**
 * 分层营收汇总：总额 → 学校 → 档口。
 * 管理员看全部档口，负责人只看自己负责的档口。
 */
async function overview(event) {
  const user = await requireUser();
  const q = event.query || {};
  const month = parseMonth(q.month);
  const stalls = await resolveStalls(user, null);
  stalls.sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));

  const stallIds = stalls.map((stall) => Number(stall.id));
  const schoolIds = [...new Set(stalls.map((stall) => Number(stall.schoolId)))];
  const [ledgerRes, schoolRes] = await Promise.all([
    stallIds.length
      ? db.collection(C.ledgers)
        .where({ stallId: _.in(stallIds), month }).limit(1000).get()
      : Promise.resolve({ data: [] }),
    schoolIds.length
      ? db.collection(C.schools).where({ id: _.in(schoolIds) }).limit(100).get()
      : Promise.resolve({ data: [] }),
  ]);

  const ledgerByStall = {};
  ledgerRes.data.forEach((doc) => {
    ledgerByStall[Number(doc.stallId)] = toVO(doc);
  });
  const schoolNames = {};
  schoolRes.data.forEach((school) => {
    schoolNames[Number(school.id)] = school.name;
  });

  const groups = new Map();
  for (const stall of stalls) {
    const schoolId = Number(stall.schoolId);
    if (!groups.has(schoolId)) {
      groups.set(schoolId, {
        schoolId,
        schoolName: schoolNames[schoolId] || `学校 ${schoolId}`,
        revenueTotal: 0,
        expenseTotal: 0,
        profit: 0,
        stalls: [],
      });
    }
    const group = groups.get(schoolId);
    const ledger = ledgerByStall[Number(stall.id)] || empty(stall.id, month);
    group.revenueTotal += Number(ledger.revenueTotal);
    group.expenseTotal += Number(ledger.expenseTotal);
    group.profit += Number(ledger.profit);
    group.stalls.push({
      ...ledger,
      stallId: Number(stall.id),
      code: stall.code,
      name: stall.name,
      canteen: stall.canteen || null,
      displayName: stallDisplayName(
        group.schoolName, stall.canteen, stall.name
      ),
      managerName: stall.managerName || null,
    });
  }

  const schools = [...groups.values()].map((group) => ({
    ...group,
    revenueTotal: moneyStr(group.revenueTotal),
    expenseTotal: moneyStr(group.expenseTotal),
    profit: moneyStr(group.profit),
  }));

  const total = schools.reduce((acc, school) => ({
    revenueTotal: acc.revenueTotal + Number(school.revenueTotal),
    expenseTotal: acc.expenseTotal + Number(school.expenseTotal),
    profit: acc.profit + Number(school.profit),
  }), { revenueTotal: 0, expenseTotal: 0, profit: 0 });

  return {
    month,
    total: {
      revenueTotal: moneyStr(total.revenueTotal),
      expenseTotal: moneyStr(total.expenseTotal),
      profit: moneyStr(total.profit),
      stallCount: stalls.length,
    },
    schools,
  };
}

module.exports = {
  'report.monthlyLedger': monthlyLedger,
  'report.overview': overview,
};
