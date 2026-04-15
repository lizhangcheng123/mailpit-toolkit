/**
 * Mailpit 基础客户端
 *
 * 提供与 Mailpit REST API 交互的核心能力：
 * - 按收件人搜索邮件
 * - 轮询等待邮件到达
 * - 从邮件正文提取验证码
 * - 清空所有邮件
 *
 * 底层原理：
 * 1. Mailpit 是一个 SMTP 测试服务器，监听 1025 端口接收邮件
 * 2. 所有邮件存储在内存中（不会真实发送），可选持久化到 SQLite
 * 3. 通过 8025 端口的 REST API 暴露邮件数据供程序读取
 */

import type { MailpitMessage, MailpitSearchResponse, MailpitClientOptions } from './types';

const DEFAULT_TIMEOUT = 10000;
const DEFAULT_POLL_INTERVAL = 500;
const DEFAULT_FETCH_TIMEOUT = 5000;
const MAX_POLL_INTERVAL = 3000;
const DELETE_RETRY_COUNT = 2;
const DELETE_RETRY_DELAY = 1000;

// 默认验证码正则：支持中英文环境
// 匹配 "code: 123456"、"验证码：123456"、"Code 123456" 以及独立的 6 位数字
const DEFAULT_CODE_PATTERN = /(?:code|验证码|Code)[:：\s]*(\d{6})|\b(\d{6})\b/i;

export class MailpitClient {
  protected baseUrl: string;
  protected timeout: number;
  protected pollInterval: number;
  protected fetchTimeout: number;

  constructor(options: MailpitClientOptions = {}) {
    this.baseUrl = options.baseUrl || process.env.MAILPIT_URL || 'http://localhost:8025';
    this.timeout = options.timeout || DEFAULT_TIMEOUT;
    this.pollInterval = options.pollInterval || DEFAULT_POLL_INTERVAL;
    this.fetchTimeout = options.fetchTimeout || DEFAULT_FETCH_TIMEOUT;
  }

  /**
   * 带超时控制的 fetch 封装
   * 使用 AbortController 防止网络故障时请求卡死
   */
  protected async fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.fetchTimeout);

    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      return res;
    } catch (error: unknown) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error(`Mailpit 请求超时（${this.fetchTimeout}ms）: ${url}`);
      }
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * 搜索发送到指定邮箱的邮件
   *
   * 调用 Mailpit 的 /api/v2/search 接口
   * - kind=to: 按收件人搜索
   * - 返回按时间倒序排列的邮件数组（最新的在前）
   */
  async searchByEmail(email: string): Promise<MailpitMessage[]> {
    const url = `${this.baseUrl}/api/v2/search?kind=to&query=${encodeURIComponent(email)}`;
    const res = await this.fetchWithTimeout(url);
    if (!res.ok) throw new Error(`Mailpit API 错误: ${res.status} ${res.statusText}`);
    const data: MailpitSearchResponse = await res.json();
    return data.items || [];
  }

  /**
   * 获取最新一封邮件（带轮询等待 + 退避策略）
   *
   * 应用发邮件是异步的，可能需要几百毫秒到几秒才到达 Mailpit
   * 首次 500ms 后查询，之后间隔递增（x1.5），最大不超过 3 秒
   */
  async getLatestEmail(email: string, timeoutMs?: number): Promise<MailpitMessage> {
    const timeout = timeoutMs ?? this.timeout;
    const startTime = Date.now();
    let interval = this.pollInterval;

    while (Date.now() - startTime < timeout) {
      const messages = await this.searchByEmail(email);
      if (messages.length > 0) return messages[0];
      await new Promise(resolve => setTimeout(resolve, interval));
      interval = Math.min(interval * 1.5, MAX_POLL_INTERVAL);
    }
    throw new Error(`超时（${timeout}ms）：未收到发送到 ${email} 的邮件`);
  }

  /**
   * 从邮件正文中提取验证码
   *
   * 默认正则支持中英文环境：
   * "code: 123456"、"验证码：123456"、"Code 123456"、独立的 6 位数字
   * 支持传入自定义正则（如 4 位验证码）
   */
  extractCode(message: MailpitMessage, pattern: RegExp = DEFAULT_CODE_PATTERN): string {
    const body = message.Content.Body;
    const match = body.match(pattern);
    if (!match) throw new Error('邮件中未找到验证码');
    return match[1] || match[2] || match[0];
  }

  /**
   * 一步到位：等待最新邮件并提取验证码
   */
  async getVerificationCode(
    email: string,
    timeoutMs?: number,
    codePattern?: RegExp
  ): Promise<string> {
    const message = await this.getLatestEmail(email, timeoutMs);
    return this.extractCode(message, codePattern);
  }

  /**
   * 删除所有邮件（测试清理用）
   *
   * 内置重试机制（默认 2 次），防止偶发网络波动导致清理失败
   */
  async deleteAll(): Promise<void> {
    for (let i = 0; i <= DELETE_RETRY_COUNT; i++) {
      try {
        const res = await this.fetchWithTimeout(
          `${this.baseUrl}/api/v1/messages`,
          { method: 'DELETE' }
        );
        if (res.ok) return;
        if (i === DELETE_RETRY_COUNT) {
          throw new Error(`清理邮件失败: ${res.status} ${res.statusText}`);
        }
      } catch (error) {
        if (i === DELETE_RETRY_COUNT) throw error;
      }
      await new Promise(resolve => setTimeout(resolve, DELETE_RETRY_DELAY));
    }
  }
}
