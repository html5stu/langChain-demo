/**
 * 调试脚本：看清两件事
 *   ① 工具定义最终以什么 JSON 发给模型（description 落在哪）
 *   ② Prisma 实际执行了哪些 SQL（对应代码里的哪个 where）
 *
 * 运行：node scripts/inspect-agent.mjs
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.ts';
import { convertToOpenAITool } from '@langchain/core/utils/function_calling';
import { orderAgentTools } from '../src/ai/order-agent.js';

console.log('=== ① 发给模型的工具定义（以 order_lookup 为例） ===');
// bindTools 最终就是把 tool 转成这种 JSON 放进请求体的 tools 字段
console.log(JSON.stringify(convertToOpenAITool(orderAgentTools[1]), null, 2));

console.log('\n=== ② Prisma 实际执行的 SQL ===');
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  log: [{ emit: 'event', level: 'query' }],
});

prisma.$on('query', (event) => {
  console.log('SQL  >', event.query);
  console.log('参数 >', event.params);
  console.log('耗时 >', event.duration, 'ms\n');
});

// 对应 order_lookup
await prisma.order.findMany({
  where: { userId: 'demo-user', orderNo: '100001' },
  orderBy: { createdAt: 'desc' },
  take: 50,
});

// 对应 order_stats
await prisma.order.aggregate({
  where: { userId: 'demo-user', createdAt: { gte: new Date(Date.now() - 30 * 86400000) } },
  _count: { _all: true },
  _sum: { amount: true },
});

await prisma.$disconnect();
