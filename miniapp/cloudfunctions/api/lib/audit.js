const { db, C } = require('./db');

/**
 * 写业务更改历史（只追加）。
 */
async function writeHistory({
  entityType,
  entityId,
  stallId = null,
  month = null,
  field,
  oldValue = null,
  newValue = null,
  reason = null,
  operatorId = null,
  source = 'MINIAPP',
}) {
  if (String(oldValue ?? '') === String(newValue ?? '')) return;
  await db.collection(C.changeHistories).add({
    data: {
      entityType,
      entityId,
      stallId,
      month,
      fieldName: field,
      oldValue: oldValue == null ? null : String(oldValue),
      newValue: newValue == null ? null : String(newValue),
      reason,
      operatorId,
      operatedAt: new Date(),
      source,
    },
  });
}

module.exports = { writeHistory };
