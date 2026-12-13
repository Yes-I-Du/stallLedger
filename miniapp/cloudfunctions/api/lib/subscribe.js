const { cloud, db, _, C } = require('./db');

const CONFIG_KEY = 'subscribe.purchaseStatus';
const DEFAULT_PAGE = 'pages/purchase/detail';

const STATUS_LABELS = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  CONFIRMED: '学校已确认',
  PURCHASED: '已采购',
  POSTED: '已计入',
  CANCELLED: '已取消',
};

async function getConfig() {
  try {
    const res = await db.collection(C.configs)
      .where({ key: CONFIG_KEY }).limit(1).get();
    const doc = res.data[0];
    if (!doc) return null;
    const value = typeof doc.value === 'string' ? JSON.parse(doc.value) : doc.value;
    if (!value || !value.templateId) return null;
    return {
      templateId: value.templateId,
      page: value.page || DEFAULT_PAGE,
      miniprogramState: value.miniprogramState || 'developer',
      fields: value.fields || {},
    };
  } catch (error) {
    console.warn('[subscribe] read config failed', error);
    return null;
  }
}

function render(template, vars) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) =>
    vars[key] == null ? '' : String(vars[key])
  );
}

async function openidOf(userId) {
  if (!userId) return '';
  const res = await db.collection(C.users)
    .where({ id: Number(userId) }).limit(1).get();
  const user = res.data[0];
  return user && user.openid ? user.openid : '';
}

async function adminOpenids() {
  const res = await db.collection(C.users)
    .where({ status: 'ACTIVE' })
    .limit(100).get();
  return (res.data || [])
    .filter((user) => (user.roles || []).includes('SUPER_ADMIN'))
    .map((user) => user.openid)
    .filter(Boolean);
}

/**
 * 报单状态变更后发送订阅消息。
 * - 模板未配置时静默跳过，不影响业务
 * - 接收人：报单创建人；提交时额外通知管理员/超管
 */
async function notifyPurchaseStatus(doc, options = {}) {
  if (!doc) return { skipped: true, reason: 'NO_DOC' };

  const config = await getConfig();
  if (!config) return { skipped: true, reason: 'TEMPLATE_NOT_CONFIGURED' };

  const vars = {
    requestNo: doc.requestNo,
    statusLabel: STATUS_LABELS[doc.status] || doc.status,
    needDate: doc.needDate,
    expectedDate: doc.expectedDate || '',
    totalEstAmount: doc.totalEstAmount,
    totalActualAmount: doc.totalActualAmount,
    stallId: doc.stallId,
  };

  const data = {};
  Object.entries(config.fields).forEach(([key, template]) => {
    const value = render(template, vars);
    if (value) data[key] = { value };
  });
  if (!Object.keys(data).length) {
    return { skipped: true, reason: 'NO_FIELDS' };
  }

  const recipients = new Set();
  if (doc.status === 'SUBMITTED') {
    (await adminOpenids()).forEach((openid) => recipients.add(openid));
  }
  if (Number(doc.createdBy) !== Number(options.operatorId)) {
    const creatorOpenid = await openidOf(doc.createdBy);
    if (creatorOpenid) recipients.add(creatorOpenid);
  }
  if (!recipients.size) return { skipped: true, reason: 'NO_RECIPIENT' };

  let sent = 0;
  let failed = 0;
  for (const touser of recipients) {
    try {
      const res = await cloud.openapi.subscribeMessage.send({
        touser,
        templateId: config.templateId,
        page: `${config.page}?id=${doc.id}`,
        data,
        miniprogramState: config.miniprogramState,
        lang: 'zh_CN',
      });
      if (res && res.errCode) {
        failed += 1;
        console.warn('[subscribe] send failed', touser, res.errCode, res.errMsg);
      } else {
        sent += 1;
      }
    } catch (error) {
      failed += 1;
      console.warn('[subscribe] send error', touser, error);
    }
  }
  return { sent, failed, total: recipients.size };
}

module.exports = { notifyPurchaseStatus, CONFIG_KEY };
