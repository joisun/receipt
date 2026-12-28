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
  /** Restrained editorial chart color */
  color: string;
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

export interface ModelProvider {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  disableThinking?: boolean;
  useJsonResponseFormat?: boolean;
  fetchedModels?: string[];
}

export interface LlmSettings {
  activeProviderId: string;
  providers: ModelProvider[];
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

export interface VoiceSettings extends Pick<ModelProvider, 'baseUrl' | 'apiKey' | 'model' | 'fetchedModels'> {
  mode: 'browser' | 'model';
}
