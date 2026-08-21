import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "Método não permitido" }, 405);

  try {
    const accessToken = Deno.env.get("MERCADO_PAGO_ACCESS_TOKEN");
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const storeUrl = Deno.env.get("STORE_URL");
    if (!accessToken || !supabaseUrl || !serviceRole || !storeUrl) throw new Error("Configuração do servidor incompleta");

    const { items } = await request.json();
    if (!Array.isArray(items) || items.length < 1 || items.length > 20) return json({ error: "Sacola inválida" }, 400);
    const supabase = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false } });
    const normalized = items.map((item: Record<string, unknown>) => ({ productId: String(item.productId || ""), size: String(item.size || ""), quantity: Math.max(1, Math.min(10, Number(item.quantity || 1))) }));
    const productIds = [...new Set(normalized.map(item => item.productId))];
    const { data: products, error } = await supabase.from("products").select("id,name,price,active,product_variants(id,size,stock,reserved)").in("id", productIds).eq("active", true);
    if (error) throw error;

    const orderItems = normalized.map(item => {
      const product = products?.find(row => row.id === item.productId);
      const variant = product?.product_variants?.find((row: Record<string, unknown>) => String(row.size) === item.size);
      if (!product || !variant || Number(variant.stock) - Number(variant.reserved) < item.quantity) throw new Error(`Produto ou estoque indisponível: ${item.productId}/${item.size}`);
      return { product, variant, ...item };
    });
    const total = orderItems.reduce((sum, item) => sum + Number(item.product.price) * item.quantity, 0);
    const externalReference = crypto.randomUUID();
    const preferencePayload = {
      items: orderItems.map(item => ({ id: `${item.product.id}-${item.size}`, title: `${item.product.name} • Tam. ${item.size}`, quantity: item.quantity, currency_id: "BRL", unit_price: Number(item.product.price) })),
      external_reference: externalReference,
      back_urls: { success: `${storeUrl}/?payment=success`, pending: `${storeUrl}/?payment=pending`, failure: `${storeUrl}/?payment=failure` },
      auto_return: "approved",
      notification_url: `${supabaseUrl}/functions/v1/mercadopago-webhook`,
      statement_descriptor: "CORE LIMITED"
    };
    const preferenceResponse = await fetch("https://api.mercadopago.com/checkout/preferences", { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", "X-Idempotency-Key": externalReference }, body: JSON.stringify(preferencePayload) });
    const preference = await preferenceResponse.json();
    if (!preferenceResponse.ok) throw new Error(preference.message || "Mercado Pago recusou a preferência");

    const { data: order, error: orderError } = await supabase.from("orders").insert({ external_reference: externalReference, mercado_pago_preference_id: preference.id, total }).select("id").single();
    if (orderError) throw orderError;
    const { error: itemsError } = await supabase.from("order_items").insert(orderItems.map(item => ({ order_id: order.id, product_id: item.product.id, variant_id: item.variant.id, product_name: item.product.name, size: item.size, quantity: item.quantity, unit_price: Number(item.product.price) })));
    if (itemsError) throw itemsError;
    return json({ checkoutUrl: preference.init_point, orderId: order.id });
  } catch (error) { console.error(error); return json({ error: error instanceof Error ? error.message : "Erro interno" }, 500); }
});
