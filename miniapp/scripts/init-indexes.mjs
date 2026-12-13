#!/usr/bin/env node
/**
 * 一键创建微信云开发数据库索引（tcb/updateindex）
 * ---------------------------------------------------------------------
 * 用法（在 miniapp/ 目录）：
 *   WX_APPSECRET=你的AppSecret npm run db:indexes
 *
 * 或把 AppSecret 写入 miniapp/.env.local（已被 .gitignore 忽略）：
 *   WX_APPSECRET=你的AppSecret
 *
 * 可选覆盖：
 *   WX_APPID=wx...       默认读取 project.config.json 的 appid
 *   CLOUD_ENV=cloud1-... 默认读取 .env.development 的 VITE_CLOUD_ENV
 *
 * 说明：
 *   - 索引定义与 docs/云开发部署.md §3 保持一致；
 *   - 同名同结构索引重复执行是幂等的，可反复运行；
 *   - tcb/updateindex 只支持服务端 HTTP 调用，不能放进云函数。
 */

import { readFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** 读取 .env 文件，不覆盖已存在的环境变量 */
function loadEnvFile(name) {
  const path = resolve(root, name)
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!m) continue
    let value = m[2]
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (!process.env[m[1]]) process.env[m[1]] = value
  }
}

loadEnvFile('.env.local')
loadEnvFile('.env.development')

let projectConfig = {}
try {
  projectConfig = JSON.parse(readFileSync(resolve(root, 'project.config.json'), 'utf8'))
} catch {
  // 没有 project.config.json 时必须显式传 WX_APPID
}

const APPID = process.env.WX_APPID || projectConfig.appid
const APPSECRET = process.env.WX_APPSECRET || process.env.WX_SECRET
const ENV_ID =
  process.env.CLOUD_ENV || process.env.VITE_CLOUD_ENV || 'cloud1-d8gqkw8gb29fdb1ec'

/** 索引定义：与 docs/云开发部署.md §3 表格一一对应 */
const INDEXES = {
  users: [
    { name: 'idx_users_openid', unique: false, keys: [{ name: 'openid', direction: '1' }] },
    { name: 'uk_users_username', unique: true, keys: [{ name: 'username', direction: '1' }] },
    { name: 'idx_users_bind_code', unique: false, keys: [{ name: 'bindCode', direction: '1' }] },
    { name: 'idx_users_phone', unique: false, keys: [{ name: 'phone', direction: '1' }] },
  ],
  schools: [
    { name: 'uk_schools_code', unique: true, keys: [{ name: 'code', direction: '1' }] },
  ],
  stalls: [
    {
      name: 'uk_stalls_school_id_code',
      unique: true,
      keys: [
        { name: 'schoolId', direction: '1' },
        { name: 'code', direction: '1' },
      ],
    },
  ],
  employees: [
    { name: 'uk_employees_code', unique: true, keys: [{ name: 'code', direction: '1' }] },
  ],
  revenues: [
    {
      name: 'idx_revenues_stall_id_biz_date',
      unique: false,
      keys: [
        { name: 'stallId', direction: '1' },
        { name: 'bizDate', direction: '1' },
      ],
    },
    { name: 'idx_revenues_status', unique: false, keys: [{ name: 'status', direction: '1' }] },
  ],
  monthlyExpenses: [
    {
      name: 'uk_monthly_expenses_stall_id_month_item_code',
      unique: true,
      keys: [
        { name: 'stallId', direction: '1' },
        { name: 'month', direction: '1' },
        { name: 'itemCode', direction: '1' },
      ],
    },
  ],
  expenseDailies: [
    {
      name: 'idx_expense_dailies_stall_id_biz_date',
      unique: false,
      keys: [
        { name: 'stallId', direction: '1' },
        { name: 'bizDate', direction: '1' },
      ],
    },
    {
      name: 'idx_expense_dailies_purchase_request_id',
      unique: false,
      keys: [{ name: 'purchaseRequestId', direction: '1' }],
    },
  ],
  ledgers: [
    {
      name: 'uk_ledgers_stall_id_month',
      unique: true,
      keys: [
        { name: 'stallId', direction: '1' },
        { name: 'month', direction: '1' },
      ],
    },
  ],
  leaves: [
    {
      name: 'idx_leaves_employee_id_start_date',
      unique: false,
      keys: [
        { name: 'employeeId', direction: '1' },
        { name: 'startDate', direction: '1' },
      ],
    },
    {
      name: 'idx_leaves_stall_id_start_date',
      unique: false,
      keys: [
        { name: 'stallId', direction: '1' },
        { name: 'startDate', direction: '1' },
      ],
    },
  ],
  purchaseRequests: [
    {
      name: 'uk_purchase_requests_request_no',
      unique: true,
      keys: [{ name: 'requestNo', direction: '1' }],
    },
    {
      name: 'idx_purchase_requests_stall_id_need_date',
      unique: false,
      keys: [
        { name: 'stallId', direction: '1' },
        { name: 'needDate', direction: '1' },
      ],
    },
  ],
  attachments: [
    {
      name: 'idx_attachments_biz_type_biz_id',
      unique: false,
      keys: [
        { name: 'bizType', direction: '1' },
        { name: 'bizId', direction: '1' },
      ],
    },
  ],
  changeHistories: [
    {
      name: 'idx_change_histories_entity_type_entity_id',
      unique: false,
      keys: [
        { name: 'entityType', direction: '1' },
        { name: 'entityId', direction: '1' },
      ],
    },
    {
      name: 'idx_change_histories_stall_id_month',
      unique: false,
      keys: [
        { name: 'stallId', direction: '1' },
        { name: 'month', direction: '1' },
      ],
    },
  ],
}

