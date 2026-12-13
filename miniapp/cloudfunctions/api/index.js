const cloud = require('wx-server-sdk');

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const { BizError } = require('./lib/response');

// 只注册形如 "module.action" 的导出，内部工具函数（如同步汇总）不暴露为 action
const modules = [
  require('./actions/auth'),
  require('./actions/master'),
  require('./actions/revenue'),
  require('./actions/expense'),
  require('./actions/leave'),
  require('./actions/purchase'),
  require('./actions/dashboard'),
  require('./actions/report'),
  require('./actions/init'),
];
const handlers = {};
modules.forEach((mod) => {
  Object.keys(mod).forEach((key) => {
    if (key.includes('.')) handlers[key] = mod[key];
  });
});

exports.main = async (event = {}, context = {}) => {
  const action = event.action;
  const requestId = event.requestId || context.requestId;
  const handler = handlers[action];
  if (!handler) {
    return {
      code: 40400,
      message: `未实现的 action: ${action || '(空)'}`,
      data: null,
      requestId,
    };
  }
  try {
    const data = await handler(event, context);
    return {
      code: 0,
      message: '操作成功',
      data: data === undefined ? null : data,
      requestId,
    };
  } catch (error) {
    if (error instanceof BizError) {
      return { code: error.code, message: error.message, data: null, requestId };
    }
    console.error('[cloud api] unexpected error', action, error);
    return { code: 50000, message: '系统异常', data: null, requestId };
  }
};
