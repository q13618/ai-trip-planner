import { sql } from 'drizzle-orm';
import { db, resolveDriver } from '@/db';
import { ok } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * 部署自检。故意做成公开可访问：它只报告「配了没有」，绝不回显任何密钥的值，
 * 表名和 schema 本来就在公开仓库里。数据库主机名做了掩码——它不是凭据，
 * 但也没必要完整暴露自己的数据库端点。
 */

const EXPECTED_TABLES = [
  'users',
  'sessions',
  'login_codes',
  'tenants',
  'memberships',
  'invitations',
  'posts',
  'media_assets',
  'post_media',
  'generations',
];

const REQUIRED_ENV = ['DATABASE_URL', 'GEMINI_API_KEY', 'AUTH_SECRET'];
const RECOMMENDED_ENV = ['RESEND_API_KEY', 'EMAIL_FROM', 'NEXT_PUBLIC_SITE_URL'];
const OPTIONAL_ENV = [
  'STORAGE_DRIVER',
  'BLOB_READ_WRITE_TOKEN',
  'NEXT_PUBLIC_ROOT_DOMAIN',
  'GEMINI_MODEL',
  'RESEARCH_PROVIDER',
  'VIDEO_PROVIDER',
  'DB_DRIVER',
];

/** 只报告存在与否；EMAIL_FROM / 模型名之类的非密钥值才回显。 */
function describeEnv(names: string[]) {
  const safeToEcho = new Set([
    'EMAIL_FROM',
    'NEXT_PUBLIC_SITE_URL',
    'NEXT_PUBLIC_ROOT_DOMAIN',
    'STORAGE_DRIVER',
    'GEMINI_MODEL',
    'RESEARCH_PROVIDER',
    'VIDEO_PROVIDER',
    'DB_DRIVER',
  ]);
  return Object.fromEntries(
    names.map((name) => {
      const value = process.env[name];
      if (!value) return [name, 'missing'];
      return [name, safeToEcho.has(name) ? value : 'set'];
    }),
  );
}

/** ep-cool-name-123456.us-east-1.aws.neon.tech → ep-coo***.us-east-1.aws.neon.tech */
function maskHost(url?: string) {
  if (!url) return null;
  try {
    const { hostname } = new URL(url);
    const [first, ...rest] = hostname.split('.');
    return [`${first.slice(0, 6)}***`, ...rest].join('.');
  } catch {
    return 'DATABASE_URL 不是一个可解析的 URL —— 检查是否复制完整、有没有多余的引号或换行';
  }
}

/** 报错信息里可能夹带连接串，回显前先抹掉 */
function scrub(message: string) {
  const url = process.env.DATABASE_URL;
  let out = message;
  if (url) {
    out = out.split(url).join('<DATABASE_URL>');
    try {
      const parsed = new URL(url);
      if (parsed.password) out = out.split(parsed.password).join('<redacted>');
    } catch {
      /* 解析不了就只做整串替换 */
    }
  }
  return out.slice(0, 600);
}

export async function GET() {
  const url = process.env.DATABASE_URL;

  const env = {
    required: describeEnv(REQUIRED_ENV),
    recommended: describeEnv(RECOMMENDED_ENV),
    optional: describeEnv(OPTIONAL_ENV),
  };

  const database: Record<string, unknown> = {
    urlPresent: Boolean(url),
    host: maskHost(url),
    driver: url ? resolveDriver(url) : null,
  };

  if (url) {
    try {
      const result = await db.execute(
        sql`select table_name from information_schema.tables where table_schema = 'public'`,
      );
      // 两个驱动返回结构不同：neon-http 给 { rows }，node-postgres 给 QueryResult
      const rows = (Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows ?? []) as {
        table_name: string;
      }[];
      const present = new Set(rows.map((r) => r.table_name));
      const missing = EXPECTED_TABLES.filter((t) => !present.has(t));

      database.connected = true;
      database.tablesFound = present.size;
      database.missingTables = missing;
      database.schemaReady = missing.length === 0;
      if (missing.length > 0) {
        database.hint =
          '连上了数据库但缺表。把仓库里 drizzle/0000_*.sql 的全部内容在 Neon 的 SQL Editor 里执行一次；注意要选对 database 和 branch。';
      }
    } catch (err) {
      database.connected = false;
      database.error = scrub(err instanceof Error ? err.message : String(err));
      database.hint =
        '连不上数据库。依次确认：DATABASE_URL 是否在当前环境（Production）里、加完变量后有没有重新部署、连接串是否完整（Neon 的串通常带 ?sslmode=require）。';
    }
  } else {
    database.hint =
      'DATABASE_URL 没注入到运行时。在 Vercel 的 Storage 标签把 Neon 数据库连到这个项目，然后重新部署一次。';
  }

  const missingRequired = REQUIRED_ENV.filter((name) => !process.env[name]);
  const status =
    missingRequired.length === 0 && database.schemaReady === true ? 'ready' : 'incomplete';

  return ok({
    status,
    missingRequired,
    env,
    database,
    runtime: {
      node: process.version,
      vercelEnv: process.env.VERCEL_ENV ?? null,
      region: process.env.VERCEL_REGION ?? null,
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
    },
  });
}
