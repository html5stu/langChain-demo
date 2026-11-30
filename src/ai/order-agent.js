/**
 * 订单 Agent：由「模型决定调用哪个工具」，代替 tools.js 里的正则猜测。
 *
 * 和旧写法的区别：
 *   旧：guessToolCall(用户输入) -> 正则抓订单号 -> 手动 invoke
 *   新：model.bindTools(tools) -> 模型返回 tool_calls -> 我们执行 -> 结果回填
 *
 * 现在用内存假数据，接真实数据库时只改 queryOrders 一处：
 *   const { rows } = await db.query(
 *     'SELECT * FROM orders WHERE user_id = $1 AND order_id = $2 LIMIT 1',
 *     [userId, orderId],
 *   );
 */
import { tool } from '@langchain/core/tools';
import { HumanMessage, SystemMessage, ToolMessage } from '@langchain/core/messages';
import { z } from 'zod';
import { getChatModel } from './models.js';

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
const daysLater = (days) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10);

// 假数据，等同于数据库里的 orders 表
const orderTable = [
  {
    orderId: '1001',
    userId: 'demo-user',
    item: '降噪耳机',
    amount: 899,
    currency: 'CNY',
    status: 'shipped',
    carrier: 'SF Express',
    eta: daysLater(2),
    createdAt: daysAgo(3),
  },
  {
    orderId: '1002',
    userId: 'demo-user',
    item: '机械键盘',
    amount: 459,
    currency: 'CNY',
    status: 'refund_pending',
    carrier: 'SF Express',
    eta: daysLater(6),
    createdAt: daysAgo(10),
  },
  {
    // 别人的订单：用来验证「查不到不属于自己的订单」
    orderId: '2001',
    userId: 'other-user',
    item: '显示器',
    amount: 1899,
    currency: 'CNY',
    status: 'delivered',
    carrier: 'JD Logistics',
    eta: daysAgo(1),
    createdAt: daysAgo(15),
  },
];

// 模拟一条带权限的 SQL：user_id 永远参与过滤
const queryOrders = ({ orderId, userId, since }) =>
  orderTable.filter((order) => {
    if (order.userId !== userId) return false;
    if (orderId && order.orderId !== orderId) return false;
    if (since && order.createdAt < since) return false;
    return true;
  });

/**
 * 工具 1：按订单号查详情
 * 参数 schema 会转成 JSON Schema 发给模型，description 就是给模型看的说明书
 */
export const orderLookupTool = tool(
  async ({ orderId }, runtime) => {
    // userId 来自服务端会话，不来自模型参数，避免越权查询
    const userId = runtime?.configurable?.userId ?? 'demo-user';
    const [order] = queryOrders({ orderId, userId });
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
    const rows = queryOrders({ userId, since: daysAgo(days) });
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
 *
 * 真实数据库对应：
 *   SELECT COUNT(*), SUM(amount)
 *     FROM orders
 *    WHERE user_id = $1 AND created_at >= NOW() - ($2 || ' days')::interval
 */
export const orderStatsTool = tool(
  async ({ days }, runtime) => {
    const userId = runtime?.configurable?.userId ?? 'demo-user';
    const rows = queryOrders({ userId, since: daysAgo(days) });
    if (rows.length === 0) {
      return `最近 ${days} 天没有订单，消费合计 0。`;
    }
    const total = rows.reduce((sum, order) => sum + order.amount, 0);
    const lines = rows.map(
      (order) => `${order.orderId} | ${order.item} | ${order.currency} ${order.amount}`,
    );
    return `最近 ${days} 天共 ${rows.length} 笔订单，合计 ${total} 元：\n${lines.join('\n')}`;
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
