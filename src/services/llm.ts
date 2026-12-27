import {
  CATEGORY_LABEL_TO_ID,
  CATEGORY_MAP,
  PROVIDER_PRESETS,
} from '../constants';
import type {
  BillType,
  CategoryId,
  ParsedBillDraft,
  ProviderConfig,
  ProviderId,
} from '../types';
import { getCurrentTimeStr, getTodayDateStr } from '../utils/format';

export interface ParseResult {
  drafts: ParsedBillDraft[];
  latencyMs: number;
  model: string;
}

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}

function buildCompletionsEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/chat/completions')) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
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
    const amountRaw = typeof obj.amount === 'string'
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
  providerId: ProviderId,
  model: string,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
): Record<string, unknown> {
  const preset = PROVIDER_PRESETS[providerId];
  const body: Record<string, unknown> = {
    model,
    messages,
    temperature: 0.1,
    stream: false,
  };
  if (preset.disableThinking) {
    body.enable_thinking = false;
  }
  if (preset.useJsonResponseFormat) {
    body.response_format = { type: 'json_object' };
  }
  return body;
}

async function callChatCompletion(
  providerId: ProviderId,
  config: ProviderConfig,
  messages: Array<{ role: 'system' | 'user'; content: string }>,
): Promise<{ content: string; latencyMs: number }> {
  const apiKey = config.apiKey.trim();
  const baseUrl = config.baseUrl.trim();
  const model = config.model.trim();

  if (!apiKey) {
    throw new Error('尚未填写 API Key，请先到「设置」配置大模型密钥');
  }
  if (!baseUrl || !model) {
    throw new Error('模型 Base URL 或模型名称不能为空');
  }

  const endpoint = buildCompletionsEndpoint(baseUrl);
  const startedAt = performance.now();

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(buildRequestBody(providerId, model, messages)),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(`网络请求失败（可能是跨域 CORS 限制或网络不可达）：${rawMsg}`);
  }

  const latencyMs = Math.round(performance.now() - startedAt);

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = (await response.json()) as {
        error?: { message?: string; code?: string };
        message?: string;
      };
      detail = errJson.error?.message ?? errJson.message ?? '';
    } catch {
      detail = (await response.text()).slice(0, 140);
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(`API Key 无效或未开通该模型权限（HTTP ${response.status}）${detail ? `：${detail}` : ''}`);
    }
    throw new Error(`模型接口报错（HTTP ${response.status}）${detail ? `：${detail}` : ''}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error('模型未返回有效内容');
  }

  return { content, latencyMs };
}

export async function parseBillTextWithLlm(
  text: string,
  providerId: ProviderId,
  config: ProviderConfig,
): Promise<ParseResult> {
  const cleaned = text.trim();
  if (!cleaned) {
    throw new Error('请输入或说出记账内容');
  }
  if (cleaned.length > 300) {
    throw new Error('单次记账文本请控制在 300 字以内');
  }

  const now = new Date();
  const { content, latencyMs } = await callChatCompletion(providerId, config, [
    { role: 'system', content: buildSystemPrompt(now) },
    { role: 'user', content: cleaned },
  ]);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(extractJsonText(content));
  } catch {
    throw new Error('AI 返回格式无法解析，请重试或更换模型');
  }

  const drafts = normalizeDrafts(parsedJson, cleaned, now);
  if (drafts.length === 0) {
    throw new Error('未识别到有效金额，请补充花费或收入金额，例如「午饭 25 元」');
  }

  return {
    drafts,
    latencyMs,
    model: config.model.trim(),
  };
}

export async function testProviderConnection(
  providerId: ProviderId,
  config: ProviderConfig,
): Promise<ConnectionTestResult> {
  const startedAt = performance.now();
  try {
    const { latencyMs } = await callChatCompletion(providerId, config, [
      { role: 'system', content: '只返回 JSON: {"ok":true}' },
      { role: 'user', content: 'ping' },
    ]);
    return {
      ok: true,
      latencyMs,
      message: `连接成功 · ${latencyMs}ms`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - startedAt),
      message: err instanceof Error ? err.message : '连接失败',
    };
  }
}
