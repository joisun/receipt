import { CATEGORY_LABEL_TO_ID, CATEGORY_MAP, GEMINI_API_ROOT } from '../constants';
import type { BillType, CategoryId, ModelProvider, ParsedBillDraft, VoiceSettings } from '../types';
import { blobToBase64, toMonoWav } from '../utils/audio';
import { getCurrentTimeStr, getTodayDateStr } from '../utils/format';
import { isAllowedVoiceHttpBase, resolveVoiceRoute, voiceCatalogBase } from '../utils/voice';

export interface ParseResult {
  drafts: ParsedBillDraft[];
  rawText: string;
  latencyMs: number;
  model: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}

export class TranscriptError extends Error {
  readonly transcript: string;

  constructor(message: string, transcript: string) {
    super(message);
    this.name = 'TranscriptError';
    this.transcript = transcript;
  }
}

function normalizeBaseRoot(baseUrl: string): string {
  return baseUrl
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/, '')
    .replace(/\/models$/, '');
}

function buildCompletionsEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${normalizeBaseRoot(trimmed)}/chat/completions`;
}

function buildModelsEndpoint(baseUrl: string): string {
  return `${normalizeBaseRoot(baseUrl)}/models`;
}

function buildSystemPrompt(now: Date): string {
  const today = getTodayDateStr(now);
  const currentTime = getCurrentTimeStr(now);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const weekday = weekdays[now.getDay()];

  return [
    '你是极速中文语音记账解析器。把用户口语化的记账句子提取为结构化 JSON，不要输出任何额外说明或 markdown 代码块。',
    `当前本地时间：${today}（${weekday}）${currentTime}。如果用户说“昨天/前天/上周五”，请换算成准确的 YYYY-MM-DD；未提及日期则用 ${today}；未提及具体时间则用 ${currentTime}。`,
    '严格返回 JSON 对象格式：{"items":[{"type":"expense"|"income","amount":数字,"category":"分类ID","note":"简短干净的消费或收入说明(2-18字)","date":"YYYY-MM-DD","time":"HH:mm"}]}',
    '支出(expense)合法 category 仅限：food(餐饮), transport(交通), shopping(购物), housing(居住/房租水电通讯), entertainment(娱乐/旅游), health(医疗), education(学习), other_expense(其他支出)。',
    '收入(income)合法 category 仅限：salary(工资), bonus(奖金/红包), investment(理财), parttime(兼职), refund(退款/报销), other_income(其他收入)。',
    '如果一句话包含多笔收支，items 数组里返回多条；amount 必须是正数。',
  ].join('\n');
}

function extractJsonText(content: string): string {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  const firstBracket = trimmed.indexOf('[');
  const lastBracket = trimmed.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    return trimmed.slice(firstBracket, lastBracket + 1);
  }
  return trimmed;
}

function normalizeCategory(raw: unknown, type: BillType): CategoryId {
  const str = String(raw ?? '').trim();
  if (str in CATEGORY_MAP) {
    const meta = CATEGORY_MAP[str as CategoryId];
    if (meta.type === type) return meta.id;
  }
  if (str in CATEGORY_LABEL_TO_ID) {
    const mapped = CATEGORY_LABEL_TO_ID[str];
    if (CATEGORY_MAP[mapped].type === type) return mapped;
  }
  for (const [label, id] of Object.entries(CATEGORY_LABEL_TO_ID)) {
    if (str.includes(label) && CATEGORY_MAP[id].type === type) {
      return id;
    }
  }
  return type === 'income' ? 'other_income' : 'other_expense';
}

function normalizeType(raw: unknown): BillType {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'income' || s.includes('收') || s.includes('赚') || s.includes('进账')) {
    return 'income';
  }
  return 'expense';
}

function normalizeDrafts(rawJson: unknown, fallbackText: string, now: Date): ParsedBillDraft[] {
  const list = Array.isArray(rawJson)
    ? rawJson
    : rawJson && typeof rawJson === 'object' && Array.isArray((rawJson as { items?: unknown[] }).items)
      ? (rawJson as { items: unknown[] }).items
      : rawJson && typeof rawJson === 'object'
        ? [rawJson]
        : [];

  const today = getTodayDateStr(now);
  const currentTime = getCurrentTimeStr(now);
  const results: ParsedBillDraft[] = [];

  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const amountRaw =
      typeof obj.amount === 'string'
        ? Number(obj.amount.replace(/[^\d.-]/g, ''))
        : Number(obj.amount);
    if (!Number.isFinite(amountRaw) || amountRaw <= 0) continue;

    const type = normalizeType(obj.type);
    const category = normalizeCategory(obj.category, type);
    const date =
      typeof obj.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.date.trim())
        ? obj.date.trim()
        : today;
    const time =
      typeof obj.time === 'string' && /^\d{2}:\d{2}$/.test(obj.time.trim())
        ? obj.time.trim()
        : currentTime;
    const note =
      typeof obj.note === 'string' && obj.note.trim()
        ? obj.note.trim()
        : fallbackText.slice(0, 24);

    results.push({
      type,
      amount: Math.round(Math.abs(amountRaw) * 100) / 100,
      category,
      note,
      date,
      time,
    });
  }

  return results;
}

function buildRequestBody(
  provider: ModelProvider,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model: provider.model.trim(),
    messages,
    temperature: 0.1,
    stream: false,
  };
  if (provider.disableThinking) {
    body.enable_thinking = false;
  }
  if (provider.useJsonResponseFormat) {
    body.response_format = { type: 'json_object' };
  }
  return body;
}

async function callChatCompletion(
  provider: ModelProvider,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
): Promise<{ content: string; latencyMs: number }> {
  const apiKey = provider.apiKey.trim();
  const baseUrl = provider.baseUrl.trim();
  const model = provider.model.trim();

  if (!baseUrl) {
    throw new Error('请先填写接口地址 (Base URL)');
  }
  if (!apiKey) {
    throw new Error('请先在「设置」填写 API Key');
  }
  if (!model) {
    throw new Error('请先选择或填写模型 ID');
  }

  return postCompletion(baseUrl, apiKey, buildRequestBody(provider, messages));
}

function extractDashScopeText(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const output = (payload as { output?: Record<string, unknown> }).output;
  if (!output) return undefined;

  const sentence = output.sentence as { text?: unknown } | undefined;
  if (typeof sentence?.text === 'string' && sentence.text.trim()) {
    return sentence.text;
  }
  if (typeof output.text === 'string' && output.text.trim()) {
    return output.text;
  }
  const choices = output.choices as Array<{
    message?: { content?: string | Array<{ text?: string }> };
  }> | undefined;
  const content = choices?.[0]?.message?.content;
  if (typeof content === 'string' && content.trim()) {
    return content;
  }
  if (Array.isArray(content)) {
    const joined = content
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
    if (joined) return joined;
  }
  return undefined;
}

function audioFormatFromMime(mime: string): string {
  const sub = mime.split('/')[1]?.split(';')[0]?.trim().toLowerCase();
  return sub || 'webm';
}

async function safeFetch(input: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(`网络请求失败（可能跨域受限或地址不可达）：${rawMsg}`);
  }
}

export async function transcribeAudio(blob: Blob, settings: VoiceSettings): Promise<string> {
  const base = normalizeBaseRoot(settings.baseUrl);
  const model = settings.model.trim();
  const apiKey = settings.apiKey.trim();
  let text: string | undefined;

  const { protocol } = resolveVoiceRoute(settings);
  if (protocol === 'dashscope') {
    // DashScope ASR uses the same workspace and key, but a different API path.
    const root = base.replace(/\/compatible-mode\/v1$/, '');
    const audio = blob.type === 'audio/mp4' ? await toMonoWav(blob) : blob;
    const format = audioFormatFromMime(audio.type);
    const data = `data:${audio.type || `audio/${format}`};base64,${await blobToBase64(audio)}`;
    const response = await safeFetch(`${root}/api/v1/services/aigc/multimodal-generation/generation`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        input: { messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data } }] }] },
        parameters: { format },
      }),
    });
    await checkResponse(response);
    text = extractDashScopeText(await response.json());
  } else if (protocol === 'chat') {
    const audio = blob.type === 'audio/mp4' ? await toMonoWav(blob) : blob;
    const data = `data:${audio.type || 'audio/wav'};base64,${await blobToBase64(audio)}`;
    const result = await postCompletion(base, apiKey, {
      model,
      messages: [{ role: 'user', content: [{ type: 'input_audio', input_audio: { data } }] }],
      asr_options: { language: 'zh', enable_itn: true },
      stream: false,
    });
    text = result.content;
  } else if (protocol === 'transcriptions') {
    const ext = audioFormatFromMime(blob.type);
    const form = new FormData();
    form.append('model', model);
    form.append('file', blob, `voice.${ext}`);
    const response = await safeFetch(`${base}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    await checkResponse(response);
    text = ((await response.json()) as { text?: string }).text;
  } else {
    throw new Error('当前地址与模型没有匹配的语音识别接口，请重新选择');
  }
  if (!text?.trim()) throw new Error('未听清，请重新录音');
  return text.trim();
}

