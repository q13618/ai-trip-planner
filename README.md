# Muse — AI 协作的多租户博客平台

给一个**主题**和一个**立意**，Muse 会去抓资料、找视频、把你上传的图片放到该放的位置，
写成一篇结构完整的中文博客草稿。最终定稿和发布由你决定。

从一开始就是多租户结构：现在只有你一个人用，以后开放注册时，每个人登录后自动获得
一个独立的博客空间，数据在 `tenant_id` 层面隔离，不需要再做数据迁移。

---

## 功能

- **邮箱验证码登录**：无密码。6 位验证码，10 分钟有效，数据库只存哈希；同一邮箱 15 分钟内限 5 次请求，单个验证码错 5 次作废。首次登录自动创建账号和博客空间。
- **四个分类**：专业领域 / 兴趣爱好 / 当日之需 / 新闻八卦。每个分类有各自的写作要求（见 `src/lib/categories.ts`），会影响模型的行文方式——同一个主题在「专业领域」和「新闻八卦」下写出来是两篇不同气质的文章。
- **多形态输入**：文字描述、网页链接、YouTube 链接、上传图片、上传视频，可以混着给。
- **立意优先**：「这篇文章想表达什么」是单独的一栏，模型被要求围绕它组织所有材料，而不是把资料摊平复述。
- **图文并茂**：你上传的图片会被真的送进模型（inline base64），由模型决定插在哪一段、配什么图注；漏用的素材会自动补在文末，不会被静默丢弃。
- **草稿工作流**：生成的是草稿。编辑器支持改标题/正文/分类/标签/链接后缀/封面，预览后再发布。模型还会留一条备注，告诉你哪些说法需要自己核实。
- **公开站点**：`/blog/<站点地址>` 是对外的博客首页，支持按分类筛选；配置根域名后还可以用 `<站点地址>.example.com` 子域名访问。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 框架 | Next.js 15（App Router）+ React 19 + TypeScript |
| 数据库 | Neon Postgres + Drizzle ORM（本地开发可直连普通 Postgres） |
| 大模型 | Google Gemini（REST，JSON schema 结构化输出） |
| 邮件 | Resend |
| 存储 | Vercel Blob（本地开发写 `public/uploads`） |
| 部署 | Vercel |

## 快速开始

```bash
npm install
cp .env.example .env.local     # 填入 DATABASE_URL / GEMINI_API_KEY / AUTH_SECRET
npm run db:push                # 建表
npm run dev
```

打开 http://localhost:3000 ，用任意邮箱登录。
**本地没配 `RESEND_API_KEY` 时，验证码会直接显示在登录页上并打印到终端**，不用真的收邮件。

### 必需的环境变量

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | Neon 连接串。Vercel 装了 Neon 集成后会自动注入 |
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey 申请 |
| `AUTH_SECRET` | `openssl rand -base64 32`，用于哈希 session token 和验证码 |
| `RESEND_API_KEY` + `EMAIL_FROM` | 生产环境发验证码必需。`EMAIL_FROM` 必须是 Resend 里验证过的域名 |

### 可选的环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `GEMINI_MODEL` | `gemini-2.5-flash` | 想要更好的长文质量可换 `gemini-2.5-pro` |
| `GEMINI_BASE_URL` | 官方端点 | 指向自建网关或本地 mock |
| `STORAGE_DRIVER` | 自动判断 | `vercel-blob` 或 `local` |
| `RESEARCH_PROVIDER` | `gemini` | `gemini`（自带搜索，无需新 Key）/ `brave` / `tavily` / `none` |
| `GEMINI_RESEARCH_MODEL` | 同 `GEMINI_MODEL` | 资料收集那一趟单独用的模型 |
| `VIDEO_PROVIDER` | `none` | `youtube`，配了才会检索相关视频 |
| `NEXT_PUBLIC_ROOT_DOMAIN` | 空 | 填了才启用子域名多租户 |
| `DB_DRIVER` | 自动判断 | `neon`（HTTP）或 `pg`（TCP） |

## 本地检查

```bash
npm run lint        # ESLint（--max-warnings 0，警告也算失败）
npm run typecheck   # tsc --noEmit
npm run build       # 构建期不连数据库，不需要 DATABASE_URL
npm run db:generate # 改过 schema 后重新生成迁移，并提交 drizzle/ 下的新文件
```

这四步就是 CI 跑的内容（`.github/workflows/ci.yml`），PR 上会自动执行。
最后一步在 CI 里是「一致性检查」——如果你改了 `src/db/schema.ts` 却没生成对应迁移，CI 会失败，
避免本地 `db:push` 能跑通、部署时却缺迁移脚本。

## 部署到 Vercel

1. 在 Vercel 导入这个仓库，Framework 选 Next.js（根目录即可）。
2. Storage 标签页里加 **Neon** 集成，`DATABASE_URL` 会自动注入。
3. 需要上传图片/视频的话，再加 **Blob** 集成（注入 `BLOB_READ_WRITE_TOKEN`），并把 `STORAGE_DRIVER` 设成 `vercel-blob`。
4. 填入 `GEMINI_API_KEY`、`AUTH_SECRET`、`RESEND_API_KEY`、`EMAIL_FROM`、`NEXT_PUBLIC_SITE_URL`。
5. 首次部署后在本地执行一次 `DATABASE_URL=<生产连接串> npm run db:push` 建表。

