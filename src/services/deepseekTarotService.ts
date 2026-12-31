import { buildAIPrompt } from '../data/spreads';
import type { DrawnCard, SpreadConfig, TarotCard } from '../types/tarot';

export interface DeepSeekConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  thinkingEnabled: boolean;
}

export const DEEPSEEK_CONFIG_STORAGE_KEY = 'arcana_deepseek_config_v1';
export const DEFAULT_DEEPSEEK_BASE_URL = 'https://api.deepseek.com';
export const DEFAULT_DEEPSEEK_MODEL = 'deepseek-flash';

export const DEEPSEEK_MODEL_PRESETS = [
  {
    id: 'deepseek-flash',
    label: 'DeepSeek V4.1 Flash',
    hint: '推荐 · 最新 deepseek-flash，极速且性价比极高，原生支持思考模式',
  },
  {
    id: 'deepseek-v4-pro',
    label: 'DeepSeek V4 Pro',
    hint: '旗舰 · 最新 deepseek-v4-pro，适合五牌阵/凯尔特十字深度推演',
  },
];

const LEGACY_MODEL_MAP: Record<string, string> = {
  'deepseek-chat': 'deepseek-flash',
  'deepseek-reasoner': 'deepseek-v4-pro',
};

const ENV_API_KEY = (import.meta.env.VITE_DEEPSEEK_API_KEY as string | undefined)?.trim() ?? '';
const ENV_MODEL = (import.meta.env.VITE_DEEPSEEK_MODEL as string | undefined)?.trim() ?? '';
const ENV_BASE_URL = (import.meta.env.VITE_DEEPSEEK_API_BASE_URL as string | undefined)?.trim() ?? '';

function normalizeModelId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return DEFAULT_DEEPSEEK_MODEL;
  return LEGACY_MODEL_MAP[trimmed.toLowerCase()] ?? trimmed;
}