async function checkResponse(response: Response) {
  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.clone().json()) as {
        error?: { message?: string };
        message?: string;
      };
      detail = errJson.error?.message ?? errJson.message ?? '';
    } catch {
      detail = (await response.text()).slice(0, 140);
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(`API Key 无效或无权限（HTTP ${response.status}）${detail ? `：${detail}` : ''}`);
    }
    throw new Error(`接口错误（HTTP ${response.status}）${detail ? `：${detail}` : ''}`);
  }
}

async function postCompletion(baseUrl: string, apiKey: string, body: Record<string, unknown>) {
  const endpoint = buildCompletionsEndpoint(baseUrl);
  const startedAt = performance.now();

  const response = await safeFetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  const latencyMs = Math.round(performance.now() - startedAt);

  await checkResponse(response);

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error('模型未返回有效内容');
  }

  return { content, latencyMs };
}

export async function fetchVoiceModels(voice: VoiceSettings, signal?: AbortSignal) {
  const base = voiceCatalogBase(voice.baseUrl.trim());
  if (base && !isAllowedVoiceHttpBase(base)) {
    throw new Error('语音模型需要 HTTPS 地址（或本站代理/localhost）');
  }
  const models = await fetchProviderModels(base, voice.apiKey, signal);
  return models.filter((model) => {
    const route = resolveVoiceRoute({ ...voice, baseUrl: base, model });
    if (route.protocol === 'unsupported') return false;
    if (base === voice.baseUrl.trim()) return true;
    return route.protocol === resolveVoiceRoute({ ...voice, model }).protocol;
  });
}

