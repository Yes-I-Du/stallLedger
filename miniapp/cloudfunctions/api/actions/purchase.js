const { cloud, db, _, C } = require('../lib/db');
const { BizError } = require('../lib/response');
const {
  requireUser, isSuperAdmin, accessibleStallIds,
  assertReadable, assertWritable, assertVersion, assertAdmin,
} = require('../lib/auth');
const { resolveStalls } = require('../lib/scope');
const { nextId } = require('../lib/id');
const { writeHistory } = require('../lib/audit');
const { notifyPurchaseStatus } = require('../lib/subscribe');
const { assertAmount, moneyStr, toMoney } = require('../lib/money');
const { syncDailyAggregate } = require('./expense');

const S = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  CONFIRMED: 'CONFIRMED',
  PURCHASED: 'PURCHASED',
  POSTED: 'POSTED',
  CANCELLED: 'CANCELLED',
};
const STATUSES = Object.values(S);
const ITEM_PURCHASE_SCHOOL = 'PURCHASE_SCHOOL';

const ATTACHMENT_BIZ_TYPE = 'PURCHASE_REQUEST';
const MAX_ATTACHMENTS = 9;
const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
const ATTACHMENT_EXT_RE = /\.(jpe?g|png|webp|heic)$/i;

function toVO(doc) {
  return {
    id: doc.id,
    requestNo: doc.requestNo,
    stallId: doc.stallId,
    needDate: doc.needDate,
    expectedDate: doc.expectedDate || null,
    status: doc.status,
    remark: doc.remark || null,
    totalEstAmount: moneyStr(doc.totalEstAmount),
    totalActualAmount: moneyStr(doc.totalActualAmount),
    items: (doc.items || []).map((item) => ({
      id: item.id,
      name: item.name,
      spec: item.spec || null,
      quantity: Number(item.quantity),
      unit: item.unit,
      estPrice: item.estPrice == null ? null : Number(item.estPrice),
      estAmount: item.estAmount == null ? null : Number(item.estAmount),
      actualPrice: item.actualPrice == null ? null : Number(item.actualPrice),
      actualAmount: item.actualAmount == null ? null : Number(item.actualAmount),
      remark: item.remark || null,
    })),
    version: Number(doc.version) || 0,
    createdBy: doc.createdBy,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function getPurchase(id) {
  const res = await db.collection(C.purchaseRequests).where({ id: Number(id) }).limit(1).get();
  return res.data[0] || null;
}

async function listAttachments(purchaseId) {
  const res = await db.collection(C.attachments)
    .where({ bizType: ATTACHMENT_BIZ_TYPE, bizId: Number(purchaseId) })
    .orderBy('createdAt', 'asc')
    .limit(MAX_ATTACHMENTS)
    .get();
  const docs = res.data || [];
  if (!docs.length) return [];

  const urls = {};
  try {
    const temp = await cloud.getTempFileURL({ fileList: docs.map((doc) => doc.fileID) });
    (temp.fileList || []).forEach((file) => {
      if (file.status === 0 && file.tempFileURL) urls[file.fileID] = file.tempFileURL;
    });
  } catch (error) {
    console.warn('[attachments] getTempFileURL failed', error);
  }

  return docs.map((doc) => ({
    id: doc._id,
    fileName: doc.fileName,
    fileID: doc.fileID,
    url: urls[doc.fileID] || '',
    size: Number(doc.size) || 0,
    uploadedBy: doc.uploadedBy,
    createdAt: doc.createdAt,
  }));
}

async function afterChange(id, operatorId) {
  const doc = await getPurchase(id);
  try {
    await notifyPurchaseStatus(doc, { operatorId });
  } catch (error) {
    console.warn('[purchase] notify failed', error);
  }
  return toVO(doc);
}

function assertAttachmentFile(fileID, purchaseId) {
  if (!fileID.startsWith('cloud://')) {
    throw new BizError(40000, '附件地址不合法');
  }
  if (fileID.indexOf(`/attachments/purchase/${Number(purchaseId)}/`) === -1) {
    throw new BizError(40000, '附件地址与报单不匹配');
  }
  if (!ATTACHMENT_EXT_RE.test(fileID)) {
    throw new BizError(40000, '仅支持 jpg/jpeg/png/webp/heic 图片');
  }
}

function requireStatus(doc, expected, message) {
  if (doc.status !== expected) throw new BizError(40900, message);
}

function requireManager(user) {
  assertAdmin(user);
}

function buildItems(lines) {
  if (!Array.isArray(lines) || !lines.length) throw new BizError(40000, '至少填写一项食材');
  return lines.map((line, index) => {
    const name = String(line.name || '').trim();
    if (!name) throw new BizError(40000, '食材名称不能为空');
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) throw new BizError(40000, '数量必须大于 0');
    const unit = String(line.unit || '').trim();
    if (!unit) throw new BizError(40000, '单位不能为空');
    const estPrice = line.estPrice == null || line.estPrice === '' ? null : toMoney(line.estPrice);
    return {
      id: index + 1,
      name,
      spec: line.spec || null,
      quantity,
      unit,
      estPrice,
      estAmount: estPrice == null ? null : toMoney(quantity * estPrice),
      actualPrice: null,
      actualAmount: null,
      remark: line.remark || null,
      sortOrder: index,
    };
  });
}

function totalEst(items) {
  return toMoney(items.reduce((acc, item) => acc + Number(item.estAmount || 0), 0));
}

async function requestNo(needDate) {
  const day = needDate.replace(/-/g, '');
  const seq = await nextId(`purchaseNo-${day}`);
  return `PR-${day}-${String(seq).padStart(3, '0')}`;
}

function dateStrOf(date) {
  return new Date(date.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

async function list(event) {
  const user = await requireUser();
  const q = event.query || {};
  const page = Math.max(1, Number(q.page) || 1);
  const pageSize = Math.min(200, Math.max(1, Number(q.pageSize) || 50));
  const condition = {};
  if (q.stallId) {
    assertReadable(user, q.stallId);
    condition.stallId = Number(q.stallId);
  } else if (!isSuperAdmin(user)) {
    const ids = accessibleStallIds(user);
    if (!ids.length) return { items: [], total: 0, page, pageSize };
    condition.stallId = _.in(ids);
  }
  if (q.status) {
    if (!STATUSES.includes(q.status)) throw new BizError(40000, '报单状态不合法');
    condition.status = q.status;
  }
  if (q.needDateFrom || q.needDateTo) {
    let date = null;
    if (q.needDateFrom) date = _.gte(q.needDateFrom);
    if (q.needDateTo) date = date ? date.and(_.lte(q.needDateTo)) : _.lte(q.needDateTo);
    condition.needDate = date;
  }

  const col = db.collection(C.purchaseRequests);
  const countRes = await col.where(condition).count();
  const listRes = await col.where(condition)
    .orderBy('needDate', 'desc').orderBy('id', 'desc')
    .skip((page - 1) * pageSize).limit(pageSize).get();
  return { items: listRes.data.map(toVO), total: countRes.total, page, pageSize };
}

async function detail(event) {
  const user = await requireUser();
  const p = event.payload || event.query || {};
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);
  const vo = toVO(doc);
  vo.attachments = await listAttachments(doc.id);
  return vo;
}

async function create(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const stalls = await resolveStalls(user, p.stallId);
  const stall = stalls[0];
  if (p.expectedDate && p.expectedDate < p.needDate) {
    throw new BizError(40000, '期望到货日期不能早于需求日期');
  }
  const items = buildItems(p.items);
  const est = totalEst(items);
  const id = await nextId('purchase');
  const no = await requestNo(p.needDate);
  const now = new Date();
  const doc = {
    id, requestNo: no, stallId: stall.id,
    needDate: p.needDate, expectedDate: p.expectedDate || null,
    status: S.DRAFT, remark: p.remark || null, items,
    totalEstAmount: est, totalActualAmount: 0,
    submittedBy: null, submittedAt: null, confirmedBy: null, confirmedAt: null,
    purchasedAt: null, postedAt: null,
    createdBy: user.id, createdAt: now, updatedBy: user.id, updatedAt: now, version: 0,
  };
  await db.collection(C.purchaseRequests).add({ data: doc });
  await writeHistory({
    entityType: 'PURCHASE_REQUEST', entityId: id, stallId: stall.id,
    month: p.needDate.slice(0, 7), field: 'status',
    oldValue: null, newValue: S.DRAFT, reason: null, operatorId: user.id, source: 'MINIAPP',
  });
  return toVO(doc);
}

async function update(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);
  requireStatus(doc, S.DRAFT, '只有草稿可以修改');
  assertVersion(doc.version, p.version);
  if (p.expectedDate && p.expectedDate < p.needDate) {
    throw new BizError(40000, '期望到货日期不能早于需求日期');
  }
  const items = buildItems(p.items);
  const est = totalEst(items);
  const res = await db.collection(C.purchaseRequests)
    .where({ id: doc.id, version: Number(p.version) })
    .update({
      data: {
        needDate: p.needDate, expectedDate: p.expectedDate || null,
        remark: p.remark || null, items, totalEstAmount: est,
        version: _.inc(1), updatedBy: user.id, updatedAt: new Date(),
      },
    });
  if (!res.stats || res.stats.updated === 0) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }
  await writeHistory({
    entityType: 'PURCHASE_REQUEST', entityId: doc.id, stallId: doc.stallId,
    month: p.needDate.slice(0, 7), field: 'totalEstAmount',
    oldValue: moneyStr(doc.totalEstAmount), newValue: est.toFixed(2),
    reason: null, operatorId: user.id, source: 'MINIAPP',
  });
  return toVO(await getPurchase(doc.id));
}

