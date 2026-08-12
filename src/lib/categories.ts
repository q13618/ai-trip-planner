import type { Category } from '@/db/schema';

export const CATEGORIES: {
  key: Category;
  label: string;
  english: string;
  description: string;
  /** 交给模型的写作侧重，不同分类的文章气质不一样 */
  editorialBrief: string;
  emoji: string;
}[] = [
  {
    key: 'professional',
    label: '专业领域',
    english: 'Professional',
    description: '行业洞察、技术分析、方法论沉淀',
    editorialBrief:
      '面向同行读者，要求论证严谨、有数据和事实支撑、术语准确。可以引用标准、论文、公开数据。避免营销腔，结论要有推导过程。',
    emoji: '🧭',
  },
  {
    key: 'hobby',
    label: '兴趣爱好',
    english: 'Hobby',
    description: '摄影、旅行、美食、运动、收藏……',
    editorialBrief:
      '第一人称、有温度、有画面感。允许个人体验和主观偏好，鼓励细节描写与器材/地点/做法等实操信息。',
    emoji: '🎨',
  },
  {
    key: 'daily',
    label: '当日之需',
    english: 'Daily Needs',
    description: '当下要解决的具体问题、攻略、清单',
    editorialBrief:
      '强实用性。开头直接给结论，正文用清单、步骤、对比表格。读者读完应该能立刻行动。注明信息的时效性与适用范围。',
    emoji: '🧩',
  },
  {
    key: 'news',
    label: '新闻八卦',
    english: 'News & Buzz',
    description: '时事、热点、行业动态与花边',
    editorialBrief:
      '先讲清楚发生了什么（时间、人物、事件），再给背景和多方观点，最后给出你的判断。区分「已确认事实」与「传闻/推测」，未经证实的内容必须标注。',
    emoji: '📰',
  },
];

export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as [Category, ...Category[]];

const byKey = new Map(CATEGORIES.map((c) => [c.key, c]));

export function getCategory(key: string) {
  return byKey.get(key as Category);
}

export function categoryLabel(key: string) {
  return byKey.get(key as Category)?.label ?? key;
}

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && byKey.has(value as Category);
}