export async function fetchProviderModels(
  baseUrl: string,
  apiKey: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const cleanUrl = baseUrl.trim();
  const cleanKey = apiKey.trim();
  if (!cleanUrl) {
    throw new Error('请先填写 Base URL');
  }
  if (!cleanKey) {
    throw new Error('请先填写 API Key');
  }

  const endpoint = buildModelsEndpoint(cleanUrl);
  const useGoogleKeyHeader =
    endpoint.startsWith(GEMINI_API_ROOT) && !endpoint.includes('/openai/');
  const headers: Record<string, string> = useGoogleKeyHeader
    ? { 'x-goog-api-key': cleanKey }
    : { Authorization: `Bearer ${cleanKey}` };

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      signal,
      headers,
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(`拉取模型列表失败（可能跨域受限）：${rawMsg}`);
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(`鉴权失败（HTTP ${response.status}），请检查 API Key`);
    }
    throw new Error(`该端点暂不支持自动拉取模型列表（HTTP ${response.status}），可手动填写模型 ID`);
  }

  const payload = (await response.json()) as {
    data?: Array<{ id?: string }>;
    models?: Array<{ id?: string; name?: string }>;
  };

  const rawItems = Array.isArray(payload.data)
    ? payload.data.map((m) => m.id ?? '')
    : Array.isArray(payload.models)
      ? payload.models.map((m) => m.id ?? m.name ?? '')
      : [];

  const unique = Array.from(
    new Set(
      rawItems
        .map((id) => id.trim().replace(/^models\//, ''))
        .filter((id) => id.length > 0),
    ),
  );

  if (unique.length === 0) {
    throw new Error('未返回可用模型，请手动填写模型 ID');
  }

  return unique.sort((a, b) => a.localeCompare(b));
}

export async function parseBillTextWithLlm(
  text: string,
  provider: ModelProvider,
): Promise<ParseResult> {
  const cleaned = text.trim();
  if (!cleaned) {
    throw new Error('请输入或说出记账内容');
  }
  if (cleaned.length > 300) {
    throw new Error('单次记账文本请控制在 300 字以内');
  }

  const now = new Date();
  const { content, latencyMs } = await callChatCompletion(provider, [
    { role: 'system', content: buildSystemPrompt(now) },
    { role: 'user', content: cleaned },
  ]);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(extractJsonText(content));
  } catch {
    throw new Error('模型返回格式无法解析，请重试或更换模型');
  }

  const drafts = normalizeDrafts(parsedJson, cleaned, now);
  if (drafts.length === 0) {
    throw new Error('未识别到有效金额，请补充金额，如「午饭 25 元」');
  }

  return {
    drafts,
    rawText: cleaned,
    latencyMs,
    model: provider.model.trim(),
  };
}

