## 变更说明

<!-- 说明这次改了什么、为什么改、关联的需求/问题 -->

## 变更类型

- [ ] 新功能（feat）
- [ ] 修复（fix）
- [ ] 重构（refactor）
- [ ] 文档（docs）
- [ ] 构建/配置（chore）

## 影响范围

- [ ] 小程序页面
- [ ] API / 类型定义
- [ ] 云函数 action
- [ ] 数据库集合/索引
- [ ] 文档
- [ ] 仅配置

## 自测清单

- [ ] `cd miniapp && npm run type-check` 通过
- [ ] `cd miniapp && npm run build:mp-weixin` 通过
- [ ] 云函数改动已重新部署（如涉及）
- [ ] 已在模拟器 / 预览二维码验证主要流程
- [ ] 已检查 Mock 模式（如涉及）
- [ ] 相关文档已更新（README / 页面清单 / API 对接说明 / CHANGELOG）

## 截图或录屏

<!-- 涉及 UI 变更时提供 -->

## 安全自查

- [ ] 未提交 `node_modules/`、`dist/`、日志、备份
- [ ] 未提交 AppSecret、云 API Key、数据库密码、`.env.local`、`project.private.config.json`
- [ ] 未提交真实用户手机号、openid 等敏感数据

## Committer 审核清单

- [ ] 代码逻辑与边界条件正确
- [ ] 权限校验在云函数完成（前端隐藏按钮不算权限）
- [ ] 金额/日期/版本号/状态机符合约定
- [ ] 云函数 action 已在 `CLOUD_ACTIONS` 映射并导出
- [ ] 文档与变更一致
- [ ] CI 通过

> 合并方式：**Squash and merge**。团队成员不得自行合并自己的 PR，由 committer 合入。
