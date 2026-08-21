import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

async function validSignature(signature: string, requestId: string, dataId: string, secret: string) {
  const parts = Object.fromEntries(signature.split(",").map((item) => item.trim().split("=", 2)));
  const ts = parts.ts;
  const expected = parts.v1;
  if (!ts || !expected || !/^\d+$/.test(ts)) return false;
  const age = Math.abs(Date.now() - Number(ts) * 1000);
  if (age > 10 * 60 * 1000) return false;
  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(manifest));
  const digest = [...new Uint8Array(signed)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return safeEqual(digest, expected.toLowerCase());
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("ok", { status: 200 });
  const accessToken = Deno.env.get("MERCADO_PAGO_ACCESS_TOKEN");
  const webhookSecret = Deno.env.get("MERCADO_PAGO_WEBHOOK_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!accessToken || !webhookSecret || !supabaseUrl || !serviceRole) return new Response("Configuração incompleta", { status: 503 });

  try {
    const url = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const paymentId = String(body?.data?.id || url.searchParams.get("data.id") || "");
    const signature = request.headers.get("x-signature") || "";
    const requestId = request.headers.get("x-request-id") || "";
    if (!paymentId || !requestId || !await validSignature(signature, requestId, paymentId, webhookSecret)) {
      return new Response("Assinatura inválida", { status: 401 });
    }

    const paymentResponse = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { "Authorization": `Bearer ${accessToken}` }
    });
    if (!paymentResponse.ok) throw new Error("Falha ao consultar pagamento");
    const payment = await paymentResponse.json();
    const statusMap: Record<string,string> = { approved: "approved", rejected: "rejected", cancelled: "cancelled", refunded: "refunded" };
    const status = statusMap[payment.status] || "pending";
    if (!payment.external_reference || typeof payment.transaction_amount !== "number") throw new Error("Pagamento sem referência");

    const supabase = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false } });
    const { data, error } = await supabase.rpc("finalize_mercadopago_payment", {
      p_external_reference: String(payment.external_reference),
      p_payment_id: paymentId,
      p_status: status,
      p_customer_email: String(payment.payer?.email || ""),
      p_amount: Number(payment.transaction_amount)
    });
    if (error) throw error;
    return new Response(JSON.stringify({ received: true, status: data }), { status: 200, headers: { "content-type": "application/json" } });
  } catch (error) {
    console.error(error);
    return new Response("Erro", { status: 500 });
  }
});
