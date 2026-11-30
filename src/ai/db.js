import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.ts';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('缺少 DATABASE_URL，请检查 .env');
}

// Prisma 7 默认走 driver adapter（不再依赖 Rust query engine）
const adapter = new PrismaPg({ connectionString });

// 整个进程共用一个连接池，避免每次请求都新建
export const prisma = new PrismaClient({ adapter });
