const BRL_ADMIN = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const DEMO_KEY = "core-products-demo-v1";
const ADMIN_EMAIL = "contato@corelimited.shop";
const $a = selector => document.querySelector(selector);
const $$a = selector => [...document.querySelectorAll(selector)];
const adminState = { products: [], search: "", category: "all", token: sessionStorage.getItem("core-admin-token") || "", editId: null, remote: false };

function cloneSeed() { return JSON.parse(JSON.stringify(window.CORE_CATALOG || [])); }
function demoLoad() { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || cloneSeed(); } catch { return cloneSeed(); } }
function configured() { const c = window.CORE_CONFIG || {}; return c.SUPABASE_URL && c.SUPABASE_PUBLISHABLE_KEY && !c.SUPABASE_URL.includes("SEU-PROJETO"); }
function headers(auth = false) { const c = window.CORE_CONFIG; return { apikey: c.SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json", ...(auth && adminState.token ? { Authorization: `Bearer ${adminState.token}` } : {}) }; }
function isAuthorizedAdmin(user) { return Boolean(user && String(user.email || "").toLowerCase() === ADMIN_EMAIL && user.app_metadata?.role === "admin"); }
function showLogin(message = "") {
  adminState.remote = false;
  $a("#loginPanel").hidden = false;
  $a("#dashboardPanel").hidden = true;
  $a("#logoutButton").hidden = true;
  $a("#loginMessage").textContent = message;
}
async function getCurrentAdmin() {
  if (!adminState.token) return null;
  const response = await fetch(`${window.CORE_CONFIG.SUPABASE_URL}/auth/v1/user`, { headers: headers(true) });
  if (!response.ok) return null;
  const user = await response.json();
  return isAuthorizedAdmin(user) ? user : null;
}

async function loadAdminProducts() {
  if (configured() && adminState.token) {
    const response = await fetch(`${window.CORE_CONFIG.SUPABASE_URL}/rest/v1/products?select=*,product_variants(*)&order=featured.asc`, { headers: headers(true) });
    if (response.ok) {
      adminState.remote = true;
      adminState.products = (await response.json()).map(row => ({ ...row, price: Math.round(Number(row.price) * 100), image: row.image_url, sizes: row.product_variants.map(v => v.size), stock: Object.fromEntries(row.product_variants.map(v => [String(v.size), Number(v.stock)])) }));
      $a("#connectionBadge").textContent = "Supabase conectado"; $a("#logoutButton").hidden = false; return true;
    }
    if (response.status === 401 || response.status === 403) { logout(false); showLogin("Sua sessão expirou. Entre novamente."); return false; }
    throw new Error("Não foi possível carregar o painel.");
  }
  adminState.remote = false; adminState.products = demoLoad(); $a("#connectionBadge").textContent = "Modo demonstração"; return true;
}

function visibleProducts() { const term = adminState.search.toLowerCase(); return adminState.products.filter(p => adminState.category === "all" || p.category === adminState.category).filter(p => !term || `${p.name} ${p.sku}`.toLowerCase().includes(term)); }
function totalStock(product) { return Object.values(product.stock || {}).reduce((sum, value) => sum + Number(value || 0), 0); }
function categoryName(value) { return ({ casual: "Casual", runner: "Runner", court: "Court", vestuario: "Vestuário" })[value] || value; }

function renderAdmin() {
  const active = adminState.products.filter(p => p.active !== false); const allStock = adminState.products.reduce((sum, p) => sum + totalStock(p), 0);
  $a("#activeMetric").textContent = active.length; $a("#stockMetric").textContent = allStock.toLocaleString("pt-BR");
  $a("#priceMetric").textContent = BRL_ADMIN.format(active.reduce((sum, p) => sum + p.price, 0) / Math.max(active.length, 1) / 100);
  $a("#alertMetric").textContent = adminState.products.reduce((sum, p) => sum + Object.values(p.stock || {}).filter(v => Number(v) <= 3).length, 0);
  $a("#adminProducts").innerHTML = visibleProducts().map(product => `<tr><td><div class="admin-product"><img src="${product.image}" alt=""><div><strong>${product.name}</strong><span>${product.sku}</span></div></div></td><td>${categoryName(product.category)}</td><td>${BRL_ADMIN.format(product.price / 100)}</td><td>${totalStock(product)} un.</td><td><span class="table-status ${product.active === false ? "is-off" : ""}">${product.active === false ? "Inativo" : "Ativo"}</span></td><td><button class="edit-button" data-edit="${product.id}">Editar</button></td></tr>`).join("");
  $$a("[data-edit]").forEach(button => button.addEventListener("click", () => openEdit(button.dataset.edit)));
}

function openEdit(id) {
  const product = adminState.products.find(p => p.id === id); if (!product) return; adminState.editId = id;
  const form = $a("#editForm"); form.elements.id.value = product.id; form.elements.name.value = product.name; form.elements.sku.value = product.sku; form.elements.price.value = (product.price / 100).toFixed(2); form.elements.category.value = product.category; form.elements.description.value = product.description || ""; form.elements.active.checked = product.active !== false;
  $a("#editTitle").textContent = product.name; $a("#stockEditor").innerHTML = product.sizes.map(size => `<label><span>${size}</span><input type="number" min="0" name="stock-${size}" value="${product.stock[String(size)] || 0}"></label>`).join("");
  $a("#editModal").hidden = false; document.body.classList.add("no-scroll");
}

async function saveProduct(event) {
  event.preventDefault(); const form = event.currentTarget; const product = adminState.products.find(p => p.id === adminState.editId); if (!product) return;
  const updated = { ...product, name: form.elements.name.value.trim(), sku: form.elements.sku.value.trim(), price: Math.round(Number(form.elements.price.value) * 100), category: form.elements.category.value, description: form.elements.description.value.trim(), active: form.elements.active.checked, stock: Object.fromEntries(product.sizes.map(size => [String(size), Number(form.elements[`stock-${size}`].value)])) };
  try {
    if (adminState.remote) await saveRemote(updated); else { adminState.products = adminState.products.map(p => p.id === updated.id ? updated : p); localStorage.setItem(DEMO_KEY, JSON.stringify(adminState.products)); }
    await loadAdminProducts(); renderAdmin(); closeEdit(); toastAdmin("Produto atualizado.");
  } catch (error) { $a("#editMessage").textContent = error.message; }
}

async function saveRemote(product) {
  const base = window.CORE_CONFIG.SUPABASE_URL; const productResponse = await fetch(`${base}/rest/v1/products?id=eq.${encodeURIComponent(product.id)}`, { method: "PATCH", headers: { ...headers(true), Prefer: "return=minimal" }, body: JSON.stringify({ name: product.name, sku: product.sku, price: product.price / 100, category: product.category, description: product.description, active: product.active }) });
  if (!productResponse.ok) throw new Error("Sem permissão para alterar o produto.");
  for (const [size, stock] of Object.entries(product.stock)) { const response = await fetch(`${base}/rest/v1/product_variants?product_id=eq.${encodeURIComponent(product.id)}&size=eq.${encodeURIComponent(size)}`, { method: "PATCH", headers: { ...headers(true), Prefer: "return=minimal" }, body: JSON.stringify({ stock }) }); if (!response.ok) throw new Error(`Falha ao atualizar o tamanho ${size}.`); }
}

async function login(event) {
  event.preventDefault(); const data = new FormData(event.currentTarget); $a("#loginMessage").textContent = "";
  const response = await fetch(`${window.CORE_CONFIG.SUPABASE_URL}/auth/v1/token?grant_type=password`, { method: "POST", headers: headers(false), body: JSON.stringify({ email: String(data.get("email") || "").trim().toLowerCase(), password: data.get("password") }) }); const result = await response.json();
  if (!response.ok || !result.access_token || !isAuthorizedAdmin(result.user)) { showLogin("E-mail ou senha inválidos."); return; }
  adminState.token = result.access_token; sessionStorage.setItem("core-admin-token", result.access_token); $a("#loginPanel").hidden = true; $a("#dashboardPanel").hidden = false;
  if (await loadAdminProducts()) renderAdmin();
}
function logout(reload = true) { sessionStorage.removeItem("core-admin-token"); adminState.token = ""; if (reload) location.reload(); }
function closeEdit() { $a("#editModal").hidden = true; document.body.classList.remove("no-scroll"); }
function toastAdmin(message) { const el = $a("#toast"); el.textContent = message; el.classList.add("is-visible"); setTimeout(() => el.classList.remove("is-visible"), 2500); }

async function initAdmin() {
  if (configured()) {
    if (!adminState.token) showLogin();
    else {
      const user = await getCurrentAdmin();
      if (!user) { logout(false); showLogin("Entre com uma conta administrativa autorizada."); }
      else { $a("#loginPanel").hidden = true; $a("#dashboardPanel").hidden = false; if (await loadAdminProducts()) renderAdmin(); }
    }
  } else { $a("#dashboardPanel").hidden = false; await loadAdminProducts(); renderAdmin(); }
  $a("#loginForm").addEventListener("submit", login); $a("#logoutButton").addEventListener("click", () => logout()); $a("#editForm").addEventListener("submit", saveProduct); $$a("[data-close-edit]").forEach(el => el.addEventListener("click", closeEdit));
  $a("#adminSearch").addEventListener("input", e => { adminState.search = e.target.value; renderAdmin(); }); $a("#adminCategory").addEventListener("change", e => { adminState.category = e.target.value; renderAdmin(); });
  $a("#resetDemoButton").addEventListener("click", () => { if (adminState.remote) return toastAdmin("Restauração bloqueada no banco conectado."); localStorage.removeItem(DEMO_KEY); adminState.products = cloneSeed(); renderAdmin(); toastAdmin("Dados demonstrativos restaurados."); });
}
initAdmin();
