import {
  pgTable,
  text,
  timestamp,
  integer,
  jsonb,
  uniqueIndex,
  index,
  pgEnum,
  boolean,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

// 主键默认值放在数据库侧（PG13+ 内置 gen_random_uuid），
// 这样迁移脚本、后台 SQL、外部工具插入数据时也不用自己造 id。
const id = () =>
  text('id')
    .primaryKey()
    .default(sql`gen_random_uuid()`);

/** 博客四大分类。中文标签见 src/lib/categories.ts */
export const categoryEnum = pgEnum('category', [
  'professional', // 专业领域
  'hobby', // 兴趣爱好
  'daily', // 当日之需
  'news', // 新闻八卦
]);

export const memberRoleEnum = pgEnum('member_role', ['owner', 'admin', 'author']);
export const postStatusEnum = pgEnum('post_status', ['draft', 'published', 'archived']);
export const generationStatusEnum = pgEnum('generation_status', [
  'queued',
  'researching',
  'writing',
  'succeeded',
  'failed',
]);
export const mediaKindEnum = pgEnum('media_kind', ['image', 'video', 'youtube', 'embed']);
export const mediaOriginEnum = pgEnum('media_origin', ['user', 'web']);

/* ------------------------------------------------------------------ */
/* 账号与会话                                                          */
/* ------------------------------------------------------------------ */

export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email').notNull(),
    displayName: text('display_name'),
    avatarUrl: text('avatar_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('users_email_key').on(t.email)],
);

/** 一次性邮箱验证码。只存哈希，不存明文。 */
export const loginCodes = pgTable(
  'login_codes',
  {
    id: id(),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    attempts: integer('attempts').notNull().default(0),
    requestIp: text('request_ip'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('login_codes_email_idx').on(t.email, t.createdAt)],
);

export const sessions = pgTable(
  'sessions',
  {
    id: id(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    userAgent: text('user_agent'),
  },
  (t) => [
    uniqueIndex('sessions_token_key').on(t.tokenHash),
    index('sessions_user_idx').on(t.userId),
  ],
);

/* ------------------------------------------------------------------ */
/* 多租户                                                              */
/* ------------------------------------------------------------------ */

export const tenants = pgTable(
  'tenants',
  {
    id: id(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    tagline: text('tagline'),
    about: text('about'),
    logoUrl: text('logo_url'),
    accentColor: text('accent_color').default('#2563eb'),
    /** 租户自带的 Gemini Key（留空则回落到平台环境变量） */
    geminiApiKey: text('gemini_api_key'),
    isPublic: boolean('is_public').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('tenants_slug_key').on(t.slug)],
);

export const memberships = pgTable(
  'memberships',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: memberRoleEnum('role').notNull().default('author'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('memberships_tenant_user_key').on(t.tenantId, t.userId),
    index('memberships_user_idx').on(t.userId),
  ],
);

/** 邀请其他人加入某个租户（多租户开放后使用） */
export const invitations = pgTable(
  'invitations',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: memberRoleEnum('role').notNull().default('author'),
    invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('invitations_tenant_email_key').on(t.tenantId, t.email)],
);

/* ------------------------------------------------------------------ */
/* 内容                                                                */
/* ------------------------------------------------------------------ */

export const posts = pgTable(
  'posts',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    subtitle: text('subtitle'),
    excerpt: text('excerpt'),
    /** 正文，Markdown。图片/视频以 ![](url) 和 :::video{url} 形式内嵌 */
    contentMd: text('content_md').notNull().default(''),
    category: categoryEnum('category').notNull(),
    status: postStatusEnum('status').notNull().default('draft'),
    coverImageUrl: text('cover_image_url'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    /** 用户提交的「立意」，即这篇博客想表达什么 */
    thesis: text('thesis'),
    readingMinutes: integer('reading_minutes'),
    viewCount: integer('view_count').notNull().default(0),
    generationId: text('generation_id'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('posts_tenant_slug_key').on(t.tenantId, t.slug),
    index('posts_tenant_status_idx').on(t.tenantId, t.status, t.publishedAt),
    index('posts_category_idx').on(t.tenantId, t.category),
  ],
);

/** 上传或检索到的媒体资源 */
export const mediaAssets = pgTable(
  'media_assets',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    uploadedBy: text('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    kind: mediaKindEnum('kind').notNull(),
    origin: mediaOriginEnum('origin').notNull().default('user'),
    url: text('url').notNull(),
    thumbnailUrl: text('thumbnail_url'),
    caption: text('caption'),
    mimeType: text('mime_type'),
    sizeBytes: integer('size_bytes'),
    attribution: text('attribution'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('media_tenant_idx').on(t.tenantId, t.createdAt)],
);

/** 文章与媒体的关联，position 决定在正文中的插入顺序 */
export const postMedia = pgTable(
  'post_media',
  {
    id: id(),
    postId: text('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    mediaId: text('media_id').references(() => mediaAssets.id, { onDelete: 'set null' }),
    kind: mediaKindEnum('kind').notNull(),
    url: text('url').notNull(),
    thumbnailUrl: text('thumbnail_url'),
    caption: text('caption'),
    origin: mediaOriginEnum('origin').notNull().default('user'),
    attribution: text('attribution'),
    position: integer('position').notNull().default(0),
  },
  (t) => [index('post_media_post_idx').on(t.postId, t.position)],
);

/* ------------------------------------------------------------------ */
/* AI 生成任务                                                         */
/* ------------------------------------------------------------------ */

export type GenerationInput = {
  /** 用户的主题描述，可以是纯文字 */
  topic: string;
  /** 立意：这篇博客想表达什么 */
  thesis: string;
  category: 'professional' | 'hobby' | 'daily' | 'news';
  /** 参考链接（网页 / YouTube / 视频） */
  sourceUrls: string[];
  /** 用户上传的媒体（已入库的 mediaAssets id） */
  mediaIds: string[];
  tone?: string;
  targetWords?: number;
  language?: string;
};

export type GenerationTrace = {
  step: string;
  detail?: string;
  at: string;
};

export const generations = pgTable(
  'generations',
  {
    id: id(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    postId: text('post_id').references(() => posts.id, { onDelete: 'set null' }),
    status: generationStatusEnum('status').notNull().default('queued'),
    input: jsonb('input').$type<GenerationInput>().notNull(),
    /** 抓取到的资料、检索结果、视频候选 */
    research: jsonb('research').$type<unknown>(),
    /** 模型返回的结构化草稿 */
    draft: jsonb('draft').$type<unknown>(),
    trace: jsonb('trace').$type<GenerationTrace[]>().notNull().default([]),
    model: text('model'),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('generations_tenant_idx').on(t.tenantId, t.createdAt)],
);

/* ------------------------------------------------------------------ */
/* Relations                                                           */
/* ------------------------------------------------------------------ */

export const usersRelations = relations(users, ({ many }) => ({
  memberships: many(memberships),
  sessions: many(sessions),
}));

export const tenantsRelations = relations(tenants, ({ many }) => ({
  memberships: many(memberships),
  posts: many(posts),
}));

export const membershipsRelations = relations(memberships, ({ one }) => ({
  tenant: one(tenants, { fields: [memberships.tenantId], references: [tenants.id] }),
  user: one(users, { fields: [memberships.userId], references: [users.id] }),
}));

export const postsRelations = relations(posts, ({ one, many }) => ({
  tenant: one(tenants, { fields: [posts.tenantId], references: [tenants.id] }),
  author: one(users, { fields: [posts.authorId], references: [users.id] }),
  media: many(postMedia),
}));

export const postMediaRelations = relations(postMedia, ({ one }) => ({
  post: one(posts, { fields: [postMedia.postId], references: [posts.id] }),
}));

export type User = typeof users.$inferSelect;
export type Tenant = typeof tenants.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type PostMedia = typeof postMedia.$inferSelect;
export type MediaAsset = typeof mediaAssets.$inferSelect;
export type Generation = typeof generations.$inferSelect;
export type Category = (typeof categoryEnum.enumValues)[number];
