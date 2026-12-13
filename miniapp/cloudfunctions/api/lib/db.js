const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;
const $ = db.command.aggregate;

const C = {
  users: 'users',
  schools: 'schools',
  stalls: 'stalls',
  employees: 'employees',
  employments: 'employments',
  expenseItems: 'expenseItems',
  revenues: 'revenues',
  monthlyExpenses: 'monthlyExpenses',
  expenseDailies: 'expenseDailies',
  ledgers: 'ledgers',
  leaves: 'leaves',
  purchaseRequests: 'purchaseRequests',
  attachments: 'attachments',
  changeHistories: 'changeHistories',
  auditLogs: 'auditLogs',
  configs: 'configs',
  counters: 'counters',
};

module.exports = { cloud, db, _, $, C };
