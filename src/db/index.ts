import { neon } from '@neondatabase/serverless';
import { drizzle as drizzleNeon, type NeonHttpDatabase } from 'drizzle-orm/neon-http';
import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type Db = NeonHttpDatabase<typeof schema>;

let cached: Db | null = null;

/**
 * Neon 走 HTTP 驱动（每个查询一次往返，适合 serverless）；
 * 本地开发指向普通 Postgres 时自动切到 TCP 驱动，不用为了跑起来去申请云数据库。
 * 两个驱动的查询 API 一致，这里统一按 NeonHttpDatabase 对外暴露。
 */
export function getDb(): Db {
  if (cached) return cached;

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL 未配置。请在 .env.local 或 Vercel 环境变量中填入 Neon 连接串。',
    );
  }

  const driver = process.env.DB_DRIVER ?? (/neon\.tech|neon\.build/.test(url) ? 'neon' : 'pg');

  cached =
    driver === 'neon'
      ? drizzleNeon(neon(url), { schema })
      : (drizzlePg(new Pool({ connectionString: url }), { schema }) as unknown as Db);

  return cached;
}

/** 惰性代理：模块加载时不连库，环境变量缺失只在真正查询时报错。 */
export const db = new Proxy({} as Db, {
  get(_target, prop) {
    const real = getDb() as unknown as Record<string | symbol, unknown>;
    const value = real[prop];
    return typeof value === 'function' ? value.bind(real) : value;
  },
});

export { schema };
