/**
 * 对比测试环境（Mailpit）和生产环境邮件内容
 *
 * 用法：npx ts-node src/scripts/compare-emails.ts <测试环境收件邮箱>
 *
 * 原理：
 * 1. 从 Mailpit 读取测试环境的邮件
 * 2. 从 Gmail 读取生产环境的邮件（IMAP）
 * 3. 去掉动态内容（验证码、token、时间戳），只对比模板结构
 *
 * 环境变量：
 *   MAILPIT_URL       Mailpit 地址，默认 http://localhost:8025
 *   GMAIL_APP_PASSWORD  Gmail 应用专用密码（在 myaccount.google.com/apppasswords 生成）
 */

import Imap from 'imap-simple';
import { MailpitClient } from '../client/mailpit-client';

const PROD_EMAIL = 'your-test@gmail.com';
const PROD_IMAP = {
  host: 'imap.gmail.com',
  port: 993,
  tls: true,
  user: PROD_EMAIL,
  password: process.env.GMAIL_APP_PASSWORD || '',
};

async function getMailpitEmailBody(email: string): Promise<string> {
  const client = new MailpitClient();
  const message = await client.getLatestEmail(email, 10000);
  return message.Content.Body;
}

async function getProdEmailBody(): Promise<string> {
  const connection = await Imap.connect({ imap: PROD_IMAP });
  await connection.openBox('INBOX');
  const messages = await connection.search(
    ['UNSEEN'],
    { bodies: ['TEXT'], markSeen: false }
  );
  connection.end();
  if (messages.length === 0) throw new Error('生产环境未收到邮件');
  return messages[messages.length - 1].parts[0].body;
}

function normalizeBody(body: string): string {
  return body
    .replace(/\b\d{6}\b/g, '{{CODE}}')
    .replace(/token=[\w-]+/g, 'token={{TOKEN}}')
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.Z]+/g, '{{TIMESTAMP}}')
    .trim();
}

async function compareEmails(testEmail: string) {
  console.log('正在获取测试环境邮件（Mailpit）...');
  const testBody = normalizeBody(await getMailpitEmailBody(testEmail));

  console.log('正在获取生产环境邮件（Gmail IMAP）...');
  const prodBody = normalizeBody(await getProdEmailBody());

  console.log('\n===== 测试环境邮件（前 500 字符） =====');
  console.log(testBody.slice(0, 500));
  console.log('\n===== 生产环境邮件（前 500 字符） =====');
  console.log(prodBody.slice(0, 500));

  if (testBody === prodBody) {
    console.log('\n✅ 内容一致：测试环境与生产环境邮件模板相同');
    return;
  }

  console.log('\n❌ 内容不一致，差异如下：');
  const testLines = testBody.split('\n');
  const prodLines = prodBody.split('\n');
  const maxLen = Math.max(testLines.length, prodLines.length);
  for (let i = 0; i < maxLen; i++) {
    if (testLines[i] !== prodLines[i]) {
      console.log(`第 ${i + 1} 行:`);
      console.log(`  测试: ${testLines[i] ?? '(无)'}`);
      console.log(`  生产: ${prodLines[i] ?? '(无)'}`);
    }
  }
}

const testEmailArg = process.argv[2];
if (!testEmailArg) {
  console.error('用法: npx ts-node src/scripts/compare-emails.ts <测试环境收件邮箱>');
  process.exit(1);
}
compareEmails(testEmailArg).catch(console.error);
