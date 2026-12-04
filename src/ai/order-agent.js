/**
 * 订单 Agent：工具的数据源从内存假数据换成了 PostgreSQL（Prisma）
 *
 * 分层没变，只是最底下那层换了实现：
 *   工具层  tool() 定义 schema / description
 *   数据层  queryOrders / prisma.order.aggregate
 *   权限    userId 来自登录态，永远参与 where
 *
 * 「模型决定调哪个工具」的逻辑和之前完全一样，没有改动
 */
import { tool } from '@langchain/core/tools';
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import { z } from 'zod';
import { getChatModel } from './models.js';
import { prisma } from './db.js';

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY);
const toDate = (value) => (value ? value.toISOString().slice(0, 10) : null);

// 返回给模型的字段：不含 userId / 手机号等敏感信息
// Decimal 不能直接 JSON.stringify，统一转成数字
const toOrderView = (order) => ({
  orderId: order.orderNo,
  item: order.item,
  amount: Number(order.amount),
  currency: order.currency,
  status: order.status,
  carrier: order.carrier,
  eta: toDate(order.eta),
  createdAt: toDate(order.createdAt),
});

/**
 * 数据访问层：一条带权限的查询
 * 对应 SQL（Prisma 默认保留 camelCase 列名，所以要用双引号）：
 *   SELECT * FROM orders
 *    WHERE "userId" = $1
 *      AND ($2::text IS NULL OR "orderNo" = $2)
 *      AND ($3::timestamptz IS NULL OR "createdAt" >= $3)
 *    ORDER BY "createdAt" DESC LIMIT 50
 */
