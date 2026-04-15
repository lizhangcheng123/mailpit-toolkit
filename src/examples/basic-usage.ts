/**
 * 基础用法示例
 *
 * 运行：npx ts-node src/examples/basic-usage.ts
 */

import { MailpitClient } from '../client/mailpit-client';
import { MailpitAdvancedClient } from '../client/mailpit-advanced-client';

async function main() {
  const client = new MailpitClient({
    baseUrl: process.env.MAILPIT_URL || 'http://localhost:8025',
  });

  // 示例 1：获取验证码
  console.log('等待验证码邮件...');
  const code = await client.getVerificationCode('user@example.com');
  console.log('验证码:', code);

  // 示例 2：等待密码重置链接
  const advanced = new MailpitAdvancedClient();
  const resetLink = await advanced.getResetPasswordLink(
    'user@example.com',
    'ycloud.com'
  );
  console.log('重置链接:', resetLink);

  // 示例 3：等待批量邮件（如邀请多个成员）
  const messages = await advanced.waitForEmailCount('user@example.com', 3);
  console.log(`收到 ${messages.length} 封邮件`);
}

main().catch(console.error);