async function transition(doc, status, data, history) {
  const res = await db.collection(C.purchaseRequests)
    .where({ id: doc.id, version: Number(doc.version) })
    .update({ data: { ...data, status, version: _.inc(1), updatedAt: new Date() } });
  if (!res.stats || res.stats.updated === 0) {
    throw new BizError(40900, '数据已被他人修改，请刷新后重试');
  }
  if (history) {
    await writeHistory({
      entityType: 'PURCHASE_REQUEST', entityId: doc.id, stallId: doc.stallId,
      month: doc.needDate.slice(0, 7), field: 'status',
      oldValue: doc.status, newValue: status,
      reason: history.reason || null, operatorId: history.userId, source: 'MINIAPP',
    });
  }
}

async function submit(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);
  requireStatus(doc, S.DRAFT, '只有草稿可以提交');
  await transition(doc, S.SUBMITTED, {
    submittedBy: user.id, submittedAt: new Date(), updatedBy: user.id,
  }, { userId: user.id });
  return afterChange(doc.id, user.id);
}

async function confirm(event) {
  const user = await requireUser();
  requireManager(user);
  const p = event.payload || {};
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);
  requireStatus(doc, S.SUBMITTED, '只有已提交的报单可以确认');
  await transition(doc, S.CONFIRMED, {
    confirmedBy: user.id, confirmedAt: new Date(), updatedBy: user.id,
  }, { userId: user.id });
  return afterChange(doc.id, user.id);
}

