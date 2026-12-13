# API 对接说明

本文档描述小程序端与后端接口的对接关系、契约约定与当前实现状态。

- 接口路径为小程序内部统一路径，cloud 模式下映射到云函数 action；完整映射见 `src/api/request.ts` 的 `CLOUD_ACTIONS`。
- 当前后端为微信云开发：云函数 `api`（action 路由）+ 云数据库 + 云存储；Java 后端已移除。

## 1. 基础信息

| 项目 | 值 |
|---|---|
| 后端模式 | `.env.development` 的 `VITE_APP_BACKEND=cloud`；`VITE_CLOUD_ENV` 指定云环境 |
| 调用方式 | `wx.cloud.callFunction({ name: "api", data: { action, payload, query } })` |
| 认证方式 | 云函数通过 `getWXContext().OPENID` 识别用户，无需 Bearer Token |
| 请求格式 | JSON（`Content-Type: application/json`） |

## 2. 统一响应

成功：

```json
{
  "code": 0,
  "message": "操作成功",
  "data": { }
}
```

失败：

```json
{
  "code": 40101,
  "message": "请求权限错误",
  "details": { },
  "requestId": "..."
}
```

前端在 `src/api/request.ts` 中统一处理：

- `code === 0` → 页面拿到 `data`；
- 其他 `code` → `ApiException`；
- HTTP 401 → 清 token 并回登录页。

**cloud 模式约定（2026-12-13 修正）：**

- URL 中的路径参数（如 `/purchase-requests/12/submit`）会解析为 `{ id: "12" }`，合并进云函数的 `payload` 与 `query`，云函数统一按 `payload.id` 读取。此前路径参数被丢弃，导致报单详情/提交、营收与支出修改等返回“不存在”。
- `GET /expenses/monthly` 云函数返回 `{ items, total }`。
- `GET /revenues/summary` 已接入小程序，用于日营收页与报表的「月 → 日」汇总。

## 3. 接口清单与实现状态

图例：✅ 后端已实现　⏳ 后端待实现　🔒 权限受限

> 更新（2026-12-10）：除 `auth/refresh` 外，小程序依赖的业务接口均已实现并在云端库通过联调。
> 更新（2026-12-11）：cloud 模式为 openid 会话，无 token，`auth/refresh` 不再使用。

### 3.1 认证（`src/api/auth.ts`）

> 游客模式：未登录时前端不调用业务接口；录入、报单详情、报表等操作通过
> `src/utils/login-guard.ts` 打开登录页，登录后回到原页面。

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| POST | `/auth/wechat/login` | 微信登录；系统无管理员时首个登录者自动成为管理员；已有管理员且微信未绑定账号时返回 `needCode: true` | ✅ |
| POST | `/auth/code/login` | 微信登录 + 6 位数字+大小写字母验证码：输入管理员创建负责人时生成的验证码，绑定当前微信 | ✅ |
| GET | `/auth/me` | 当前用户、角色、档口范围 | ✅ |
| PUT | `/auth/profile` | 编辑当前登录人姓名/手机号，并同步负责人员工记录 | ✅ |
| POST | `/auth/logout` | 退出登录 | ✅ |
| POST | `/auth/refresh` | 刷新 token（cloud 模式不再使用） | ⏳ 前端已封装，后端预留未实现 |

### 3.2 日营收（`src/api/revenue.ts`）

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| GET | `/revenues` | 列表；参数 `stallId`、`month`、`dateFrom`、`dateTo`、`status`、`page`、`pageSize` | ✅ |
| POST | `/revenues` | 新增；`stallId`、`bizDate`、`amount`、`remark`、`source` | ✅ |
| PUT | `/revenues/{id}` | 修改；必须带 `version` | ✅ |
| POST | `/revenues/{id}/void` | 作废；`reason` + `version` | ✅ |
| GET | `/revenues/summary` | 月营收合计 + 已录/缺录天数，供「月 → 日」汇总 | ✅ |

后端另有、前端暂未封装：

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| GET | `/revenues/missing` | 缺录日期；仅管理员 | ✅ 🔒 |

