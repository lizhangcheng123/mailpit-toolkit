/**
 * Mailpit 高级客户端
 *
 * 继承基础客户端，扩展以下能力：
 * - 按邮件正文关键词搜索
 * - 提取邮件中的链接（处理 HTML 实体编码）
 * - 等待指定标题的邮件
 * - 提取密码重置链接
 * - 等待指定数量的邮件
 */

import { MailpitClient } from './mailpit-client';
import type { MailpitMessage } from './types';

const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>',
  '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&nbsp;': ' ',
};

function decodeHtmlEntities(html: string): string {
  return html.replace(
    /&(?:amp|lt|gt|quot|nbsp|#39|#x27);/g,
    (entity) => HTML_ENTITIES[entity] || entity
  );
}

export class MailpitAdvancedClient extends MailpitClient {

  /** 按邮件正文关键词搜索 */
  async searchByContent(keyword: string): Promise<MailpitMessage[]> {
    const url = `${this.baseUrl}/api/v2/search?kind=containing&query=${encodeURIComponent(keyword)}`;
    const res = await this.fetchWithTimeout(url);
    if (!res.ok) throw new Error(`Mailpit API 错误: ${res.status} ${res.statusText}`);
    const data = await res.json();
    return data.items || [];
  }

  /** 提取邮件中所有链接（自动处理 HTML 实体编码） */
  extractLinks(message: MailpitMessage): string[] {
    const body = decodeHtmlEntities(message.Content.Body);
    const links = new Set<string>();
    let match;

    const hrefRegex = /href=["'](https?:\/\/[^"']+)["']/g;
    while ((match = hrefRegex.exec(body)) !== null) links.add(match[1]);

    const plainRegex = /https?:\/\/[^\s"'<>]+/g;
    while ((match = plainRegex.exec(body)) !== null) links.add(match[0]);

    return [...links];
  }

  /** 只提取包含指定域名的链接（过滤第三方链接） */
  extractLinksByDomain(message: MailpitMessage, domain: string): string[] {
    return this.extractLinks(message).filter(link => link.includes(domain));
  }

  /** 等待标题含指定关键词的邮件 */
  async waitForEmailBySubject(
    email: string,
    subjectKeyword: string,
    timeoutMs?: number
  ): Promise<MailpitMessage> {
    const timeout = timeoutMs ?? this.timeout;
    const startTime = Date.now();
    let interval = this.pollInterval;

    while (Date.now() - startTime < timeout) {
      const messages = await this.searchByEmail(email);
      const matched = messages.find(msg => {
        const subject = msg.Content.Headers['Subject']?.[0] || '';
        return subject.includes(subjectKeyword);
      });
      if (matched) return matched;
      await new Promise(resolve => setTimeout(resolve, interval));
      interval = Math.min(interval * 1.5, 3000);
    }
    throw new Error(`超时（${timeout}ms）：未收到标题含「${subjectKeyword}」的邮件`);
  }

  /** 等待重置密码邮件并提取重置链接 */
  async getResetPasswordLink(
    email: string,
    domain: string,
    timeoutMs?: number
  ): Promise<string> {
    const message = await this.waitForEmailBySubject(email, '重置密码', timeoutMs);
    const links = this.extractLinksByDomain(message, domain);
    const resetLink = links.find(link => link.includes('reset') || link.includes('token'));
    if (!resetLink) throw new Error('邮件中未找到密码重置链接');
    return resetLink;
  }

  /** 获取指定收件人的邮件数量 */
  async getEmailCount(email: string): Promise<number> {
    return (await this.searchByEmail(email)).length;
  }

  /** 等待收到指定数量的邮件 */
  async waitForEmailCount(
    email: string,
    expectedCount: number,
    timeoutMs?: number
  ): Promise<MailpitMessage[]> {
    const timeout = timeoutMs ?? this.timeout;
    const startTime = Date.now();
    let lastCount = 0;

    while (Date.now() - startTime < timeout) {
      const messages = await this.searchByEmail(email);
      lastCount = messages.length;
      if (lastCount >= expectedCount) return messages;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    throw new Error(`超时（${timeout}ms）：期望 ${expectedCount} 封邮件，实际收到 ${lastCount} 封`);
  }
}
