/**
 * Mailpit Playwright Fixture
 *
 * 将 MailpitClient 注入为 Playwright fixture，每个测试前自动清空邮件。
 *
 * 使用方式：
 *   import { test, expect } from 'mailpit-toolkit/fixture';
 *   test('验证码登录', async ({ page, mailpit }) => {
 *     const code = await mailpit.getVerificationCode('user@example.com');
 *   });
 *
 * 环境变量：
 *   MAILPIT_URL=http://your-server:8025  （不设置则默认 localhost:8025）
 */

import { test as base } from '@playwright/test';
import { MailpitClient } from '../client/mailpit-client';

type MailpitFixture = {
  mailpit: MailpitClient;
};

export const test = base.extend<MailpitFixture>({
  mailpit: async ({}, use) => {
    const client = new MailpitClient();
    await client.deleteAll();   // 测试前清空，避免上一个测试的邮件干扰
    await use(client);
    // 不在 teardown 清理，由下一个测试的 setup 负责，避免并行竞态
  },
});

export { expect } from '@playwright/test';