async function queryOrders({ userId, orderNo, since }) {
  const orders = await prisma.order.findMany({
    where: {
      userId,
      ...(orderNo ? { orderNo } : {}),
      ...(since ? { createdAt: { gte: since } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  return orders.map(toOrderView);
}

/**
 * 工具 1：按订单号查详情
 * 参数 schema 会转成 JSON Schema 发给模型，description 就是给模型看的说明书
 */
export const orderLookupTool = tool(
  async ({ orderId }, runtime) => {
    // userId 来自服务端会话，不来自模型参数，避免越权查询
    const userId = runtime?.configurable?.userId ?? 'demo-user';
    const [order] = await queryOrders({ userId, orderNo: orderId });

    if (!order) {
      return `未找到订单 ${orderId}。请让用户核对订单号，不要编造订单信息。`;
    }
    return JSON.stringify(order);
  },
  {
    name: 'order_lookup',
    description:
      '根据订单号查询订单的商品、状态、物流公司和预计到达时间。' +
      '订单号是 4-12 位纯数字，例如 1001。用户没有提供订单号时不要猜测，先向用户询问或改用 list_orders。',
    schema: z.object({
      orderId: z.string().regex(/^\d{4,12}$/).describe('订单号，纯数字字符串'),
    }),
  },
);

/**
 * 工具 2：列出最近的订单
 * 「上周买的东西」这类没有订单号的提问，靠这个工具先找到候选订单
 */
export const listOrdersTool = tool(
  async ({ days }, runtime) => {
    const userId = runtime?.configurable?.userId ?? 'demo-user';
    const rows = await queryOrders({ userId, since: daysAgo(days) });

    if (rows.length === 0) {
      return `最近 ${days} 天没有订单。`;
    }

    const lines = rows.map(
      (order) => `${order.orderId} | ${order.item} | ${order.status} | 下单日期 ${order.createdAt}`,
    );
    return `最近 ${days} 天的订单：\n${lines.join('\n')}`;
  },
  {
    name: 'list_orders',
    description:
      '列出当前用户最近若干天的订单，只返回订单号、商品、状态和下单日期。' +
      '用户说「最近的订单」「上周买的东西」「前几天买的」但没有给订单号时，先调用这个工具。',
    schema: z.object({
      days: z.number().int().min(1).max(90).default(7).describe('往前追溯多少天，默认 7 天'),
    }),
  },
);

/**
 * 工具 3：消费统计
 * 「订单 1001 花了多少钱」靠 order_lookup 的 amount 字段就够了，不需要新工具；
 * 只有「一共花了多少」「这个月合计」这种跨订单求和，才拆成独立工具
 */
export const orderStatsTool = tool(
  async ({ days }, runtime) => {
    const userId = runtime?.configurable?.userId ?? 'demo-user';
    const since = daysAgo(days);

    // 聚合交给数据库：COUNT / SUM，而不是把整表取回内存再 reduce
    const [stats, latest] = await Promise.all([
      prisma.order.aggregate({
        where: { userId, createdAt: { gte: since } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      prisma.order.findMany({
        where: { userId, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: { orderNo: true, item: true, amount: true },
      }),
    ]);

    const count = stats._count._all;
    if (count === 0) {
      return `最近 ${days} 天没有订单，消费合计 0。`;
    }

    const total = Number(stats._sum.amount ?? 0);
    const lines = latest.map(
      (order) => `${order.orderNo} | ${order.item} | ${Number(order.amount)} 元`,
    );

    return `最近 ${days} 天共 ${count} 笔订单，合计 ${total} 元（按时间倒序展示 ${latest.length} 笔）：\n${lines.join('\n')}`;
  },
  {
    name: 'order_stats',
    description:
      '统计当前用户最近若干天的订单数量和消费总额（跨订单求和）。' +
      '用户问「一共花了多少钱」「这个月消费多少」「总共几单」时使用。' +
      '只问某一笔订单的金额时不要用这个工具，用 order_lookup。',
    schema: z.object({
      days: z.number().int().min(1).max(365).default(30).describe('统计往前多少天，默认 30 天'),
    }),
  },
);

export const orderAgentTools = [listOrdersTool, orderLookupTool, orderStatsTool];

const SYSTEM_PROMPT = [
  '你是电商客服助手。',
  '涉及订单、物流、退款的事实必须通过工具查询，不能凭记忆回答。',
  '用户没有给出订单号时，先用 list_orders 查最近订单，不要编造订单号。',
  '问某一笔订单的金额用 order_lookup；问「一共/总共/合计」的消费用 order_stats。',
  '工具返回「未找到」时如实告知，并引导用户核对订单号。',
].join('\n');

// 模型的 content 可能是字符串，也可能是内容块数组
const messageText = (content) => {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === 'string' ? part : part?.text ?? '')).join('');
  }
  return String(content ?? '');
};

/**
 * 工具循环：模型要调工具就执行，直到模型给出最终回答
 * 返回 steps 是为了让前端能看到「模型决定调用了什么」，这是学习 tool calling 最直观的部分
 */
export async function runOrderAgent(input, { userId = 'demo-user', maxSteps = 5 } = {}) {
  const model = getChatModel().bindTools(orderAgentTools);
  const messages = [new SystemMessage(SYSTEM_PROMPT), new HumanMessage(input)];
  const steps = [];

  for (let step = 0; step < maxSteps; step += 1) {
    const aiMessage = await model.invoke(messages);
    console.log('aaiMessagei',aiMessage)
    messages.push(aiMessage);

    const toolCalls = aiMessage.tool_calls ?? [];
    // 没有工具调用了，说明这次是最终回答
    if (toolCalls.length === 0) {
      return {
        mode: steps.length > 0 ? 'tool' : 'chat',
        output: messageText(aiMessage.content),
        steps,
      };
    }

    for (const call of toolCalls) {
      const target = orderAgentTools.find((item) => item.name === call.name);
      console.log('target', target  )
      let content;

      if (!target) {
        content = `没有名为 ${call.name} 的工具`;
      } else {
        try {
          const result = await target.invoke(call.args, { configurable: { userId } });
          content = typeof result === 'string' ? result : JSON.stringify(result);
        } catch (error) {
          // 工具报错不中断整个对话，让模型自己解释给用户
          content = `工具执行失败：${error instanceof Error ? error.message : '未知错误'}`;
        }
      }

      steps.push({ tool: call.name, args: call.args, result: content });
      // tool_call_id 必须和模型给出的 call.id 对应
      messages.push(new ToolMessage({ content, tool_call_id: call.id }));
    }
  }

  return {
    mode: 'tool',
    output: '查询步骤过多，请补充更明确的订单信息后再试。',
    steps,
  };
}