async function purchase(event) {
  const user = await requireUser();
  requireManager(user);
  const p = event.payload || {};
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);
  requireStatus(doc, S.CONFIRMED, '只有学校已确认的报单可以回填实际金额');
  if (!Array.isArray(p.items) || !p.items.length) throw new BizError(40000, '回填明细不能为空');

  const items = (doc.items || []).map((item) => {
    const line = p.items.find((x) => Number(x.itemId) === Number(item.id));
    if (!line) return item;
    return {
      ...item,
      actualPrice: line.actualPrice == null || line.actualPrice === ''
        ? null : toMoney(line.actualPrice),
      actualAmount: toMoney(line.actualAmount),
    };
  });
  const totalActual = toMoney(items.reduce((acc, item) => acc + Number(item.actualAmount || 0), 0));
  const purchasedAt = p.purchasedAt ? new Date(p.purchasedAt) : new Date();

  await transition(doc, S.PURCHASED, {
    items, totalActualAmount: totalActual, purchasedAt, updatedBy: user.id,
  }, { userId: user.id });
  return afterChange(doc.id, user.id);
}

async function post(event) {
  const user = await requireUser();
  requireManager(user);
  const p = event.payload || {};
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);
  if (doc.status === S.POSTED) return toVO(doc);

  const existing = await db.collection(C.expenseDailies)
    .where({ purchaseRequestId: doc.id }).limit(1).get();
  if (existing.data[0]) {
    await transition(doc, S.POSTED, { postedAt: new Date(), updatedBy: user.id }, { userId: user.id });
    return toVO(await getPurchase(doc.id));
  }

  requireStatus(doc, S.PURCHASED, '只有已采购的报单可以计入支出');
  const amount = toMoney(doc.totalActualAmount);
  if (amount <= 0) throw new BizError(40000, '实际采购金额必须大于 0');

  const bizDate = doc.purchasedAt ? dateStrOf(new Date(doc.purchasedAt)) : doc.needDate;
  const month = bizDate.slice(0, 7);
  await assertWritable(user, doc.stallId, month, '报单计入支出');

  const expenseId = await nextId('expense');
  const now = new Date();
  await db.collection(C.expenseDailies).add({
    data: {
      id: expenseId, stallId: doc.stallId, bizDate,
      itemCode: ITEM_PURCHASE_SCHOOL, amount,
      remark: `报单 ${doc.requestNo}`,
      purchaseRequestId: doc.id, status: 'ACTIVE', source: 'MINIAPP',
      version: 0, createdBy: user.id, updatedBy: user.id, createdAt: now, updatedAt: now,
    },
  });

  await transition(doc, S.POSTED, { postedAt: now, updatedBy: user.id }, { userId: user.id });
  await syncDailyAggregate(doc.stallId, month, ITEM_PURCHASE_SCHOOL);
  return afterChange(doc.id, user.id);
}

