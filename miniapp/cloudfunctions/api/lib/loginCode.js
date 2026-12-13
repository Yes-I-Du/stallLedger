const { randomInt } = require('crypto');
const { db, C } = require('./db');

/** 生成唯一 6 位数字登录验证码（仅负责人账号使用） */
async function generateLoginCode() {
  for (let i = 0; i < 30; i += 1) {
    const code = String(randomInt(100000, 1000000));
    const res = await db.collection(C.users)
      .where({ loginCode: code }).limit(1).get();
    if (!res.data[0]) return code;
  }
  throw new Error('生成登录验证码失败');
}

module.exports = { generateLoginCode };
