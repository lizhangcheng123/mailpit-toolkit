# Mailpit Toolkit

Mailpit 邮件测试工具集，用于 E2E 测试中的邮件验证（验证码提取、链接提取、邮件等待等）。

## 什么是 Mailpit

Mailpit 是一个本地 SMTP 测试服务器。测试环境的应用将邮件发到 Mailpit（而非真实邮箱），Mailpit 拦截并存储这些邮件，测试代码通过 REST API 读取邮件内容。

```
应用(测试环境) --SMTP:1025--> Mailpit --REST:8025--> 测试代码
```

## 快速开始

### 1. 启动 Mailpit

```bash
docker compose up -d
```

启动后可通过 `http://localhost:8025` 访问 Web UI 查看邮件。

### 2. 安装依赖

```bash
npm install
```

### 3. 配置地址

如果 Mailpit 部署在远程服务器，设置环境变量：

```bash
export MAILPIT_URL=http://your-server:8025
```

不设置则默认 `http://localhost:8025`。

## API 一览

### 基础客户端 (MailpitClient)

| 方法 | 说明 |
|------|------|
| `searchByEmail(email)` | 按收件人搜索邮件 |
| `getLatestEmail(email)` | 轮询等待最新邮件（退避策略） |
| `extractCode(message)` | 从邮件正文提取 6 位验证码 |
| `getVerificationCode(email)` | 一步到位：等待邮件 + 提取验证码 |
| `deleteAll()` | 清空所有邮件（带重试） |

### 高级客户端 (MailpitAdvancedClient)

继承基础客户端，额外提供：

| 方法 | 说明 |
|------|------|
| `searchByContent(keyword)` | 按邮件正文关键词搜索 |
| `extractLinks(message)` | 提取邮件中所有链接 |
| `extractLinksByDomain(message, domain)` | 只提取指定域名的链接 |
| `waitForEmailBySubject(email, subject)` | 等待指定标题的邮件 |
| `getResetPasswordLink(email, domain)` | 等待并提取密码重置链接 |
| `getEmailCount(email)` | 获取邮件数量 |
| `waitForEmailCount(email, count)` | 等待收到指定数量的邮件 |

## 使用示例

### 在测试代码中提取验证码

```typescript
import { MailpitClient } from 'mailpit-toolkit';

const mailpit = new MailpitClient();

// 触发发送验证码的操作后...
const code = await mailpit.getVerificationCode('user@example.com');
console.log('验证码:', code);  // "823456"
```

### 提取密码重置链接

```typescript
import { MailpitAdvancedClient } from 'mailpit-toolkit';

const mailpit = new MailpitAdvancedClient();

// 触发重置密码操作后...
const link = await mailpit.getResetPasswordLink('user@example.com', 'ycloud.com');
console.log('重置链接:', link);
```

### 集成 Playwright

```typescript
import { test, expect } from 'mailpit-toolkit/fixture';

test('注册流程', async ({ page, mailpit }) => {
  // 1. 填写注册表单并提交
  await page.fill('#email', 'test@example.com');
  await page.click('#submit');

  // 2. 从 Mailpit 获取验证码
  const code = await mailpit.getVerificationCode('test@example.com');

  // 3. 填入验证码完成注册
  await page.fill('#code', code);
  await page.click('#verify');

  await expect(page.locator('.welcome')).toBeVisible();
});
```

### 等待批量邮件

```typescript
import { MailpitAdvancedClient } from 'mailpit-toolkit';

const mailpit = new MailpitAdvancedClient();

// 批量邀请 3 个成员后...
const messages = await mailpit.waitForEmailCount('admin@example.com', 3, 30000);
console.log(`收到 ${messages.length} 封邀请邮件`);
```

## 附带脚本

### 邮件对比工具

对比测试环境（Mailpit）和生产环境（Gmail）的邮件模板是否一致：

```bash
# 需要设置 Gmail 应用专用密码
export GMAIL_APP_PASSWORD=your-password
npx ts-node src/scripts/compare-emails.ts test@example.com
```

## 项目结构

```
mailpit-toolkit/
├── docker-compose.yml          # Mailpit Docker 配置
├── src/
│   ├── index.ts                # 导出入口
│   ├── client/
│   │   ├── types.ts            # 类型定义
│   │   ├── mailpit-client.ts   # 基础客户端
│   │   └── mailpit-advanced-client.ts  # 高级客户端
│   ├── fixture/
│   │   └── index.ts            # Playwright Fixture
│   ├── scripts/
│   │   └── compare-emails.ts   # 邮件对比脚本
│   └── examples/
│       └── basic-usage.ts      # 使用示例
├── package.json
└── tsconfig.json
```

## 端口说明

| 端口 | 用途 |
|------|------|
| 1025 | SMTP — 测试环境的应用配置 SMTP 服务器指向此端口 |
| 8025 | Web UI + REST API — 人工查看邮件 / 测试代码调用 API |
