# stallLedger · 食堂多档口营收记账系统

[![CI](https://github.com/Yes-I-Du/stallLedger/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/Yes-I-Du/stallLedger/actions/workflows/ci.yml)

微信小程序 + 微信云开发（云函数 + 云数据库 + 云存储）实现的食堂多档口经营核算系统。

## 功能

- 学校与档口主数据、抽点模式（18 大包 / 13 模式）、停业/恢复营业
- 日营收录入与月度营收汇总（月 → 日）
- 月度支出、日支出（按日期 → 明细折叠）
- 进货报单：草稿 → 提交 → 确认 → 回填实际金额 → 计入支出
- 员工档案、调薪（薪资段）、离职；工资按任职与请假自动折算
- 请假记录
- 报表：总额 → 学校 → 档口，按日营收下钻
- 管理员 / 档口负责人权限隔离，变更历史留痕

## 目录结构

```text
stallLedger/
├── docs/                     # 需求、ERP 评估、云开发方案、原型
├── miniapp/                  # 微信小程序端（uni-app + Vue3 + TS）
│   ├── cloudfunctions/api/   # 单一云函数：action 路由、权限、账本、工资
│   ├── src/                  # 页面、API、状态、组件、样式
│   └── docs/                 # 开发、接口、页面、联调、部署文档
├── CLAUDE.md                 # 项目约定与文档维护规则
└── README.md
```

## 本地开发

环境要求：Node.js **20.19+**、npm、微信开发者工具。

```bash
cd miniapp
npm install
npm run dev:mp-weixin
```

微信开发者工具导入 **`miniapp/` 根目录**（`project.config.json` 的 `miniprogramRoot` 已指向 `dist/dev/mp-weixin`）。

常用命令：

```bash
npm run type-check       # TypeScript 类型检查
npm run build:mp-weixin  # 生产构建，产物 dist/build/mp-weixin
npm run dev:h5           # H5 预览（仅 Mock 模式）
```

## 云开发

- 云环境：`cloud1-d8gqkw8gb29fdb1ec`
- 云函数：`miniapp/cloudfunctions/api`，单一入口按 `action` 分发
- 配置：`.env.development` / `.env.production` 使用 `VITE_APP_BACKEND=cloud` 与 `VITE_CLOUD_ENV`
- 部署步骤：[miniapp/docs/云开发部署.md](miniapp/docs/云开发部署.md)

## 分支与协作

- `dev`：默认开发分支，已开启分支保护，所有变更通过 PR 合入；
- 功能分支：`feature/<简述>`，从 `dev` 拉出；
- 流程：**PR → Code Review → 修改 → committer（当前仅 `@Yes-I-Du`）Squash 合入**；
- 禁止直接 push 到 `dev`；团队成员不得自行合并自己的 PR；
- CI 会在 PR 与 `dev` push 时运行 `type-check-and-build`；
- 详细规则见 [CONTRIBUTING.md](CONTRIBUTING.md)。

提交前本地必须通过：

```bash
cd miniapp
npm run type-check
npm run build:mp-weixin
```

不要提交 `node_modules/`、`dist/`、`project.private.config.json`、`.env.local`、日志与备份文件（已在 `.gitignore` 中忽略）。

## 文档

- **新成员必读**：`docs/开发入门-从零启动与编译.md`
- 需求规格：`docs/食堂多档口营收记账系统需求规格说明书-v1.1.md`
- ERP 适配评估：`docs/ERP功能评估.md`
- 云开发技术方案：`docs/技术方案-微信云开发.md`
- 小程序说明：`miniapp/README.md`
- 接口与云函数 action：`miniapp/docs/API对接说明.md`
- 页面清单：`miniapp/docs/页面清单.md`
- 联调与发布：`miniapp/docs/联调与发布.md`
