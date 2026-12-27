import { config } from '../config.js';

export interface LlmMessage {
  role: 'system' | 'user';
  content: string;
}

export interface LlmProvider {
  readonly isConfigured: boolean;
  complete(messages: LlmMessage[], options?: { json?: boolean; maxTokens?: number; temperature?: number }): Promise<string>;
}

/**
 * Default Groq / OpenAI-compatible HTTP provider.
 * Fails cleanly (throws) on missing key, timeout, rate limit, or non-2xx so callers
 * can immediately fall back to deterministic templates / local rules.
 */
export class GroqProvider implements LlmProvider {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(opts?: { apiKey?: string; model?: string; baseUrl?: string; timeoutMs?: number }) {
    this.apiKey = (opts?.apiKey ?? config.LLM_API_KEY).trim();
    this.model = (opts?.model ?? config.LLM_MODEL).trim();
    this.baseUrl = (opts?.baseUrl ?? config.LLM_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = opts?.timeoutMs ?? config.LLM_TIMEOUT_MS;
  }

  get isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  async complete(
    messages: LlmMessage[],
    options?: { json?: boolean; maxTokens?: number; temperature?: number }
  ): Promise<string> {
    if (!this.isConfigured) {
      throw new Error('LLM API key is not configured');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          max_tokens: options?.maxTokens ?? 120,
          temperature: options?.temperature ?? 0.2,
          ...(options?.json ? { response_format: { type: 'json_object' } } : {})
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        throw new Error(`LLM HTTP ${res.status}`);
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content) {
        throw new Error('LLM returned empty content');
      }
      return content;
    } finally {
      clearTimeout(timer);
    }
  }
}

export const defaultLlmProvider: LlmProvider = new GroqProvider();