export async function parseBillAudioWithGemini(
  audio: Blob,
  provider: VoiceSettings,
  options?: { transcribeOnly?: boolean },
): Promise<ParseResult> {
  const apiKey = provider.apiKey.trim();
  const model = provider.model.trim();
  if (!apiKey) {
    throw new Error('请先在「设置」填写 Gemini API Key');
  }
  if (!model) {
    throw new Error('请先选择或填写 Gemini 模型 ID');
  }

  const now = new Date();
  const today = getTodayDateStr(now);
  const currentTime = getCurrentTimeStr(now);
  const prompt = options?.transcribeOnly
    ? '请一字不差地转写这段中文语音，只返回纯 JSON：{"rawText":"用户原话转写","items":[]}'
    : [
        buildSystemPrompt(now),
        '请直接听这段语音，先一字不差地转写用户说的话放到顶层字段 rawText，再把收支记录放到 items 数组。',
        `严格输出 JSON：{"rawText":"用户原话转写","items":[{"type":"expense"|"income","amount":25,"category":"food","note":"午饭","date":"${today}","time":"${currentTime}"}]}`,
      ].join('\n');

  const base = normalizeBaseRoot(provider.baseUrl).replace(/\/openai$/, '');
  const endpoint = `${base}/models/${encodeURIComponent(model)}:generateContent`;
  const startedAt = performance.now();

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: audio.type || 'audio/mp4',
                  data: await blobToBase64(audio),
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      }),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(`语音上传失败（请检查网络）：${rawMsg}`);
  }

  const latencyMs = Math.round(performance.now() - startedAt);
  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.clone().json()) as { error?: { message?: string } };
      detail = errJson.error?.message ?? '';
    } catch {
      detail = (await response.text()).slice(0, 140);
    }
    throw new Error(`Gemini 语音解析失败（HTTP ${response.status}）${detail ? `：${detail}` : ''}`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const content = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) {
    throw new Error('未识别到有效语音内容，请重试');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(extractJsonText(content));
  } catch {
    throw new Error('语音解析结果格式异常，请重试');
  }

  const rawTextCandidate =
    parsedJson &&
    typeof parsedJson === 'object' &&
    typeof (parsedJson as { rawText?: unknown }).rawText === 'string'
      ? (parsedJson as { rawText: string }).rawText.trim()
      : '';

  if (options?.transcribeOnly) {
    if (!rawTextCandidate) {
      throw new Error('未听清语音内容，请重试');
    }
    return {
      drafts: [],
      rawText: rawTextCandidate,
      latencyMs,
      model,
    };
  }

  const rawText = rawTextCandidate || '语音记账';
  const drafts = normalizeDrafts(parsedJson, rawText, now);
  if (drafts.length === 0) {
    if (rawTextCandidate) {
      throw new TranscriptError(
        `听到「${rawTextCandidate}」，未识别到金额，请补充后发送`,
        rawTextCandidate,
      );
    }
    throw new Error('未听清消费金额，请靠近麦克风重试');
  }

  return {
    drafts,
    rawText,
    latencyMs,
    model,
  };
}

export async function testProviderConnection(
  provider: ModelProvider,
): Promise<ConnectionTestResult> {
  const startedAt = performance.now();
  try {
    const { latencyMs } = await callChatCompletion(provider, [
      { role: 'system', content: '只返回 JSON: {"ok":true}' },
      { role: 'user', content: 'ping' },
    ]);
    return {
      ok: true,
      latencyMs,
      message: `连接正常 · ${latencyMs}ms`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - startedAt),
      message: err instanceof Error ? err.message : '连接失败',
    };
  }
}
