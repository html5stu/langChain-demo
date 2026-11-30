import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

// Prisma 7 起，CLI 配置从 package.json 迁到这里，且不会自动读取 .env
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'node prisma/seed.js',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