> **关于超时**：生成一篇文章要抓资料 + 调模型，通常 1-3 分钟。`/api/generations/[id]/run`
> 声明了 `maxDuration = 300`，**Pro 计划下这个值有效**，够用。
> 如果部署在 Hobby 计划上，函数上限是 60 秒，长文会被切断——那种情况下需要把
> `GEMINI_MODEL` 保持在 flash 系列并调低目标字数。

## 联网检索

**默认走 Gemini 自带的 Google Search grounding**，不需要额外的搜索 API Key，
用的是同一个 `GEMINI_API_KEY`。

这里是两趟模型调用，因为 Gemini 不允许 `google_search` 工具和 `responseSchema`
结构化输出同时启用：

| | 第一趟：资料收集 | 第二趟：写作 |
| --- | --- | --- |
| 工具 | `google_search` | 无 |
| 输出 | 纯文本简报 | `responseSchema` 结构化 JSON |
| 温度 | 0.25（查事实要稳） | 0.8（表达要有发挥） |
| 图片 | 不带 | 带上你上传的图片 |

拆开之后反而更好：第一趟被要求区分「已确认事实」和「未经证实的说法」、列出矛盾之处、
并检验你的立意是否站得住；第二趟被要求保留这些不确定性，不许把传闻升级成事实。

grounding 返回的来源链接是 Google 的临时跳转地址（约 30 天后失效），
所以在写进文章的「参考资料」之前会跟一次重定向，把真实地址解出来——否则发布几周后引用全是烂链。

### 换成第三方搜索 API

```bash
RESEARCH_PROVIDER=brave    # 或 tavily
BRAVE_API_KEY=...
```

### 视频检索

```bash
VIDEO_PROVIDER=youtube
YOUTUBE_API_KEY=...
```

### 完全关掉检索

```bash
RESEARCH_PROVIDER=none     # 只使用你提供的链接与素材
```

换成别的搜索服务，只需要在 `src/lib/research/search.ts` 里实现 `ResearchProvider`
接口（一个 `search()` 方法），视频同理实现 `VideoProvider`。

## 代码结构

```
src/
├── app/
│   ├── page.tsx                       首页
│   ├── login/                         邮箱验证码登录
│   ├── dashboard/                     工作台（列表 / 新建 / 编辑 / 设置）
│   ├── blog/[tenantSlug]/             对外的公开博客
│   └── api/                           auth / generations / posts / uploads / tenant
├── components/                        表单、编辑器、正文渲染
├── db/schema.ts                       10 张表，多租户以 tenant_id 为界
└── lib/
    ├── auth/                          验证码签发校验、session、租户上下文
    ├── ai/                            Gemini 调用、prompt、结构化草稿 → Markdown
    ├── research/                      网页抓取、YouTube 解析、检索 provider
    ├── categories.ts                  四个分类及各自的写作要求
    └── storage.ts                     上传存储抽象
```

### 生成流程

```
用户输入 → 创建 generation 记录
   ↓
抓取用户给的链接（HTML 正文抽取）＋ 解析 YouTube（oEmbed）
   ↓
第一趟模型调用：带 Google Search 工具做资料收集 → 事实简报 + 真实来源链接
   ↓
可选：视频检索
   ↓
第二趟模型调用：素材清单 + 分类写作要求 + 立意 + 简报 → responseSchema 结构化 JSON
   ↓
结构化草稿 → Markdown（图片用标准语法，视频用 :::video 指令）
   ↓
落库成 draft 状态的 post，进度写进 generations.trace，前端轮询展示
```

## 多租户边界

- 每个用户登录后由 `ensurePersonalTenant()` 分配一个租户，角色为 `owner`。
- 所有写操作都从 `requireTenantContext()` 拿 `tenantId`，不接受客户端传入的租户标识。
- 文章、媒体、生成任务的查询一律带 `tenantId` 条件；跨租户访问返回 404 而不是 403（不暴露资源是否存在）。
- 租户的 Gemini Key 只在服务端使用，`toSafeTenant()` 保证它不会进入任何客户端 payload。
- `invitations` 表已经建好，等需要多人协作时接上邀请流程即可。

## 已知边界

- 生成时长受 Vercel 计划限制（见上）。
- 正文抽取是轻量实现（正则剥标签），对重 JS 渲染的站点无效——抓不到会在备注里说明并跳过，不会中断生成。
- 联网检索让每篇文章多一次模型调用；检索失败会自动降级为「只用已有资料」并在备注里说明，不会中断生成。
- 视频只做嵌入，不做转码；上传的视频按原文件播放。
- 还没有评论、订阅、RSS、全文搜索。
- CI 只做静态检查（lint / 类型 / 构建 / 迁移一致性），还没有端到端测试。

## 历史代码

原仓库里的 United 卡权益单页应用移到了 `legacy/`，与本项目无关。
