// Fills the epro_demo database with made-up shop activity for the tutorial
// recording. Never point this at the live database.
import { db } from "../../src/lib/db";

const url = process.env.DATABASE_URL ?? "";
if (!url.includes("localhost:5433/epro_demo")) throw new Error("demo DB only: " + url);

const PEOPLE = [
  { name: "Arjun Menon", email: "arjun.demo@example.com", phone: "9000000101", city: "Kochi" },
  { name: "Fathima Rahman", email: "fathima.demo@example.com", phone: "9000000102", city: "Kozhikode" },
  { name: "Rahul Nair", email: "rahul.demo@example.com", phone: "9000000103", city: "Thrissur" },
  { name: "Sneha Pillai", email: "sneha.demo@example.com", phone: "9000000104", city: "Bengaluru" },
  { name: "Vishnu Das", email: "vishnu.demo@example.com", phone: "9000000105", city: "Kannur" },
];

(async () => {
  // only made-up people in the recording
  await db.order.deleteMany({});
  await db.cartItem.deleteMany({});
  await db.cart.deleteMany({});
  await db.review.deleteMany({});
  await db.discount.deleteMany({});
  await db.user.deleteMany({ where: { role: { not: "ADMIN" } } });
  await db.user.updateMany({ where: { role: "ADMIN" }, data: { name: "Epro Admin" } });

  // same clean-up as the live shop
  await db.design.deleteMany({ where: { name: { in: ["Neon Dragon", "Embosse", "Forged Carbon"] } } });
  const lap = await db.deviceModel.findMany({ where: { category: { slug: "laptop" } }, select: { id: true } });
  await db.variant.deleteMany({ where: { deviceModelId: { in: lap.map((m) => m.id) } } });
  await db.deviceModel.deleteMany({ where: { id: { in: lap.map((m) => m.id) } } });
  await db.deviceCategory.deleteMany({ where: { slug: { in: ["dummy-product", "uncategorised"] }, models: { none: {} } } });
  await db.designCategory.updateMany({ data: { imageUrl: null } });

  const designs = await db.design.findMany({ where: { active: true }, select: { id: true, name: true, imageUrl: true } });
  const pick = (n: string) => designs.find((d) => d.name === n) ?? designs[0];
  const variant = async (cat: string, like: string) =>
    db.variant.findFirst({
      where: { product: { status: "ACTIVE" }, priceInPaise: { gt: 0 }, deviceModel: { category: { slug: cat }, name: { contains: like } } },
      include: { product: true, deviceModel: true },
    });

  const plan: { who: number; status: "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED"; pay: "PAID"; days: number; lines: [string, string, string, number][]; track?: string }[] = [
    { who: 0, status: "CONFIRMED", pay: "PAID", days: 0, lines: [["phone", "iPhone 15", "Arrow Grid", 1], ["phone", "iPhone 13", "Black Sparkle", 1]] },
    { who: 1, status: "CONFIRMED", pay: "PAID", days: 0, lines: [["camera", "Sony", "Black Leather", 1]] },
    { who: 2, status: "PROCESSING", pay: "PAID", days: 1, lines: [["lens", "Canon", "Black Honeycomb", 1], ["camera", "Canon", "Black Honeycomb", 1]] },
    { who: 3, status: "SHIPPED", pay: "PAID", days: 3, lines: [["phone", "Galaxy S24", "Batman Collage", 2]], track: "DTDC D12345678" },
    { who: 4, status: "DELIVERED", pay: "PAID", days: 6, lines: [["phone", "Pixel", "Molten Flow", 1]] },
  ];
  let n = 1001;
  for (const p of [...plan].reverse()) {
    const person = PEOPLE[p.who];
    const user = await db.user.create({ data: { name: person.name, email: person.email, phone: person.phone, role: "CUSTOMER" } });
    const items = [];
    for (const [cat, like, design, qty] of p.lines) {
      const v = await variant(cat, like);
      if (!v) throw new Error(`no variant ${cat} ${like}`);
      const d = pick(design);
      items.push({
        variantId: v.id,
        productTitle: v.product.title,
        deviceName: `${v.deviceModel.brand} ${v.deviceModel.name}`.replace(/^(\w+) \1 /, "$1 "),
        sku: v.sku,
        unitInPaise: v.priceInPaise,
        quantity: qty,
        totalInPaise: v.priceInPaise * qty,
        imageUrl: d.imageUrl,
        customData: { designId: d.id, designName: d.name, designImageUrl: d.imageUrl, designPriceInPaise: 0 },
      });
    }
    const subtotal = items.reduce((s, i) => s + i.totalInPaise, 0);
    const shipping = subtotal >= 49900 ? 0 : 4900;
    const placedAt = new Date(Date.now() - p.days * 86400000 - 3600000 * (2 + p.who));
    await db.order.create({
      data: {
        orderNumber: `EPRO-${n}`,
        userId: user.id,
        email: person.email,
        phone: person.phone,
        status: p.status,
        paymentStatus: p.pay,
        subtotalInPaise: subtotal,
        shippingInPaise: shipping,
        taxInPaise: Math.round((subtotal * 18) / 118),
        totalInPaise: subtotal + shipping,
        shippingAddress: { fullName: person.name, line1: "12 Demo Street", line2: "Near Demo Junction", city: person.city, state: person.city === "Bengaluru" ? "Karnataka" : "Kerala", pincode: "680001", country: "IN", phone: person.phone },
        trackingNumber: p.track?.split(" ")[1] ?? null,
        courier: p.track?.split(" ")[0] ?? null,
        placedAt,
        items: { create: items },
        events: { create: [{ type: "pending", message: "Order placed", createdAt: placedAt }] },
        payments: { create: [{ razorpayOrderId: `order_demo_${n}`, razorpayPaymentId: `pay_demo_${n}`, amountInPaise: subtotal + shipping, status: "PAID", method: "upi" }] },
      },
    });
    n++;
  }
  await db.counter.upsert({ where: { name: "order" }, create: { name: "order", value: n - 1 }, update: { value: n - 1 } });

  const prod = await db.product.findFirst({ where: { status: "ACTIVE", slug: { startsWith: "phone" } } });
  if (prod) {
    await db.review.createMany({
      data: [
        { productId: prod.id, authorName: "Arjun Menon", rating: 5, title: "Perfect fit", body: "Fits my iPhone exactly. The camera cut-out is spot on.", approved: false },
        { productId: prod.id, authorName: "Sneha Pillai", rating: 4, title: "Looks great", body: "Took ten minutes to apply. Colours are just like the photo.", approved: false },
        { productId: prod.id, authorName: "Rahul Nair", rating: 5, title: "Second order", body: "Ordered again for my lens. Same quality.", approved: true },
      ],
    });
  }
  await db.discount.create({ data: { code: "WELCOME10", type: "PERCENT", value: 10, maxUses: 100, perUserLimit: 1 } });
  console.log("demo ready: orders", n - 1001);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