function fail(message) {
  console.error(`\n[失败] ${message}`)
  process.exit(1)
}

async function requestJson(url, options = {}) {
  const res = await fetch(url, options)
  if (!res.ok) fail(`HTTP ${res.status} ${res.statusText}：${url.split('?')[0]}`)
  return res.json()
}

function postJson(url, body) {
  return requestJson(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function getAccessToken() {
  try {
    const stable = await postJson('https://api.weixin.qq.com/cgi-bin/stable_token', {
      grant_type: 'client_credential',
      appid: APPID,
      secret: APPSECRET,
      force_refresh: false,
    })
    if (stable.access_token) return stable.access_token
    if (stable.errcode) {
      console.warn(`  稳定版 access_token 获取失败：${stable.errcode} ${stable.errmsg}`)
    }
  } catch (e) {
    console.warn(`  稳定版 access_token 请求异常：${e.message}`)
  }

  const url =
    'https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential' +
    `&appid=${encodeURIComponent(APPID)}&secret=${encodeURIComponent(APPSECRET)}`
  const data = await requestJson(url)
  if (data.access_token) return data.access_token
  fail(`获取 access_token 失败：${data.errcode || ''} ${data.errmsg || JSON.stringify(data)}`)
}

function isAlreadyExists(errcode, errmsg = '') {
  const text = String(errmsg).toLowerCase()
  return (
    errcode === 85 ||
    errcode === 86 ||
    text.includes('already exists') ||
    text.includes('duplicate') ||
    text.includes('已存在')
  )
}

async function main() {
  console.log('=== 微信云开发索引初始化 ===')
  console.log(`AppID   : ${APPID || '(未配置)'}`)
  console.log(`环境 ID : ${ENV_ID}`)
  console.log(`集合数  : ${Object.keys(INDEXES).length}，索引数：${Object.values(INDEXES).flat().length}\n`)

  if (!APPID) fail('缺少 AppID：请在 project.config.json 填写 appid，或设置 WX_APPID')
  if (!APPSECRET) {
    fail(
      '缺少 AppSecret：\n' +
        '  方式一：WX_APPSECRET=你的AppSecret npm run db:indexes\n' +
        '  方式二：在 miniapp/.env.local 写入 WX_APPSECRET=你的AppSecret\n' +
        '  AppSecret 获取：微信公众平台 → 开发管理 → 开发设置 → AppSecret'
    )
  }
  if (!/^[a-z0-9-]+$/i.test(ENV_ID)) fail(`环境 ID 格式不正确：${ENV_ID}`)

  const token = await getAccessToken()
  const url = `https://api.weixin.qq.com/tcb/updateindex?access_token=${encodeURIComponent(token)}`

  let created = 0
  let skipped = 0
  let failed = 0

  for (const [collection, indexes] of Object.entries(INDEXES)) {
    process.stdout.write(`- ${collection.padEnd(18)}`)
    const data = await postJson(url, {
      env: ENV_ID,
      collection_name: collection,
      create_indexes: indexes,
      drop_indexes: [],
    })

    if (data.errcode === 0) {
      created += indexes.length
      console.log(` ✓ ${indexes.length} 个索引`)
    } else if (isAlreadyExists(data.errcode, data.errmsg)) {
      skipped += indexes.length
      console.log(` = 已存在（${data.errcode} ${data.errmsg}）`)
    } else {
      failed += 1
      console.log(` ✗ ${data.errcode} ${data.errmsg}`)
    }
  }

  console.log(`\n完成：成功 ${created}，已存在 ${skipped}，失败集合 ${failed}`)
  if (failed > 0) {
    console.error(
      '\n排查建议：\n' +
        '  1. 唯一索引创建失败：先检查集合里是否有重复数据\n' +
        '  2. 40164：公众平台开启了 IP 白名单，把本机公网 IP 加入\n' +
        '  3. 40001/42001：AppSecret 不对，重新生成后重试\n' +
        '  4. 其他：到云开发控制台按 docs/云开发部署.md §3.2 手动核对'
    )
    process.exit(1)
  }
}

main().catch((e) => fail(e.message))
