# 贡献指南（PR 流程）

本文约定 stallLedger 团队的代码提交、代码评审与合入流程。

## 1. 角色

| 角色 | 人员 | 权限 |
|---|---|---|
| Committer | `@Yes-I-Du`（暂定一人） | 审核 PR、批准、Squash 合入 `dev`、处理分支保护 |
| Contributor | 团队成员 | 从 `dev` 拉功能分支、提交代码、发起 PR、按评审意见修改 |

- **所有代码必须通过 PR 合入 `dev`，禁止直接 push 到 `dev`。**
- 团队成员不得自行合并自己的 PR；合并只能由 committer 执行。
- committer 自己的 PR 也需要走 PR 流程；由于暂只有一名 committer，由其在确认 CI 通过后自行合入。

## 2. 标准流程

```text
同步 dev → 拉功能分支 → 开发/自测 → push → 发起 PR → CI → Code Review
→ 修改并推送 → 复审通过 → Committer Squash 合入 dev → 删除功能分支
```

### 2.1 同步并拉分支

```bash
git checkout dev
git pull origin dev
git checkout -b feature/<简述>
```

分支命名：

- `feature/<简述>`：新功能
- `fix/<简述>`：缺陷修复
- `docs/<简述>`：文档
- `chore/<简述>`：构建/配置

### 2.2 开发与自测

提交前必须通过：

```bash
cd miniapp
npm run type-check
npm run build:mp-weixin
```

涉及云函数的改动，必须在微信开发者工具重新上传部署，并在模拟器/预览中验证。

### 2.3 提交并推送

```bash
git add -A
git commit -m "feat: 简要说明"
git push -u origin feature/<简述>
```

提交信息建议使用 `feat:` / `fix:` / `docs:` / `refactor:` / `chore:` 前缀。

### 2.4 发起 PR

- 目标分支：**`dev`**
- 标题：与变更内容一致，建议 `feat: ...`
- 描述：使用仓库的 PR 模板，填写变更说明、影响范围、自测清单、截图与安全自查
- 指定 reviewer：`@Yes-I-Du`（CODEOWNERS 也会自动请求）
- CI 必须通过（`type-check-and-build`）

### 2.5 Code Review

Reviewer 重点检查：

- 业务逻辑、边界条件、异常处理；
- 权限是否在云函数校验（前端隐藏按钮不算权限）；
- 金额/日期/乐观锁/状态机是否符合约定；
- 云函数 action 是否在 `CLOUD_ACTIONS` 映射并导出；
- 数据库集合/索引是否需要同步；
- 是否包含敏感信息；
- 文档是否同步更新。

Reviewer 会给出：

- **Approve**：可以合入；
- **Request changes**：必须修改后重新请求 review；
- **Comment**：建议或问题，需回复。

### 2.6 根据评审意见修改

- 在**同一功能分支**继续提交，PR 会自动更新；
- 不要新开 PR 覆盖原 PR；
- 修改完成后点击「Re-request review」；
- 所有对话（conversation）需 resolve。

### 2.7 Committer 合入

满足以下条件后，由 committer 合入：

- [ ] CI 通过
- [ ] 至少 1 个 committer approval
- [ ] 所有评审意见已解决
- [ ] 无冲突
- [ ] 文档已更新

合并方式：**Squash and merge**，合并后删除功能分支。

> 合入后 `dev` 会自动触发一次 CI；若失败，committer 负责回滚或立即修复。

## 3. 分支保护约定

`dev` 分支应开启以下保护（由 committer 在 GitHub 设置）：

- Require a pull request before merging
- Require approvals：1
- Dismiss stale pull request approvals when new commits are pushed
- Require status checks to pass：`type-check-and-build`
- Do not allow force pushes
- Do not allow deletions

> **当前限制**：仓库为私有仓库 + GitHub Free，GitHub 分支保护 API 返回 403（需 GitHub Pro 或改为公开仓库）。因此目前通过**团队约定 + CODEOWNERS + CI + committer 审核**执行；committer 在合并前必须人工核对 CI 与 review 状态。升级 GitHub Pro 或改为公开仓库后，应立即开启上述分支保护。

仓库合并设置已调整为：
- 仅允许 **Squash and merge**；
- 合并后自动删除功能分支；
- 禁止 Merge commit 与 Rebase merge。

### 3.1 无分支保护时的可选强制方案

如果必须从技术上保证“只有 committer 能合并”，在**不升级 GitHub Pro**的前提下，可采用：

- 团队成员仓库权限设为 **Read**；
- 成员先 **Fork** 仓库，在自己的 fork 上建分支并推送；
- 从 fork 向 `Yes-I-Du/stallLedger:dev` 发起 PR；
- 只有 committer 拥有 Write/Admin 权限，因此只有 committer 能合并。

代价是成员需要多一步 fork 与同步上游；如果团队人数不多、且都使用 Write 权限，则按本文流程 + committer 人工把关即可。

## 4. 代码与安全约定

- 不提交 `node_modules/`、`dist/`、日志、备份；
- 不提交 AppSecret、云 API Key、数据库密码、`.env.local`、`project.private.config.json`；
- 不提交真实用户手机号、openid 等敏感数据；
- 金额统一两位小数字符串，日期 `YYYY-MM-DD`，修改类接口带 `version`；
- 每次功能变更同步更新相关文档（见 `CLAUDE.md`）。

## 5. 紧急修复

紧急线上问题仍需走 PR，但可以：

1. 在 PR 标题标注 `[hotfix]`；
2. 通知 committer 优先 review；
3. CI 通过、committer 确认后合入；
4. 合入后补全文档与回归验证。

## 6. 相关文档

- 新成员入门：`docs/开发入门-从零启动与编译.md`
- 开发约定：`miniapp/docs/开发指南.md`
- 云函数与接口：`miniapp/docs/API对接说明.md`
- 部署与联调：`miniapp/docs/云开发部署.md`、`miniapp/docs/联调与发布.md`
