import type { CategoryId, CategoryMeta, LlmSettings, ModelProvider } from './types';

/**
 * Restrained architectural/financial palette for charts only.
 * List & form icons stay strictly monochrome neutral.
 */
export const EXPENSE_CATEGORIES: CategoryMeta[] = [
  { id: 'food', label: '餐饮', type: 'expense', color: '#18181B', icon: 'utensils' },
  { id: 'housing', label: '居住', type: 'expense', color: '#334155', icon: 'home' },
  { id: 'shopping', label: '购物', type: 'expense', color: '#3B5B8C', icon: 'shopping-bag' },
  { id: 'transport', label: '交通', type: 'expense', color: '#4D7C7B', icon: 'car' },
  { id: 'entertainment', label: '娱乐', type: 'expense', color: '#8C7A6B', icon: 'gamepad' },
  { id: 'health', label: '医疗', type: 'expense', color: '#78716C', icon: 'heart-pulse' },
  { id: 'education', label: '学习', type: 'expense', color: '#64748B', icon: 'book-open' },
  { id: 'other_expense', label: '其他', type: 'expense', color: '#A1A1AA', icon: 'ellipsis' },
];

export const INCOME_CATEGORIES: CategoryMeta[] = [
  { id: 'salary', label: '工资', type: 'income', color: '#15803D', icon: 'briefcase' },
  { id: 'bonus', label: '奖金', type: 'income', color: '#2F6F5E', icon: 'award' },
  { id: 'investment', label: '理财', type: 'income', color: '#3B5B8C', icon: 'trending-up' },
  { id: 'parttime', label: '兼职', type: 'income', color: '#64748B', icon: 'layers' },
  { id: 'refund', label: '退款', type: 'income', color: '#78716C', icon: 'rotate-ccw' },
  { id: 'other_income', label: '其他', type: 'income', color: '#A1A1AA', icon: 'wallet' },
];

export const ALL_CATEGORIES: CategoryMeta[] = [
  ...EXPENSE_CATEGORIES,
  ...INCOME_CATEGORIES,
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = ALL_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>,
);

export const CATEGORY_LABEL_TO_ID: Record<string, CategoryId> = {
  餐饮: 'food',
  吃饭: 'food',
  美食: 'food',
  外卖: 'food',
  咖啡: 'food',
  奶茶: 'food',
  交通: 'transport',
  出行: 'transport',
  打车: 'transport',
  地铁: 'transport',
  公交: 'transport',
  加油: 'transport',
  购物: 'shopping',
  日用: 'shopping',
  服饰: 'shopping',
  数码: 'shopping',
  超市: 'shopping',
  居住: 'housing',
  房租: 'housing',
  水电: 'housing',
  物业: 'housing',
  通讯: 'housing',
  娱乐: 'entertainment',
  电影: 'entertainment',
  游戏: 'entertainment',
  旅游: 'entertainment',
  医疗: 'health',
  健康: 'health',
  看病: 'health',
  买药: 'health',
  学习: 'education',
  教育: 'education',
  书籍: 'education',
  课程: 'education',
  其他支出: 'other_expense',
  工资: 'salary',
  薪资: 'salary',
  奖金: 'bonus',
  红包: 'bonus',
  理财: 'investment',
  分红: 'investment',
  兼职: 'parttime',
  副业: 'parttime',
  退款: 'refund',
  报销: 'refund',
  其他收入: 'other_income',
};

export const INITIAL_PROVIDERS: ModelProvider[] = [
  {
    id: 'xfyun',
    name: '讯飞星辰',
    baseUrl: '/proxy/xfyun/v2',
    apiKey: import.meta.env.VITE_XFYUN_API_KEY ?? '',
    model: 'spark-x2.6-1.7b',
    disableThinking: true,
    useJsonResponseFormat: false,
    consoleUrl: 'https://maas.xfyun.cn/modelSquare',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKey: import.meta.env.VITE_GEMINI_API_KEY ?? '',
    model: 'gemini-2.5-flash-lite',
    disableThinking: false,
    useJsonResponseFormat: true,
    consoleUrl: 'https://aistudio.google.com/app/api-keys',
  },
  {
    id: 'bailian',
    name: '阿里百炼',
    baseUrl: 'https://ws-czbxayaj5j0b45lk.cn-beijing.maas.aliyuncs.com/compatible-mode/v1',
    apiKey: import.meta.env.VITE_BAILIAN_API_KEY ?? '',
    model: 'qwen-turbo',
    disableThinking: true,
    useJsonResponseFormat: false,
    consoleUrl: 'https://bailian.console.aliyun.com/',
  },
];

export const DEFAULT_LLM_SETTINGS: LlmSettings = {
  activeProviderId: 'xfyun',
  providers: INITIAL_PROVIDERS,
};

export const QUICK_EXAMPLES: string[] = [
  '今天吃饭花费 25 元',
  '打车去高铁站 48 块，买了杯咖啡 22',
  '昨天超市买日用品 136.5 元',
  '发本月工资 15800 元',
];
