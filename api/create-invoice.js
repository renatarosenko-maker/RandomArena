
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

function verifyInitData(initData, botToken) {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");

  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;

  const authDate = Number(params.get("auth_date"));
  const now = Math.floor(Date.now() / 1000);

  if (!Number.isFinite(authDate) || authDate > now + 60 || now - authDate > 86400) {
    return null;
  }

  const checkString = [...params.entries()]
    .filter(([key]) => key !== "hash" && key !== "signature")
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secret = createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();

  const calculated = createHmac("sha256", secret)
    .update(checkString)
    .digest();

  const received = Buffer.from(hash, "hex");

  if (
    received.length !== calculated.length ||
    !timingSafeEqual(received, calculated)
  ) return null;

  try {
    const user = JSON.parse(params.get("user") || "null");
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const token = process.env.BOT_TOKEN;
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!token || !supabaseUrl || !serviceKey) {
    return res.status(500).json({ ok: false, error: "Server configuration error" });
  }

  try {
    const user = verifyInitData(req.body?.initData, token);

    if (!user) {
      return res.status(401).json({ ok: false, error: "Authentication failed" });
    }

    const amount = 50;
    const payload = `ra_${randomUUID()}`;

    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json"
    };

    // Сначала сохраняем заказ в базе.
    const orderResponse = await fetch(`${supabaseUrl}/rest/v1/payment_orders`, {
      method: "POST",
      headers: {
        ...headers,
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        payload,
        kidsgram_id: String(user.id),
        username: user.username || null,
        amount,
        currency: "XTR",
        status: "pending"
      })
    });

    if (!orderResponse.ok) {
      return res.status(500).json({
        ok: false,
        error: "Could not create payment order"
      });
    }

    // Отправляем счёт в Kidsgram.
    const invoiceResponse = await fetch(
      `https://api-kidsgram.duckdns.org/bot${token}/sendInvoice`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: user.id,
          title: "RandomArena — пополнение",
          description: "Пополнение игрового баланса на 50 Stars",
          payload,
          currency: "XTR",
          prices: [{ label: "50 Stars", amount }]
        })
      }
    );

    const invoiceData = await invoiceResponse.json();

    if (!invoiceResponse.ok || !invoiceData.ok) {
      const deleteQuery = new URLSearchParams();
      deleteQuery.set("payload", `eq.${payload}`);

      await fetch(`${supabaseUrl}/rest/v1/payment_orders?${deleteQuery}`, {
        method: "DELETE",
        headers
      });

      return res.status(502).json({
        ok: false,
        error: invoiceData.description || "Could not send invoice"
      });
    }

    return res.status(200).json({
      ok: true,
      message: "Invoice sent",
      amount
    });

  } catch (error) {
    return res.status(500).json({
      ok: false,
      error: "Server error"
    });
  }
}
