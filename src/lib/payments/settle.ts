import "server-only";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";

/**
 * Settling an order once the gateway says so.
 *
 * These used to live in app/payment-actions.ts, a "use server" file -
 * which makes every export a POST endpoint anyone can call. Neither
 * checks who is asking (they trust their caller to have verified the
 * gateway's signature), so as actions they were one import away from
 * "anyone can mark any order paid". Here they are plain server
 * functions: callable from the webhook route and from confirmPayment
 * after verification, and from nothing in the browser.
 */

/**
 * Mark an order paid, once.
 *
 * Called by the checkout handshake and by the webhook, and they race:
 * both are written so the second one finds the work done and changes
 * nothing. An order already PAID is left alone, and the event is only
 * written when the status actually moves - otherwise the history fills
 * with "paid" twice for one payment.
 */
export async function markPaid(opts: {
  orderNumber: string;
  providerOrderId: string | null;
  providerPaymentId: string;
  source: "checkout" | "webhook";
}): Promise<void> {
  const order = await db.order.findUnique({
    where: { orderNumber: opts.orderNumber },
    select: { id: true, paymentStatus: true, status: true },
  });
  if (!order) return;

  if (order.paymentStatus === "PAID") return;

  await db.$transaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: "PAID",
        // Paid is the signal to start cutting, so it confirms itself.
        status: order.status === "PENDING" ? "CONFIRMED" : order.status,
      },
    });

    if (opts.providerOrderId) {
      await tx.payment.updateMany({
        where: { razorpayOrderId: opts.providerOrderId },
        data: {
          razorpayPaymentId: opts.providerPaymentId,
          status: "PAID",
        },
      });
    }

    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        type: "paid",
        message: "Payment received",
        actor: opts.source,
      },
    });
  });

  try {
    revalidatePath("/admin", "layout");
    revalidatePath(`/order/${opts.orderNumber}`);
  } catch {
    // A webhook is not a page request. The write stands.
  }
}

/** Record a failed attempt without touching the order's own status. */
export async function markPaymentFailed(opts: {
  providerOrderId: string | null;
  providerPaymentId: string | null;
  reason?: string;
}): Promise<void> {
  if (!opts.providerOrderId) return;

  const payment = await db.payment.findUnique({
    where: { razorpayOrderId: opts.providerOrderId },
    select: { id: true, orderId: true },
  });
  if (!payment) return;

  await db.payment.update({
    where: { id: payment.id },
    data: {
      status: "FAILED",
      razorpayPaymentId: opts.providerPaymentId ?? undefined,
      errorDesc: opts.reason ?? null,
    },
  });

  await db.orderEvent.create({
    data: {
      orderId: payment.orderId,
      type: "payment_failed",
      message: opts.reason ? `Payment failed: ${opts.reason}` : "Payment failed",
      actor: "webhook",
    },
  });
}
