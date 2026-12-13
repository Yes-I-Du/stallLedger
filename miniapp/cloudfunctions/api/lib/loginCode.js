const { randomInt } = require('crypto');
const { db, C } = require('./db');

/**
 * 登录验证码字符集：数字 + 大小写字母。
 * 去掉 0/O、1/l/I 等易混淆字符，仍然满足“数字+大小写字母”的规则。
 */
const CODE_CHARS =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

/** 生成唯一 6 位登录验证码（数字 + 大小写字母） */
async function generateLoginCode() {
  for (let i = 0; i < 50; i += 1) {
    let code = '';
    for (let j = 0; j < 6; j += 1) {
      code += CODE_CHARS[randomInt(0, CODE_CHARS.length)];
    }
    const res = await db.collection(C.users)
      .where({ loginCode: code }).limit(1).get();
    if (!res.data[0]) return code;
  }
  throw new Error('生成登录验证码失败');
}

module.exports = { generateLoginCode };
