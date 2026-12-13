class BizError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'BizError';
    this.code = code;
  }
}

function ok(data) {
  return { code: 0, message: '操作成功', data: data === undefined ? null : data };
}

function fail(code, message) {
  return { code, message, data: null };
}

module.exports = { BizError, ok, fail };
