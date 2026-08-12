import { existsSync } from 'fs';
import type { Config } from 'drizzle-kit';

// drizzle-kit 不走 Next.js 的环境变量加载流程，这里手动读一次本地配置
for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
    break;
  }
}

export default {
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? '',
  },
} satisfies Config;
