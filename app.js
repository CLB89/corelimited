const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const STORAGE_KEY = "core-cart-v1";
const DEMO_PRODUCTS_KEY = "core-products-demo-v1";
const state = { products: [], cart: readJson(STORAGE_KEY, []), category: "all", search: "", sort: "featured", selectedProduct: null, selectedSize: null };

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

function normalizeSupabaseProduct(row) {
  const variants = row.product_variants || [];
  return {
    ...row,
    price: Math.round(Number(row.price) * 100),
    image: row.image_url,
    sizes: variants.map(v => v.size),
    stock: Object.fromEntries(variants.map(v => [String(v.size), Number(v.stock)]))
  };
}

async function loadProducts() {
  const config = window.CORE_CONFIG || {};
  if (config.SUPABASE_URL && config.SUPABASE_PUBLISHABLE_KEY && !config.SUPABASE_URL.includes("SEU-PROJETO")) {
    try {
      const url = `${config.SUPABASE_URL}/rest/v1/products?select=*,product_variants(*)&active=eq.true&order=featured.asc`;
      const response = await fetch(url, { headers: { apikey: config.SUPABASE_PUBLISHABLE_KEY } });
      if (!response.ok) throw new Error("Catálogo indisponível");
      state.products = (await response.json()).map(normalizeSupabaseProduct);
      $("#catalogStatus").textContent = "Catálogo sincronizado";
      return;
    } catch (error) { console.warn("Usando catálogo demonstrativo:", error.message); }
  }
  state.products = readJson(DEMO_PRODUCTS_KEY, window.CORE_CATALOG || []);
  $("#catalogStatus").textContent = "Prévia do MVP • preços e estoque editáveis no painel administrativo";
}

function filteredProducts() {
  const term = state.search.trim().toLowerCase();
  const list = state.products.filter(product => product.active !== false)
    .filter(product => state.category === "all" || product.category === state.category)
    .filter(product => !term || `${product.name} ${product.color} ${product.category}`.toLowerCase().includes(term));
  return list.sort((a, b) => {
    if (state.sort === "price-asc") return a.price - b.price;
    if (state.sort === "price-desc") return b.price - a.price;
    if (state.sort === "name") return a.name.localeCompare(b.name, "pt-BR");
    return (a.featured || 99) - (b.featured || 99);
  });
}

function renderProducts() {
  const products = filteredProducts();
  $("#productGrid").innerHTML = products.length ? products.map(product => `
    <article class="product-card">
      <button class="product-image" data-product="${product.id}" aria-label="Ver ${product.name}">
        <img src="${product.image}" alt="${product.name}" loading="lazy"><span class="product-badge">${product.badge || "Premium"}</span>
      </button>
      <div class="product-info"><span>${categoryLabel(product.category)} • ${product.color}</span><h3>${product.name}</h3>
        <div><strong>${BRL.format(product.price / 100)}</strong><button class="quick-add" data-product="${product.id}">Ver opções</button></div>
      </div>
    </article>`).join("") : `<div class="empty-state">Nenhum produto encontrado para esse filtro.</div>`;
  $$('[data-product]').forEach(button => button.addEventListener("click", () => openProduct(button.dataset.product)));
}

function categoryLabel(category) { return ({ casual: "Casual", runner: "Runner", court: "Court", vestuario: "Vestuário" })[category] || category; }

function openProduct(id) {
  const product = state.products.find(item => item.id === id);
  if (!product) return;
  state.selectedProduct = product; state.selectedSize = null;
  $("#modalImage").src = product.image; $("#modalImage").alt = product.name;
  $("#modalCategory").textContent = `${categoryLabel(product.category)} • ${product.color}`;
  $("#modalTitle").textContent = product.name; $("#modalDescription").textContent = product.description;
  $("#modalPrice").textContent = BRL.format(product.price / 100);
  $("#modalSizes").innerHTML = product.sizes.map(size => `<button class="size-button" data-size="${size}" ${Number(product.stock[String(size)] || 0) < 1 ? "disabled" : ""}>${size}</button>`).join("");
  $("#stockMessage").textContent = "Selecione um tamanho para consultar o estoque.";
  $$("[data-size]").forEach(button => button.addEventListener("click", () => selectSize(button.dataset.size, button)));
  $("#productModal").hidden = false; document.body.classList.add("no-scroll");
}

function selectSize(size, button) {
  state.selectedSize = String(size); $$("[data-size]").forEach(item => item.classList.remove("is-active")); button.classList.add("is-active");
  const stock = Number(state.selectedProduct.stock[state.selectedSize] || 0);
  $("#stockMessage").textContent = stock <= 3 ? `Últimas ${stock} unidades neste tamanho.` : `${stock} unidades disponíveis.`;
}

function addSelectedToCart() {
  if (!state.selectedSize) return toast("Escolha um tamanho antes de adicionar.");
  const product = state.selectedProduct;
  const existing = state.cart.find(item => item.productId === product.id && item.size === state.selectedSize);
  const available = Number(product.stock[state.selectedSize] || 0);
  if (existing && existing.quantity >= available) return toast("Quantidade máxima disponível atingida.");
  if (existing) existing.quantity += 1; else state.cart.push({ productId: product.id, size: state.selectedSize, quantity: 1 });
  saveCart(); closeProduct(); openCart(); toast("Produto adicionado à sacola.");
}

