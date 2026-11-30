/**
 * 造数据脚本：34 个用户 + 57 笔订单
 * 运行：npx prisma db seed
 *
 * demo-user 的订单是手写的，保证之前的演示用例（耳机/键盘/金额）能对上；
 * 其余用户按商品池循环生成，保证有足够的分布用于统计类提问。
 */
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.ts';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const DAY = 24 * 60 * 60 * 1000;
const createdDaysAgo = (days) => new Date(Date.now() - days * DAY);

// 34 个用户，第一个固定为 demo-user，方便前端用 x-user-id: demo-user 演示
const people = [
  { id: 'demo-user', name: '张伟', email: 'zhangwei@example.com', phone: '13800000001', city: '北京', level: 'gold' },
  { id: 'user_002', name: '李娜', email: 'lina@example.com', phone: '13800000002', city: '上海', level: 'silver' },
  { id: 'user_003', name: '王芳', email: 'wangfang@example.com', phone: '13800000003', city: '广州', level: 'normal' },
  { id: 'user_004', name: '刘洋', email: 'liuyang@example.com', phone: '13800000004', city: '深圳', level: 'gold' },
  { id: 'user_005', name: '陈静', email: 'chenjing@example.com', phone: '13800000005', city: '杭州', level: 'normal' },
  { id: 'user_006', name: '杨帆', email: 'yangfan@example.com', phone: '13800000006', city: '成都', level: 'silver' },
  { id: 'user_007', name: '赵磊', email: 'zhaolei@example.com', phone: '13800000007', city: '武汉', level: 'normal' },
  { id: 'user_008', name: '黄敏', email: 'huangmin@example.com', phone: '13800000008', city: '南京', level: 'normal' },
  { id: 'user_009', name: '周涛', email: 'zhoutao@example.com', phone: '13800000009', city: '西安', level: 'silver' },
  { id: 'user_010', name: '吴婷', email: 'wuting@example.com', phone: '13800000010', city: '苏州', level: 'normal' },
  { id: 'user_011', name: '徐强', email: 'xuqiang@example.com', phone: '13800000011', city: '北京', level: 'normal' },
  { id: 'user_012', name: '孙悦', email: 'sunyue@example.com', phone: '13800000012', city: '上海', level: 'gold' },
  { id: 'user_013', name: '马丽', email: 'mali@example.com', phone: '13800000013', city: '广州', level: 'normal' },
  { id: 'user_014', name: '朱明', email: 'zhuming@example.com', phone: '13800000014', city: '深圳', level: 'silver' },
  { id: 'user_015', name: '胡雪', email: 'huxue@example.com', phone: '13800000015', city: '杭州', level: 'normal' },
  { id: 'user_016', name: '郭峰', email: 'guofeng@example.com', phone: '13800000016', city: '成都', level: 'normal' },
  { id: 'user_017', name: '林小雨', email: 'linxiaoyu@example.com', phone: '13800000017', city: '武汉', level: 'normal' },
  { id: 'user_018', name: '何俊', email: 'hejun@example.com', phone: '13800000018', city: '南京', level: 'silver' },
  { id: 'user_019', name: '高远', email: 'gaoyuan@example.com', phone: '13800000019', city: '西安', level: 'normal' },
  { id: 'user_020', name: '罗琳', email: 'luolin@example.com', phone: '13800000020', city: '苏州', level: 'normal' },
  { id: 'user_021', name: '郑凯', email: 'zhengkai@example.com', phone: '13800000021', city: '北京', level: 'gold' },
  { id: 'user_022', name: '梁静', email: 'liangjing@example.com', phone: '13800000022', city: '上海', level: 'normal' },
  { id: 'user_023', name: '谢楠', email: 'xienan@example.com', phone: '13800000023', city: '广州', level: 'normal' },
  { id: 'user_024', name: '唐磊', email: 'tanglei@example.com', phone: '13800000024', city: '深圳', level: 'silver' },
  { id: 'user_025', name: '韩雪', email: 'hanxue@example.com', phone: '13800000025', city: '杭州', level: 'normal' },
  { id: 'user_026', name: '曹阳', email: 'caoyang@example.com', phone: '13800000026', city: '成都', level: 'normal' },
  { id: 'user_027', name: '邓超', email: 'dengchao@example.com', phone: '13800000027', city: '武汉', level: 'normal' },
  { id: 'user_028', name: '许晴', email: 'xuqing@example.com', phone: '13800000028', city: '南京', level: 'silver' },
  { id: 'user_029', name: '冯刚', email: 'fenggang@example.com', phone: '13800000029', city: '西安', level: 'normal' },
  { id: 'user_030', name: '曾丽', email: 'zengli@example.com', phone: '13800000030', city: '苏州', level: 'normal' },
  { id: 'user_031', name: '彭博', email: 'pengbo@example.com', phone: '13800000031', city: '北京', level: 'normal' },
  { id: 'user_032', name: '苏雯', email: 'suwen@example.com', phone: '13800000032', city: '上海', level: 'normal' },
  { id: 'user_033', name: '蒋涛', email: 'jiangtao@example.com', phone: '13800000033', city: '广州', level: 'silver' },
  { id: 'user_034', name: '蔡颖', email: 'caiying@example.com', phone: '13800000034', city: '深圳', level: 'normal' },
];