### 3.3 主数据（`src/api/master.ts`）

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| GET | `/stalls?mine=true` | 当前用户可见档口；返回 `schoolName`、`canteen`、`displayName`（学校-食堂-档口） | ✅ |
| GET | `/schools` | 学校列表；仅管理员 | ✅ |
| POST | `/schools` | 新增学校（`code`、`name`、`commissionMode`、`commissionRate`）；仅管理员 | ✅ |
| POST | `/schools/:id` | 修改学校（`name`/`code`/`commissionMode`/`commissionRate`/`effectiveMonth`/`status`）；抽点比例按生效月份记录；仅管理员 | ✅ |
| POST | `/stalls` | 新增档口（`schoolId`、`canteen`、`code`、`name`、`status`）；仅管理员 | ✅ |
| POST | `/stalls/:id` | 修改档口食堂/名称/编码/状态（`OPEN`/`CLOSED`）；仅管理员 | ✅ |
| POST | `/stalls/:id/manager` | 设置负责人（`name`、`phone`）；返回 6 位 `loginCode`；仅管理员 | ✅ |
| POST | `/stalls/:id/manager/clear` | 清除负责人；仅管理员 | ✅ |
| GET | `/employees` | 当前档口在职员工（请假等页面使用） | ✅ |
| GET | `/employees/manage` | 员工管理列表；负责人返回 `loginCode`、`accountBound`；仅管理员 | ✅ |
| POST | `/employees` | 新增员工 + 首条任职；工号由后端自动生成 6 位自增编号；负责人（`isManager` + `managerStallIds`）自动生成 6 位数字+字母验证码；仅管理员 | ✅ |
| PUT | `/employees/{id}` | 编辑资料、调薪（按生效日生成薪资段）、离职、负责人设置；工号不可改；仅管理员 | ✅ |
| POST | `/employees/:id/delete` | 删除员工及其任职；有请假记录时拒绝；负责人员工同时停用账号；仅管理员 | ✅ |
| GET | `/expense-items` | 支出项字典 | ✅ |

> 前端本地也有一份 `constants/labels.ts` 字典用于 Mock 与展示；真实数据应以后端为准。

### 3.4 支出（`src/api/expense.ts`）

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| GET | `/expense-items` | 支出项字典 | ✅ |
| GET | `/expenses/monthly` | 月度支出；`stallId`、`month` | ✅ |
| PUT | `/expenses/monthly` | 新增/修改月度手工支出 | ✅ |
| GET | `/expenses/daily` | 日支出列表 | ✅ |
| POST | `/expenses/daily` | 新增日支出 | ✅ |
| PUT | `/expenses/daily/{id}` | 修改日支出；带 `version` | ✅ |
| POST | `/expenses/daily/{id}/void` | 作废日支出；`reason` + `version` | ✅ |

### 3.5 进货报单（`src/api/purchase.ts`）

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| GET | `/purchase-requests` | 报单列表 | ✅ |
| GET | `/purchase-requests/{id}` | 报单详情；返回 `attachments`（含云存储临时 URL） | ✅ |
| POST | `/purchase-requests` | 新建草稿 | ✅ |
| POST | `/purchase-requests/{id}/submit` | 提交学校 | ✅ |
| POST | `/purchase-requests/{id}/confirm` | 学校确认 | ✅ |
| POST | `/purchase-requests/{id}/purchase` | 回填实际采购 | ✅ |
| POST | `/purchase-requests/{id}/post` | 计入日支出 | ✅ |
| POST | `/purchase-requests/{id}/cancel` | 取消 | ✅ |
| POST | `/purchase-requests/{id}/attachments` | 新增附件元数据；`fileID`/`fileName`/`size` | ✅ |
| POST | `/purchase-requests/{id}/attachments/remove` | 删除附件；`attachmentId`，仅上传者或超管 | ✅ |

> 附件流程：客户端 `uni.chooseImage` → `wx.cloud.uploadFile`（`attachments/purchase/{id}/...`）→ 调用新增附件接口写入 `attachments` 集合；云存储为私有权限，展示/预览用详情接口返回的临时 URL。