async function cancel(event) {
  const user = await requireUser();
  const p = event.payload || {};
  if (!p.reason || !String(p.reason).trim()) throw new BizError(40000, '取消原因不能为空');
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);
  if (doc.status === S.POSTED) throw new BizError(40900, '已计入支出的报单不能取消');
  if (doc.status === S.CANCELLED) throw new BizError(40900, '报单已取消');
  await transition(doc, S.CANCELLED, { updatedBy: user.id }, { userId: user.id, reason: p.reason });
  return afterChange(doc.id, user.id);
}

async function addAttachment(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);

  const fileID = String(p.fileID || '').trim();
  assertAttachmentFile(fileID, doc.id);
  const size = Number(p.size) || 0;
  if (size > MAX_ATTACHMENT_SIZE) {
    throw new BizError(40000, '单个附件不能超过 10MB');
  }

  const existing = await db.collection(C.attachments)
    .where({ bizType: ATTACHMENT_BIZ_TYPE, bizId: doc.id, fileID })
    .limit(1).get();
  if (existing.data[0]) {
    const item = existing.data[0];
    return {
      id: item._id, fileName: item.fileName, fileID: item.fileID, url: '',
      size: Number(item.size) || 0, uploadedBy: item.uploadedBy, createdAt: item.createdAt,
    };
  }

  const countRes = await db.collection(C.attachments)
    .where({ bizType: ATTACHMENT_BIZ_TYPE, bizId: doc.id }).count();
  if (countRes.total >= MAX_ATTACHMENTS) {
    throw new BizError(40900, `每个报单最多上传 ${MAX_ATTACHMENTS} 个附件`);
  }

  const fileName =
    String(p.fileName || '').trim().slice(0, 120) ||
    fileID.split('/').pop() ||
    '附件';
  const now = new Date();
  const res = await db.collection(C.attachments).add({
    data: {
      bizType: ATTACHMENT_BIZ_TYPE,
      bizId: doc.id,
      fileName,
      fileID,
      size,
      uploadedBy: user.id,
      createdAt: now,
    },
  });
  await writeHistory({
    entityType: 'PURCHASE_REQUEST', entityId: doc.id, stallId: doc.stallId,
    month: doc.needDate.slice(0, 7), field: 'attachment',
    oldValue: null, newValue: fileName, reason: '上传附件',
    operatorId: user.id, source: 'MINIAPP',
  });
  return { id: res._id, fileName, fileID, url: '', size, uploadedBy: user.id, createdAt: now };
}

async function removeAttachment(event) {
  const user = await requireUser();
  const p = event.payload || {};
  const doc = await getPurchase(p.id);
  if (!doc) throw new BizError(40400, '报单不存在');
  assertReadable(user, doc.stallId);

  const attachmentId = String(p.attachmentId || '').trim();
  if (!attachmentId) throw new BizError(40000, '附件 ID 不能为空');
  const res = await db.collection(C.attachments)
    .where({ _id: attachmentId, bizType: ATTACHMENT_BIZ_TYPE, bizId: doc.id })
    .limit(1).get();
  const attachment = res.data[0];
  if (!attachment) throw new BizError(40400, '附件不存在');
  if (Number(attachment.uploadedBy) !== Number(user.id) && !isSuperAdmin(user)) {
    throw new BizError(40300, '只能删除自己上传的附件');
  }

  await db.collection(C.attachments).doc(attachment._id).remove();
  try {
    await cloud.deleteFile({ fileList: [attachment.fileID] });
  } catch (error) {
    console.warn('[attachments] deleteFile failed', attachment.fileID, error);
  }
  await writeHistory({
    entityType: 'PURCHASE_REQUEST', entityId: doc.id, stallId: doc.stallId,
    month: doc.needDate.slice(0, 7), field: 'attachment',
    oldValue: attachment.fileName, newValue: null, reason: '删除附件',
    operatorId: user.id, source: 'MINIAPP',
  });
  return true;
}

module.exports = {
  'purchase.list': list,
  'purchase.detail': detail,
  'purchase.create': create,
  'purchase.update': update,
  'purchase.submit': submit,
  'purchase.confirm': confirm,
  'purchase.purchase': purchase,
  'purchase.post': post,
  'purchase.cancel': cancel,
  'purchase.addAttachment': addAttachment,
  'purchase.removeAttachment': removeAttachment,
};
