// Copie para config.js apenas em desenvolvimento local.
// A chave publicável do Supabase pode ser usada no navegador; service_role e
// MERCADO_PAGO_ACCESS_TOKEN nunca devem estar neste arquivo.
window.CORE_CONFIG = {
  SUPABASE_URL: "https://SEU-PROJETO.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "SUA_CHAVE_PUBLICAVEL",
  CHECKOUT_ENDPOINT: "https://SEU-PROJETO.supabase.co/functions/v1/create-payment-preference"
};