### 3.6 请假（`src/api/leave.ts`）

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| GET | `/leaves` | 请假列表 | ✅ |
| POST | `/leaves` | 新增；保存即生效 | ✅ |
| PUT | `/leaves/{id}` | 修改；带 `version` | ✅ |
| POST | `/leaves/{id}/cancel` | 取消；`reason` | ✅ |

### 3.7 报表（`src/api/report.ts`）

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| GET | `/dashboard/summary` | 首页汇总：今日/本月营收、支出、利润、待办；`stallId` 按当前录入档口过滤，不传为全部可访问档口 | ✅ |
| GET | `/reports/overview` | 分层汇总：总额 → 学校 → 档口；`month`；管理员看全部，负责人只看自己档口 | ✅ |
| GET | `/reports/monthly-ledger` | 月度账本；`month` | ✅ |

### 3.8 系统

| 方法 | 路径 | 说明 | 后端 |
|---|---|---|---|
| GET | `/health` | 系统健康检查 | ✅（另外 `/api/actuator/health`） |

## 4. 契约约定

### 4.1 金额

- 请求与响应均为**字符串**，两位小数，如 `"2860.00"`。
- 前端提交前用 `Number(value).toFixed(2)` 规范化。
- 展示使用 `utils/format.ts` 的 `formatMoney` / `formatMoneyWithSymbol`。

### 4.2 日期

- 日期：`YYYY-MM-DD`；
- 月份：`YYYY-MM`；
- 时间戳：后端 `Asia/Shanghai`，Jackson 输出 `yyyy-MM-dd HH:mm:ss`（部分 VO 使用 ISO）。

### 4.3 乐观锁

修改类请求必须携带当前 `version`：

```json
{ "amount": "3000.00", "remark": "调整", "version": 0 }
```

成功后返回新 `version`，前端保存到本地列表。

### 4.4 幂等与重复

同一档口同一天只能有一条有效营收；重复新增返回业务错误（联调实测 `code=40900`，`message=该档口当天已有营收记录`）。

### 4.5 权限

- `SUPER_ADMIN`（管理员）：全局；可管理员工、设置档口负责人、跨月更正/解锁、报单确认；
- `OPERATOR`（档口负责人）：仅自己负责的一个或多个档口，可录入每日营收等日常数据，不可管理员工；
- 普通员工没有账号，不登录小程序；`ADMIN` 角色保留但不再分配。

越权时后端返回 `40101`（如负责人调用员工管理接口）。前端不应自行扩大数据范围。

### 4.6 错误码

前端只依赖 `code !== 0` 与 `message`；具体错误码以云函数返回为准。页面展示 `ApiException.message` 即可。

## 5. 联调记录（2026-12-10）

历史联调记录（2026-12-10，云数据库）：

- 微信 Mock 登录 → 直接返回 token（历史记录：当时为 cloud 模式自动建号 `wang` / 档口 1；2026-12-12 起改为无预置账号、首个登录者为管理员）；
- `/auth/me` → 字段与前端 `Me` 一致；
- `/expense-items` 9 项、`/stalls?mine=true` 返回 `commissionMode`、`/employees` 返回演示员工；
- `/revenues` 列表、汇总、新增、修改（带 `version`）通过；
- `/expenses/monthly`（洗消 500）、`/expenses/daily`（其他 120）写入并触发账本重算；
- `/leaves` 新增请假成功；
- `/purchase-requests` 完整状态机：草稿 → 提交 → 确认 → 回填 → 计入；重复计入幂等；
- `/dashboard/summary` 与 `/reports/monthly-ledger` 返回结果与账本一致：
  营收 7789.99、抽点 1402.20、洗消 500、进货 160、其他 120、支出 2182.20、利润 5607.79。

## 6. 后续接口变更时

1. 用真实后端跑对应页面，核对字段名、金额格式、日期格式。
2. 若字段不一致，以后端 VO 为准改 `src/types/api.ts` 与页面。
3. 更新本文档「实现状态」与 `docs/页面清单.md` 的可用状态。
4. 在 `CHANGELOG.md` 记录。
