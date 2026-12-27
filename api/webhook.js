
import { timingSafeEqual } from "node:crypto";

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

async function supabaseRequest(path, options = {}) {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) throw new Error("Supabase configuration missing");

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

async function logEvent(event) {
  try {
    await supabaseRequest("webhook_events", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(event)
    });
  } catch (error) {
    // Диагностическая запись не должна ломать webhook.
  }
}

async function getOrder(payload) {
  const query = new URLSearchParams();
  query.set("payload", `eq.${payload}`);
  query.set("select", "payload,kidsgram_id,username,amount,currency,status");

  const response = await supabaseRequest(`payment_orders?${query}`);
  if (!response.ok) throw new Error("Could not load order");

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
    throw new Error("Could not answer pre-checkout");
  }
}

async function handlePreCheckout(query, updateId) {
  const payload = query.invoice_payload;
  const userId = String(query.from?.id || "");
  const amount = Number(query.total_amount);
  const currency = query.currency;

  const order = payload ? await getOrder(payload) : null;

  const valid = Boolean(
    order &&
    order.status === "pending" &&
    order.kidsgram_id === userId &&
    Number(order.amount) === amount &&
    order.currency === currency &&
    currency === "XTR" &&
    amount >= 50
  );

  await logEvent({
    update_id: updateId,
    event_type: valid ? "pre_checkout_valid" : "pre_checkout_rejected",
    user_id: userId || null,
    payload: payload || null,
    amount: Number.isFinite(amount) ? amount : null,
    currency: currency || null
  });

  await answerPreCheckout(
    query,
    valid,
    valid ? undefined : "Заказ не найден или его данные не совпадают"
  );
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

  if (!response.ok) throw new Error("Could not update order");
}

async function handleSuccessfulPayment(message, updateId) {
  const payment = message.successful_payment;
  const userId = String(message.from?.id || "");
  const payload = payment.invoice_payload;
  const amount = Number(payment.total_amount);
  const currency = payment.currency;

  await logEvent({
    update_id: updateId,
    event_type: "successful_payment_received",
    user_id: userId || null,
    payload: payload || null,
    amount: Number.isFinite(amount) ? amount : null,
    currency: currency || null
  });

  const chargeId =
    payment.telegram_payment_charge_id ||
    payment.provider_payment_charge_id;

  if (!payload || !userId || !chargeId || currency !== "XTR" || amount < 50) {
    await logEvent({
      update_id: updateId,
      event_type: "payment_invalid_fields",
      user_id: userId || null,
      payload: payload || null,
      amount: Number.isFinite(amount) ? amount : null,
      currency: currency || null,
      error: "Missing payload, user, charge ID or invalid amount/currency"
    });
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
    await logEvent({
      update_id: updateId,
      event_type: "payment_order_mismatch",
      user_id: userId,
      payload,
      amount,
      currency,
      error: "Order missing or payment data mismatch"
    });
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
    const details = await response.text();
    throw new Error(`Payment RPC failed: ${details.slice(0, 300)}`);
  }

  const result = await response.json();

  if (result === true) {
    await markOrderPaid(payload);
  }

  await logEvent({
    update_id: updateId,
    event_type: result === true ? "payment_credited" : "payment_duplicate",
    user_id: userId,
    payload,
    amount,
    currency
  });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false });
  }

  const update = req.body || {};
  const updateId = Number.isFinite(Number(update.update_id))
    ? Number(update.update_id)
    : null;

  let eventType = "other_update";
  if (update.pre_checkout_query) eventType = "pre_checkout_received";
  if (update.message?.successful_payment) eventType = "successful_payment_received";
  if (update.message) eventType = update.message.successful_payment
    ? "successful_payment_received"
    : "message_received";

  const suppliedSecret = req.headers["x-telegram-bot-api-secret-token"];
  const secret = process.env.KIDSGRAM_WEBHOOK_SECRET;

  if (!secret || !safeEqual(suppliedSecret, secret)) {
    await logEvent({
      update_id: updateId,
      event_type: "unauthorized_webhook",
      error: "Webhook secret mismatch"
    });
    return res.status(401).json({ ok: false });
  }

  try {
    await logEvent({
      update_id: updateId,
      event_type: eventType,
      user_id: String(
        update.pre_checkout_query?.from?.id ||
        update.message?.from?.id ||
        ""
      ) || null,
      payload:
        update.pre_checkout_query?.invoice_payload ||
        update.message?.successful_payment?.invoice_payload ||
        null,
      amount:
        update.pre_checkout_query?.total_amount ??
        update.message?.successful_payment?.total_amount ??
        null,
      currency:
        update.pre_checkout_query?.currency ||
        update.message?.successful_payment?.currency ||
        null
    });

    if (update.pre_checkout_query) {
      await handlePreCheckout(update.pre_checkout_query, updateId);
    }

    if (update.message?.successful_payment) {
      await handleSuccessfulPayment(update.message, updateId);
    }

    return res.status(200).json({ ok: true });
  } catch (error) {
    await logEvent({
      update_id: updateId,
      event_type: "webhook_error",
      error: String(error.message || "Unknown error").slice(0, 300)
    });

    return res.status(500).json({ ok: false });
  }
}