// demo-user 的订单：手写，保证演示用例稳定
const demoOrders = [
  { orderNo: '100001', item: '降噪耳机', amount: 899, status: 'shipped', carrier: 'SF Express', createdAgo: 3 },
  { orderNo: '100002', item: '机械键盘', amount: 459, status: 'refund_pending', carrier: 'SF Express', createdAgo: 10 },
  { orderNo: '100003', item: '4K 显示器', amount: 1899, status: 'delivered', carrier: 'JD Logistics', createdAgo: 25 },
  { orderNo: '100004', item: '移动电源', amount: 129, status: 'pending', carrier: null, createdAgo: 1 },
  { orderNo: '100005', item: '蓝牙音箱', amount: 399, status: 'delivered', carrier: 'YTO Express', createdAgo: 40 },
  { orderNo: '100006', item: '人体工学椅', amount: 1299, status: 'refunded', carrier: 'Deppon', createdAgo: 55 },
];

// 其他用户的订单按商品池循环，金额做确定性微调，保证可复现
const itemPool = [
  ['智能手表', 1099],
  ['无线鼠标', 189],
  ['保温杯', 79],
  ['空气净化器', 1599],
  ['扫地机器人', 2299],
  ['电动牙刷', 259],
  ['跑步鞋', 469],
  ['双肩包', 329],
  ['蓝牙耳机', 599],
  ['护眼台灯', 149],
  ['Wi-Fi 7 路由器', 699],
  ['网络摄像头', 199],
  ['电饭煲', 399],
  ['胶囊咖啡机', 899],
  ['平板支架', 119],
  ['颈椎按摩仪', 349],
];

const statusPool = [
  'delivered',
  'shipped',
  'delivered',
  'pending',
  'delivered',
  'refund_pending',
  'shipped',
  'cancelled',
  'delivered',
  'refunded',
];

const carrierPool = ['SF Express', 'JD Logistics', 'YTO Express', 'ZTO Express', 'Deppon'];
const carrierPrefix = {
  'SF Express': 'SF',
  'JD Logistics': 'JD',
  'YTO Express': 'YT',
  'ZTO Express': 'ZT',
  Deppon: 'DP',
};

function buildGeneratedOrders() {
  const rows = [];
  let orderNo = 100007;

  people.slice(1).forEach((user, userIndex) => {
    const count = userIndex % 2 === 0 ? 1 : 2;

    for (let k = 0; k < count; k += 1) {
      const cursor = userIndex * 2 + k;
      const [item, baseAmount] = itemPool[cursor % itemPool.length];
      const status = statusPool[cursor % statusPool.length];
      const carrier = status === 'pending' || status === 'cancelled'
        ? null
        : carrierPool[cursor % carrierPool.length];
      const createdAt = createdDaysAgo(((cursor * 5) % 55) + 1);
      const seq = String(orderNo);

      rows.push({
        orderNo: seq,
        userId: user.id,
        item,
        amount: baseAmount + (cursor % 5) * 10,
        currency: 'CNY',
        status,
        carrier,
        trackingNo: carrier ? `${carrierPrefix[carrier]}${seq}${cursor}` : null,
        eta: new Date(createdAt.getTime() + 4 * DAY),
        createdAt,
      });

      orderNo += 1;
    }
  });

  return rows;
}

function buildDemoOrders() {
  return demoOrders.map((order) => {
    const createdAt = createdDaysAgo(order.createdAgo);
    return {
      orderNo: order.orderNo,
      userId: 'demo-user',
      item: order.item,
      amount: order.amount,
      currency: 'CNY',
      status: order.status,
      carrier: order.carrier,
      trackingNo: order.carrier ? `SF${order.orderNo}0001` : null,
      eta: new Date(createdAt.getTime() + 4 * DAY),
      createdAt,
    };
  });
}

async function main() {
  // 幂等：每次 seed 前清空，避免重复数据
  await prisma.order.deleteMany();
  await prisma.user.deleteMany();

  await prisma.user.createMany({ data: people });

  const orders = [...buildDemoOrders(), ...buildGeneratedOrders()];
  await prisma.order.createMany({ data: orders });

  const summary = await prisma.order.groupBy({
    by: ['status'],
    _count: { _all: true },
    _sum: { amount: true },
  });

  console.log(`用户：${people.length} 条`);
  console.log(`订单：${orders.length} 条`);
  console.log('状态分布：');
  summary
    .sort((a, b) => b._count._all - a._count._all)
    .forEach((row) => {
      console.log(`  ${row.status.padEnd(15)} ${String(row._count._all).padStart(2)} 笔  合计 ${row._sum.amount} 元`);
    });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
