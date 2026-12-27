
import { timingSafeEqual } from "node:crypto";

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const first = Buffer.from(a);
  const second = Buffer.from(b);
  return first.length === second.length && timingSafeEqual(first, second);
}

async function supabaseRequest(path, options = {}) {
  const url = process.env.SUPABASE_URL.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  return fetch(`${url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...options.headers
    }
  });
}

async function getOrder(payload) {
  const query = new URLSearchParams();
  query.set("payload", `eq.${payload}`);
  query.set("select", "payload,kidsgram_id,username,amount,currency,status");

  const response = await supabaseRequest(`payment_orders?${query}`);

  if (!response.ok) throw new Error("Could not load payment order");

  const orders = await response.json();
  return orders[0] || null;
}

async function answerPreCheckout(query, ok, errorMessage) {
  const token = process.env.BOT_TOKEN;

  const response = await fetch(
    `https://api-kidsgram.duckdns.org/bot${token}/answerPreCheckoutQuery`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pre_checkout_query_id: query.id,
        ok,
        ...(errorMessage ? { error_message: errorMessage } : {})
      })
    }
  );

  const data = await response.json();

  if (!response.ok || !data.ok) {
    throw new Error("Could not answer pre-checkout query");
  }
}

async function handlePreCheckout(query) {
  const payload = query.invoice_payload;
  const userId = String(query.from?.id || "");
  const amount = Number(query.total_amount);
  const currency = query.currency;

  if (!payload || !userId) {
    await answerPreCheckout(query, false, "Некорректные данные заказа");
    return;
  }

  const order = await getOrder(payload);

  if (
    !order ||
    order.status !== "pending" ||
    order.kidsgram_id !== userId ||
    Number(order.amount) !== amount ||
    order.currency !== currency ||
    currency !== "XTR" ||
    amount < 50
  ) {
    await answerPreCheckout(
      query,
      false,
      "Заказ не найден или его данные не совпадают"
    );
    return;
  }

  await answerPreCheckout(query, true);
}

async function markOrderPaid(payload) {
  const query = new URLSearchParams();
  query.set("payload", `eq.${payload}`);
  query.set("status", "eq.pending");

  const response = await supabaseRequest(
    `payment_orders?${query}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ status: "paid" })
    }
  );

  if (!response.ok) throw new Error("Could not update order status");
}

async function handleSuccessfulPayment(message) {
  const payment = message.successful_payment;
  const userId = String(message.from?.id || "");
  const payload = payment.invoice_payload;
  const amount = Number(payment.total_amount);
  const currency = payment.currency;
  const chargeId = payment.telegram_payment_charge_id;

  if (!payload || !userId || !chargeId || currency !== "XTR" || amount < 50) {
    return;
  }

  const order = await getOrder(payload);

  if (
    !order ||
    order.status !== "pending" ||
    order.kidsgram_id !== userId ||
    Number(order.amount) !== amount ||
    order.currency !== currency
  ) {
    return;
  }

  const response = await supabaseRequest("rpc/process_star_payment", {
    method: "POST",
    body: JSON.stringify({
      p_kidsgram_id: userId,
      p_username: message.from?.username || null,
      p_payload: payload,
      p_provider_charge_id: chargeId,
      p_amount: amount,
      p_currency: currency
    })
  });

  if (!response.ok) {
    throw new Error("Could not process payment");
  }

  const result = await response.json();

  if (result === true) {
    await markOrderPaid(payload);
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false });
  }

  const secret = process.env.KIDSGRAM_WEBHOOK_SECRET;
  const suppliedSecret = req.headers["x-telegram-bot-api-secret-token"];

  if (!secret || !safeEqual(suppliedSecret, secret)) {
    return res.status(401).json({ ok: false });
  }

  if (
    !process.env.BOT_TOKEN ||
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    return res.status(500).json({ ok: false });
  }

  try {
    const update = req.body;

    if (update?.pre_checkout_query) {
      await handlePreCheckout(update.pre_checkout_query);
    }

    if (update?.message?.successful_payment) {
      await handleSuccessfulPayment(update.message);
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    return res.status(500).json({ ok: false });
  }
}

