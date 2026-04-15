/**
 * Mailpit 邮件消息结构
 * 对应 Mailpit API 返回的 JSON 格式
 */
export interface MailpitMessage {
  ID: string;
  From: { Mailbox: string; Domain: string };
  To: Array<{ Mailbox: string; Domain: string }>;
  Content: {
    Headers: Record<string, string[]>;
    Body: string;
  };
  Created: string;
}

/**
 * Mailpit 搜索 API 响应格式
 */
export interface MailpitSearchResponse {
  total: number;
  count: number;
  start: number;
  items: MailpitMessage[];
}

/**
 * 客户端配置项
 */
export interface MailpitClientOptions {
  /** Mailpit 服务地址，默认读 MAILPIT_URL 环境变量，兜底 http://localhost:8025 */
  baseUrl?: string;
  /** 轮询超时时间（ms），默认 10000 */
  timeout?: number;
  /** 轮询间隔（ms），默认 500 */
  pollInterval?: number;
  /** 单次 HTTP 请求超时（ms），默认 5000 */
  fetchTimeout?: number;
}
