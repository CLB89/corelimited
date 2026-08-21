import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

Deno.serve(async (request) => {
  const accessToken = Deno.env.get("MERCADO_PAGO_ACCESS_TOKEN");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRole = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!accessToken || !supabaseUrl || !serviceRole) return new Response("Configuração incompleta", { status: 500 });
  try {
    const url = new URL(request.url); const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
    const paymentId = String(body?.data?.id || url.searchParams.get("data.id") || "");
    if (!paymentId) return new Response("ok");
    const paymentResponse = await fetch(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!paymentResponse.ok) throw new Error("Falha ao consultar pagamento");
    const payment = await paymentResponse.json();
    const statusMap: Record<string,string> = { approved: "approved", rejected: "rejected", cancelled: "cancelled", refunded: "refunded" };
    const status = statusMap[payment.status] || "pending";
    const supabase = createClient(supabaseUrl, serviceRole, { auth: { persistSession: false } });
    const { data: order, error } = await supabase.from("orders").update({ mercado_pago_payment_id: paymentId, status, customer_email: payment.payer?.email || null, updated_at: new Date().toISOString() }).eq("external_reference", payment.external_reference).select("id,status").single();
    if (error) throw error;
    // A baixa definitiva do estoque será adicionada após validar assinatura do webhook e idempotência em homologação.
    return new Response(JSON.stringify({ received: true, order: order.id, status: order.status }), { headers: { "content-type": "application/json" } });
  } catch (error) { console.error(error); return new Response("Erro", { status: 500 }); }
});
