import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const headers = (origin: string) => ({
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "content-type": "application/json"
});
const reply = (origin: string, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: headers(origin) });

Deno.serve(async (request) => {
  const storeUrl = Deno.env.get("STORE_URL") || "";
  const allowedOrigin = new URL(storeUrl || "https://invalid.local").origin;
  const requestOrigin = request.headers.get("origin") || allowedOrigin;
  const corsOrigin = requestOrigin === allowedOrigin ? allowedOrigin : "null";
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: headers(corsOrigin) });
  if (request.method !== "POST") return reply(corsOrigin, { error: "Método não permitido" }, 405);
  if (requestOrigin !== allowedOrigin) return reply(corsOrigin, { error: "Origem não autorizada" }, 403);

  let orderId: string | null = null;
  try {
    const accessToken = Deno.env.get("MERCADO_PAGO_ACCESS_TOKEN");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const testMode = Deno.env.get("PAYMENT_TEST_MODE") === "true";
    if (!accessToken || !supabaseUrl || !serviceRole || !storeUrl) {
      return reply(corsOrigin, { error: "Pagamento aguardando configuração segura no servidor." }, 503);
    }

    const payload = await request.json().catch(() => null) as { items?: unknown } | null;
    if (!payload || !Array.isArray(payload.items) || payload.items.length < 1 || payload.items.length > 20) {
      return reply(corsOrigin, { error: "Sacola inválida" }, 400);
    }
    const items = payload.items.map((raw: unknown) => {
      const item = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
      if (typeof item.productId !== "string" || item.productId.length < 1 || item.productId.length > 80 ||
          typeof item.size !== "string" || item.size.length < 1 || item.size.length > 20 ||
          !Number.isInteger(item.quantity) || Number(item.quantity) < 1 || Number(item.quantity) > 10) {
        throw new Error("Item inválido");
      }
      return { productId: item.productId, size: item.size, quantity: Number(item.quantity) };
    });

    const supabase = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false } });
    const externalReference = crypto.randomUUID();
    const { data: order, error: orderError } = await supabase.rpc("create_checkout_order", {
      p_external_reference: externalReference,
      p_items: items,
      // Homologação encerrada: produtos inativos são recusados inclusive por chamadas manuais.
      p_allow_test: false
    });
    if (orderError) throw new Error(orderError.message);
    orderId = String(order.orderId);

    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 60 * 1000);
    const preferencePayload = {
      items: order.items,
      external_reference: externalReference,
      binary_mode: true,
      expires: true,
      expiration_date_from: now.toISOString(),
      expiration_date_to: expires.toISOString(),
      back_urls: {
        success: `${storeUrl}/?payment=success`,
        pending: `${storeUrl}/?payment=pending`,
        failure: `${storeUrl}/?payment=failure`
      },
      auto_return: "approved",
      statement_descriptor: "CORE LIMITED"
    };
    const preferenceResponse = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": externalReference
      },
      body: JSON.stringify(preferencePayload)
    });
    const preference = await preferenceResponse.json();
    if (!preferenceResponse.ok) throw new Error(preference.message || "Mercado Pago recusou a preferência");

    const { error: updateError } = await supabase.from("orders")
      .update({ mercado_pago_preference_id: preference.id, updated_at: new Date().toISOString() })
      .eq("id", orderId);
    if (updateError) throw updateError;

    const checkoutUrl = testMode ? (preference.sandbox_init_point || preference.init_point) : preference.init_point;
    if (!checkoutUrl) throw new Error("URL de checkout não recebida");
    return reply(corsOrigin, { checkoutUrl, orderId });
  } catch (error) {
    console.error(error);
    if (orderId) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (supabaseUrl && serviceRole) {
        const supabase = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false } });
        await supabase.rpc("release_checkout_order", { p_order_id: orderId });
      }
    }
    const message = error instanceof Error && /Produto|estoque|Item|Sacola/.test(error.message)
      ? error.message : "Não foi possível iniciar o pagamento.";
    return reply(corsOrigin, { error: message }, 500);
  }
});
