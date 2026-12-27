export type BillType = 'expense' | 'income';

export type ExpenseCategoryId =
  | 'food'
  | 'transport'
  | 'shopping'
  | 'housing'
  | 'entertainment'
  | 'health'
  | 'education'
  | 'other_expense';

export type IncomeCategoryId =
  | 'salary'
  | 'bonus'
  | 'investment'
  | 'parttime'
  | 'refund'
  | 'other_income';

export type CategoryId = ExpenseCategoryId | IncomeCategoryId;

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  type: BillType;
  color: string;
  softBg: string;
  icon: string;
}

export interface BillRecord {
  id: string;
  type: BillType;
  amount: number;
  category: CategoryId;
  note: string;
  rawText: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time: string;
  createdAt: number;
  updatedAt: number;
  modelUsed?: string;
  parseMs?: number;
}

export type ProviderId = 'xfyun' | 'gemini' | 'bailian' | 'custom';

export interface ProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ProviderPreset {
  id: ProviderId;
  name: string;
  shortName: string;
  badge: string;
  defaultBaseUrl: string;
  altBaseUrl?: string;
  defaultModel: string;
  suggestedModels: string[];
  disableThinking?: boolean;
  useJsonResponseFormat?: boolean;
  consoleUrl?: string;
  keyPlaceholder: string;
}

export interface LlmSettings {
  activeProvider: ProviderId;
  providers: Record<ProviderId, ProviderConfig>;
}

export interface ParsedBillDraft {
  type: BillType;
  amount: number;
  category: CategoryId;
  note: string;
  date: string;
  time: string;
}

export interface PendingEntry {
  id: string;
  rawText: string;
  startedAt: number;
}

export type AppTab = 'record' | 'analytics' | 'settings';

export interface BackupPayload {
  version: 1;
  app: 'bills';
  exportedAt: string;
  records: BillRecord[];
}