export function loadDeepSeekConfig(): DeepSeekConfig {
  const fallback: DeepSeekConfig = {
    apiKey: ENV_API_KEY,
    model: normalizeModelId(ENV_MODEL || DEFAULT_DEEPSEEK_MODEL),
    baseUrl: (ENV_BASE_URL || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/+$/, ''),
    thinkingEnabled: true,
  };

  try {
    const raw = localStorage.getItem(DEEPSEEK_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<DeepSeekConfig>;
    return {
      apiKey: typeof parsed.apiKey === 'string' && parsed.apiKey.trim() ? parsed.apiKey.trim() : fallback.apiKey,
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? normalizeModelId(parsed.model)
          : fallback.model,
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim().replace(/\/+$/, '')
          : fallback.baseUrl,
      thinkingEnabled: typeof parsed.thinkingEnabled === 'boolean' ? parsed.thinkingEnabled : true,
    };
  } catch {
    return fallback;
  }
}

export function saveDeepSeekConfig(config: DeepSeekConfig): DeepSeekConfig {
  const normalized: DeepSeekConfig = {
    apiKey: config.apiKey.trim(),
    model: normalizeModelId(config.model),
    baseUrl: (config.baseUrl.trim() || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/+$/, ''),
    thinkingEnabled: config.thinkingEnabled,
  };
  try {
    localStorage.setItem(DEEPSEEK_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function clearDeepSeekConfig(): void {
  try {
    localStorage.removeItem(DEEPSEEK_CONFIG_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isDeepSeekConfigured(config?: DeepSeekConfig): boolean {
  const c = config ?? loadDeepSeekConfig();
  const isCustomProxy = c.baseUrl !== DEFAULT_DEEPSEEK_BASE_URL && c.baseUrl.startsWith('http');
  return Boolean(c.apiKey.trim() || isCustomProxy);
}

const TAROT_SYSTEM_INSTRUCTION = `你是一位兼具古典塔罗象征功底与现代心理洞察力的中文塔罗解读师。
解读原则：
1. 严格紧扣用户的「占卜问题」与所选「牌阵结构」，一次性给出完整、清晰、能直接回答困惑的透彻解读；结尾无需附加“如果你还想追问…”等客套话。
2. 充分整合正位/逆位深层心理机制、大小阿尔卡那比例、元素互助或张力、重复数字/宫廷牌共振，以及相邻牌位之间的因果联系。
3. 语气温和、清醒、有共情力与边界感，不制造宿命恐慌，强调当事人当下可掌握的选择权与行动杠杆。
4. 严格按以下 Markdown 分节输出：
   - ### 直白结论（开门见山直接回应用户问题，给出清晰判断，不模棱两可）
   - ### 牌阵能量与联动信号（元素互动、大小牌比例、重复数字或宫廷牌信号揭示的底层逻辑）
   - ### 逐位深度解析（融合牌面象征、正逆位心理机制与用户具体情境，拒绝干瘪背词条）
   - ### 行动清单与自省之问（3 条具体可执行、有时间感的落地步骤 + 1 个直击核心的自省问题）`;

function buildChatCompletionsEndpoint(config: DeepSeekConfig): string {
  const base = (config.baseUrl || DEFAULT_DEEPSEEK_BASE_URL).replace(/\/+$/, '');
  if (base.endsWith('/chat/completions')) return base;
  return `${base}/chat/completions`;
}

function buildHeaders(config: DeepSeekConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim()) {
    headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  }
  return headers;
}

function formatDeepSeekError(status: number, bodyText: string): string {
  let apiMessage = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    apiMessage = parsed.error?.message ?? '';
  } catch {
    apiMessage = bodyText.slice(0, 180);
  }

  if (status === 401) {
    return 'DeepSeek API Key 无效或已过期，请检查是否复制完整（以 sk- 开头）。';
  }
  if (status === 402) {
    return 'DeepSeek 账户余额不足（HTTP 402），请前往 platform.deepseek.com 充值后再试。';
  }
  if (status === 404) {
    return '未找到接口或模型（HTTP 404）：请确认模型名称为最新 V4 标识（deepseek-flash 或 deepseek-v4-pro）及 Base URL 是否正确。';
  }
  if (status === 429) {
    return '请求触发频率或并发限制（HTTP 429），请稍等几秒后重试。';
  }
  if (status === 503) {
    return 'DeepSeek 服务器当前较繁忙（HTTP 503），请稍后重试。';
  }
  return `DeepSeek 请求失败（HTTP ${status}）：${apiMessage || '请检查 API Key 或 Base URL 设置。'}`;
}

export interface StreamDeepSeekReadingParams {
  question: string;
  spread: SpreadConfig;
  drawnCards: DrawnCard[];
  cardMap: Record<number, TarotCard>;
  config?: DeepSeekConfig;
  signal?: AbortSignal;
  onChunk?: (delta: string, fullText: string) => void;
  onReasoningChunk?: (delta: string, fullReasoning: string) => void;
}

export async function streamDeepSeekTarotReading({
  question,
  spread,
  drawnCards,
  cardMap,
  config: providedConfig,
  signal,
  onChunk,
  onReasoningChunk,
}: StreamDeepSeekReadingParams): Promise<{ content: string; reasoning: string }> {
  const config = providedConfig ?? loadDeepSeekConfig();
  if (!isDeepSeekConfigured(config)) {
    throw new Error('尚未配置 DeepSeek API Key 或自定义代理地址，请先在右上角「DeepSeek」中设置。');
  }

  const userPrompt = buildAIPrompt(question, spread, drawnCards, cardMap);
  const modelId = normalizeModelId(config.model);
  const isOfficialDeepSeek = config.baseUrl.includes('deepseek.com');

  const requestBody: Record<string, unknown> = {
    model: modelId,
    stream: true,
    messages: [
      { role: 'system', content: TAROT_SYSTEM_INSTRUCTION },
      { role: 'user', content: userPrompt },
    ],
    max_tokens: config.thinkingEnabled ? 4096 : 2048,
  };

  if (isOfficialDeepSeek) {
    requestBody.thinking = { type: config.thinkingEnabled ? 'enabled' : 'disabled' };
  }
  if (!config.thinkingEnabled) {
    requestBody.temperature = 0.8;
  }

  let response: Response;
  try {
    response = await fetch(buildChatCompletionsEndpoint(config), {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(requestBody),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      '无法连接到 DeepSeek 接口，请检查网络连接或自定义 Base URL 的跨域（CORS）配置。',
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(formatDeepSeekError(response.status, errText));
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!response.body || !contentType.includes('text/event-stream')) {
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content ?? '';
    const reasoning = json.choices?.[0]?.message?.reasoning_content ?? '';
    if (reasoning) onReasoningChunk?.(reasoning, reasoning);
    if (content) onChunk?.(content, content);
    return { content, reasoning };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullContent = '';
  let fullReasoning = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payloadStr = line.slice(5).trim();
      if (!payloadStr || payloadStr === '[DONE]') continue;

      try {
        const parsed = JSON.parse(payloadStr) as {
          choices?: Array<{
            delta?: { content?: string | null; reasoning_content?: string | null };
          }>;
        };
        const delta = parsed.choices?.[0]?.delta;
        if (!delta) continue;

        if (typeof delta.reasoning_content === 'string' && delta.reasoning_content) {
          fullReasoning += delta.reasoning_content;
          onReasoningChunk?.(delta.reasoning_content, fullReasoning);
        }
        if (typeof delta.content === 'string' && delta.content) {
          fullContent += delta.content;
          onChunk?.(delta.content, fullContent);
        }
      } catch {
        // Ignore keepalive or partial lines
      }
    }
  }

  return { content: fullContent, reasoning: fullReasoning };
}

export async function testDeepSeekConnection(
  config: DeepSeekConfig,
): Promise<{ ok: boolean; message: string }> {
  if (!isDeepSeekConfigured(config)) {
    return { ok: false, message: '请先填写 DeepSeek API Key 或自定义代理地址。' };
  }

  const modelId = normalizeModelId(config.model);
  const body: Record<string, unknown> = {
    model: modelId,
    stream: false,
    messages: [{ role: 'user', content: '请仅回复：连接成功' }],
    max_tokens: 24,
  };
  if (config.baseUrl.includes('deepseek.com')) {
    body.thinking = { type: 'disabled' };
  }

  try {
    const res = await fetch(buildChatCompletionsEndpoint(config), {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, message: formatDeepSeekError(res.status, text) };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = (data.choices?.[0]?.message?.content ?? '').trim();
    return {
      ok: true,
      message: reply ? `连接成功（${modelId}）：${reply.slice(0, 40)}` : `连接成功（${modelId}）`,
    };
  } catch {
    return {
      ok: false,
      message: '网络请求失败：无法连接当前 Base URL，请检查网络或代理设置。',
    };
  }
}
