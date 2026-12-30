import { buildAIPrompt } from '../data/spreads';
import type { DrawnCard, SpreadConfig, TarotCard } from '../types/tarot';

export interface GeminiConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
}

export const GEMINI_CONFIG_STORAGE_KEY = 'arcana_gemini_config_v1';
export const DEFAULT_GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
export const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';

export const GEMINI_MODEL_PRESETS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', hint: '推荐 · 响应快且解牌细腻' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', hint: '深度推理 · 适合复杂五牌/十牌阵' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', hint: '轻量高速' },
];

const ENV_API_KEY = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() ?? '';
const ENV_MODEL = (import.meta.env.VITE_GEMINI_MODEL as string | undefined)?.trim() ?? '';
const ENV_BASE_URL = (import.meta.env.VITE_GEMINI_API_BASE_URL as string | undefined)?.trim() ?? '';

export function loadGeminiConfig(): GeminiConfig {
  const fallback: GeminiConfig = {
    apiKey: ENV_API_KEY,
    model: ENV_MODEL || DEFAULT_GEMINI_MODEL,
    baseUrl: ENV_BASE_URL || DEFAULT_GEMINI_BASE_URL,
  };

  try {
    const raw = localStorage.getItem(GEMINI_CONFIG_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GeminiConfig>;
    return {
      apiKey: typeof parsed.apiKey === 'string' && parsed.apiKey.trim() ? parsed.apiKey.trim() : fallback.apiKey,
      model: typeof parsed.model === 'string' && parsed.model.trim() ? parsed.model.trim() : fallback.model,
      baseUrl:
        typeof parsed.baseUrl === 'string' && parsed.baseUrl.trim()
          ? parsed.baseUrl.trim().replace(/\/+$/, '')
          : fallback.baseUrl.replace(/\/+$/, ''),
    };
  } catch {
    return fallback;
  }
}

export function saveGeminiConfig(config: GeminiConfig): GeminiConfig {
  const normalized: GeminiConfig = {
    apiKey: config.apiKey.trim(),
    model: config.model.trim() || DEFAULT_GEMINI_MODEL,
    baseUrl: (config.baseUrl.trim() || DEFAULT_GEMINI_BASE_URL).replace(/\/+$/, ''),
  };
  try {
    localStorage.setItem(GEMINI_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function clearGeminiConfig(): void {
  try {
    localStorage.removeItem(GEMINI_CONFIG_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isGeminiConfigured(config?: GeminiConfig): boolean {
  const c = config ?? loadGeminiConfig();
  const isCustomProxy = c.baseUrl !== DEFAULT_GEMINI_BASE_URL && c.baseUrl.startsWith('http');
  return Boolean(c.apiKey.trim() || isCustomProxy);
}

const TAROT_SYSTEM_INSTRUCTION = `你是一位兼具古典塔罗象征功底与现代心理洞察力的中文塔罗解读师。
解读原则：
1. 严格紧扣用户的「占卜问题」与所选「牌阵结构」，不要脱离问题空泛背诵词条。
2. 充分整合正位/逆位差异、大小阿尔卡那比例、元素互动以及相邻牌位之间的因果与张力。
3. 语气温和、清醒、有共情力与边界感，不制造宿命恐慌，强调当事人当下可掌握的选择权与行动杠杆。
4. 使用清晰优雅的 Markdown 分节输出：
   - ### 整体能量与核心结论
   - ### 逐位深度解牌
   - ### 牌面联动与深层洞察
   - ### 给你的行动建议（3 条具体可落地建议）`;

function buildGeminiEndpoint(config: GeminiConfig, streaming: boolean): string {
  const base = (config.baseUrl || DEFAULT_GEMINI_BASE_URL).replace(/\/+$/, '');
  const modelPath = config.model.startsWith('models/') ? config.model : `models/${config.model}`;
  return streaming
    ? `${base}/${modelPath}:streamGenerateContent?alt=sse`
    : `${base}/${modelPath}:generateContent`;
}

function buildHeaders(config: GeminiConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim()) {
    headers['x-goog-api-key'] = config.apiKey.trim();
  }
  return headers;
}

function extractTextFromCandidatePayload(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const data = payload as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const parts = data.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts.map((p) => (typeof p.text === 'string' ? p.text : '')).join('');
}

function formatGeminiError(status: number, bodyText: string): string {
  let apiMessage = '';
  try {
    const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
    apiMessage = parsed.error?.message ?? '';
  } catch {
    apiMessage = bodyText.slice(0, 180);
  }

  if (status === 400 && /API key not valid/i.test(apiMessage)) {
    return 'Gemini API Key 无效，请检查是否复制完整或有额外空格。';
  }
  if (status === 401 || status === 403) {
    return `接口鉴权失败（HTTP ${status}）：${apiMessage || '请检查 API Key 权限或所在区域访问限制。'}`;
  }
  if (status === 404) {
    return `未找到模型或接口路径（HTTP 404）：请确认模型名称（如 gemini-2.5-flash）与 Base URL 是否正确。`;
  }
  if (status === 429) {
    return 'Gemini API 请求达到配额或频率限制（HTTP 429），请稍后再试或切换模型。';
  }
  return `Gemini 请求失败（HTTP ${status}）：${apiMessage || '请检查网络或代理地址设置。'}`;
}

export interface StreamGeminiReadingParams {
  question: string;
  spread: SpreadConfig;
  drawnCards: DrawnCard[];
  cardMap: Record<number, TarotCard>;
  config?: GeminiConfig;
  signal?: AbortSignal;
  onChunk?: (delta: string, fullText: string) => void;
}

export async function streamGeminiTarotReading({
  question,
  spread,
  drawnCards,
  cardMap,
  config: providedConfig,
  signal,
  onChunk,
}: StreamGeminiReadingParams): Promise<string> {
  const config = providedConfig ?? loadGeminiConfig();
  if (!isGeminiConfigured(config)) {
    throw new Error('尚未配置 Gemini API Key 或自定义代理地址，请先在右上角「Gemini AI」中设置。');
  }

  const userPrompt = buildAIPrompt(question, spread, drawnCards, cardMap);
  const requestBody = {
    systemInstruction: {
      parts: [{ text: TAROT_SYSTEM_INSTRUCTION }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.78,
      topP: 0.92,
      maxOutputTokens: 2048,
    },
  };

  let response: Response;
  try {
    response = await fetch(buildGeminiEndpoint(config, true), {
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
      '无法连接到 Gemini 接口，可能是当前网络无法直连 Google API。你可以在「Gemini AI 设置」中填入自定义代理 Base URL。',
    );
  }

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(formatGeminiError(response.status, errText));
  }

  const contentType = response.headers.get('content-type') ?? '';
  // Fallback if a proxy returns regular JSON instead of SSE
  if (!response.body || !contentType.includes('text/event-stream')) {
    const json = await response.json();
    const text = extractTextFromCandidatePayload(json);
    if (text) onChunk?.(text, text);
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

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
        const parsed = JSON.parse(payloadStr);
        const delta = extractTextFromCandidatePayload(parsed);
        if (delta) {
          fullText += delta;
          onChunk?.(delta, fullText);
        }
      } catch {
        // Ignore partial or heartbeat lines
      }
    }
  }

  return fullText;
}

export async function testGeminiConnection(config: GeminiConfig): Promise<{ ok: boolean; message: string }> {
  if (!isGeminiConfigured(config)) {
    return { ok: false, message: '请先填写 API Key 或自定义代理地址。' };
  }

  try {
    const res = await fetch(buildGeminiEndpoint(config, false), {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: '请仅回复：连接成功' }] }],
        generationConfig: { maxOutputTokens: 32, temperature: 0 },
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { ok: false, message: formatGeminiError(res.status, text) };
    }

    const data = await res.json();
    const reply = extractTextFromCandidatePayload(data).trim();
    return {
      ok: true,
      message: reply ? `连接成功（${config.model}）：${reply.slice(0, 40)}` : `连接成功（${config.model}）`,
    };
  } catch {
    return {
      ok: false,
      message: '网络请求失败：无法直连当前 Base URL（如在国内网络，请配置可访问的 Gemini 代理地址）。',
    };
  }
}