function saveCart() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.cart)); renderCart(); }

function cartDetails() {
  return state.cart.map(item => ({ ...item, product: state.products.find(product => product.id === item.productId) })).filter(item => item.product);
}

function renderCart() {
  const items = cartDetails();
  $("#cartCount").textContent = items.reduce((sum, item) => sum + item.quantity, 0);
  $("#cartItems").innerHTML = items.length ? items.map(item => `
    <article class="cart-item"><img src="${item.product.image}" alt=""><div><h3>${item.product.name}</h3><span>Tamanho ${item.size}</span>
      <div class="cart-item-bottom"><strong>${BRL.format(item.product.price * item.quantity / 100)}</strong>
      <div class="quantity"><button data-action="minus" data-key="${item.productId}|${item.size}">−</button><span>${item.quantity}</span><button data-action="plus" data-key="${item.productId}|${item.size}">+</button></div></div>
      <button class="remove-item" data-action="remove" data-key="${item.productId}|${item.size}">Remover</button></div></article>`).join("") : `<div class="empty-state">Sua sacola está vazia.</div>`;
  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  $("#cartSubtotal").textContent = BRL.format(subtotal / 100);
  $$('[data-action]').forEach(button => button.addEventListener("click", () => updateCart(button.dataset.key, button.dataset.action)));
}

function updateCart(key, action) {
  const [productId, size] = key.split("|"); const item = state.cart.find(row => row.productId === productId && row.size === size);
  if (!item) return;
  const product = state.products.find(row => row.id === productId);
  if (action === "remove" || (action === "minus" && item.quantity === 1)) state.cart = state.cart.filter(row => row !== item);
  else if (action === "minus") item.quantity -= 1;
  else if (action === "plus" && item.quantity < Number(product.stock[size] || 0)) item.quantity += 1;
  saveCart();
}

async function checkout() {
  const items = cartDetails(); if (!items.length) return toast("Sua sacola está vazia.");
  const endpoint = window.CORE_CONFIG?.CHECKOUT_ENDPOINT;
  if (!endpoint || endpoint.includes("SEU-PROJETO")) return toast("Checkout preparado. Falta conectar o novo projeto Supabase e as credenciais de teste do Mercado Pago.", 6000);
  $("#checkoutButton").disabled = true; $("#checkoutButton").textContent = "Abrindo Mercado Pago…";
  try {
    const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", apikey: window.CORE_CONFIG.SUPABASE_PUBLISHABLE_KEY }, body: JSON.stringify({ items: items.map(({ productId, size, quantity }) => ({ productId, size, quantity })) }) });
    const result = await response.json(); if (!response.ok || !result.checkoutUrl) throw new Error(result.error || "Não foi possível iniciar o pagamento");
    window.location.assign(result.checkoutUrl);
  } catch (error) { toast(error.message, 6000); $("#checkoutButton").disabled = false; $("#checkoutButton").textContent = "Ir para o pagamento"; }
}

function closeProduct() { $("#productModal").hidden = true; document.body.classList.remove("no-scroll"); }
function openCart() { $("#cartDrawer").hidden = false; document.body.classList.add("no-scroll"); }
function closeCart() { $("#cartDrawer").hidden = true; document.body.classList.remove("no-scroll"); }
function toast(message, time = 3000) { const el = $("#toast"); el.textContent = message; el.classList.add("is-visible"); clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("is-visible"), time); }

async function init() {
  await loadProducts(); renderProducts(); renderCart(); $("#year").textContent = new Date().getFullYear();
  $$("[data-category]").forEach(button => button.addEventListener("click", () => { state.category = button.dataset.category; $$("[data-category]").forEach(item => item.classList.toggle("is-active", item === button)); renderProducts(); }));
  $("#searchInput").addEventListener("input", event => { state.search = event.target.value; renderProducts(); });
  $("#searchButton").addEventListener("click", () => { $("#searchInput").focus(); $("#novidades").scrollIntoView({ behavior: "smooth" }); });
  $("#sortSelect").addEventListener("change", event => { state.sort = event.target.value; renderProducts(); });
  $("#cartButton").addEventListener("click", openCart); $$('[data-close-cart]').forEach(el => el.addEventListener("click", closeCart));
  $$('[data-close-modal]').forEach(el => el.addEventListener("click", closeProduct)); $("#addToCartButton").addEventListener("click", addSelectedToCart); $("#checkoutButton").addEventListener("click", checkout);
  $("#newsletterForm").addEventListener("submit", event => { event.preventDefault(); event.currentTarget.reset(); toast("Cadastro recebido. Integraremos a lista ao banco na próxima etapa."); });
  document.addEventListener("keydown", event => { if (event.key === "Escape") { closeProduct(); closeCart(); } });
}

init();
