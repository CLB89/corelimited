/*
  CORE Limited - Landing + Loja (front-end)
  ------------------------------------------------
  Como publicar com WhatsApp de verdade:
    - Se você quiser abrir direto numa conversa específica, defina WA_PHONE com o DDI+DDD+numero (somente dígitos)
      Ex.: const WA_PHONE = '5511999999999'
    - Se deixar vazio, vai abrir o WhatsApp e permitir escolher o contato.
*/

const WA_PHONE = ''; // <-- coloque aqui o número oficial (apenas dígitos) quando quiser.

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const PRODUCTS = [
  {
    id: 'core-minimal-tee',
    name: 'Camiseta CORE Lifestyle (Minimal)',
    price: 12990,
    category: 'minimal',
    badge: 'Minimal',
    image: 'assets/product-core-lifestyle-front.jpg',
    gallery: ['assets/product-core-lifestyle-front.jpg'],
    desc: 'Modelagem street fit, malha 100% algodão e logo discreto para o dia a dia. Perfeita para treino e lifestyle.',
    tags: ['minimal', 'oversize', 'street'],
    sizes: ['P', 'M', 'G', 'GG'],
  },
  {
    id: 'pressao-tee',
    name: 'Camiseta “Pressão que nos faz crescer”',
    price: 13990,
    category: 'faith',
    badge: 'FRASE',
    image: 'assets/product-pressao-back.jpg',
    gallery: ['assets/product-pressao-back.jpg', 'assets/lookbook-trio-quotes.jpg'],
    desc: 'Mensagem forte, estampa com textura e presença. Para lembrar que a evolução vem no desconforto.',
    tags: ['pressão', 'crescer', 'disciplina'],
    sizes: ['P', 'M', 'G', 'GG'],
  },
  {
    id: 'cross-core-tee',
    name: 'Camiseta CORE Lifestyle (Cross Emblem)',
    price: 13990,
    category: 'cross',
    badge: 'BEST',
    image: 'assets/art-cross-core-lifestyle.jpg',
    gallery: ['assets/art-cross-core-lifestyle.jpg', 'assets/product-cross-back-model.jpg'],
    desc: 'Arte pesada com cruz e textura “grit”. Feita para quem carrega propósito e disciplina no peito.',
    tags: ['cross', 'grit', 'core'],
    sizes: ['P', 'M', 'G', 'GG'],
  },
  {
    id: 'god-is-good-tee',
    name: 'Camiseta “God is good, all the time”',
    price: 13990,
    category: 'faith',
    badge: 'FÉ',
    image: 'assets/product-god-is-good-back.jpg',
    gallery: ['assets/product-god-is-good-back.jpg'],
    desc: 'Tipografia clássica, contraste forte e mensagem direta. Uma peça que fala por você.',
    tags: ['god', 'faith', 'all the time'],
    sizes: ['P', 'M', 'G', 'GG'],
  },
  {
    id: 'brasil-capsule-art',
    name: 'Poster/Estampa “Brasil CORE” (Capsule)',
    price: 14990,
    category: 'brasil',
    badge: 'CAPSULE',
    image: 'assets/art-brasil-core.jpg',
    gallery: ['assets/art-brasil-core.jpg'],
    desc: 'Arte vibrante com assinatura CORE. Ótima para estampa costa total (capsule).',
    tags: ['brasil', 'capsule', 'arte'],
    sizes: ['P', 'M', 'G', 'GG'],
  },
];

// ----- State -----
const state = {
  filter: 'all',
  search: '',
  cart: loadCart(),
  activeSizeByProduct: {},
};

// ----- Helpers -----
function $(sel, root = document) { return root.querySelector(sel); }
function $all(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }
function formatPrice(cents) { return BRL.format((cents || 0) / 100); }
function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

function loadCart(){
  try{
    const raw = localStorage.getItem('core_cart_v1');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  }catch{
    return [];
  }
}

function saveCart(){
  localStorage.setItem('core_cart_v1', JSON.stringify(state.cart));
}

function cartCount(){
  return state.cart.reduce((acc, it) => acc + (it.qty || 0), 0);
}

function cartSubtotal(){
  return state.cart.reduce((acc, it) => {
    const p = PRODUCTS.find(x => x.id === it.productId);
    return acc + (p ? p.price * (it.qty || 0) : 0);
  }, 0);
}

function toast(msg){
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);

  requestAnimationFrame(() => el.classList.add('is-on'));
  setTimeout(() => el.classList.remove('is-on'), 2600);
  setTimeout(() => el.remove(), 3200);
}

function escapeHtml(str){
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

// ----- Render products -----
function matchesProduct(p){
  const inFilter = (state.filter === 'all') || (p.category === state.filter);
  if (!inFilter) return false;

  const q = state.search.trim().toLowerCase();
  if (!q) return true;

  const hay = [p.name, p.badge, p.category, (p.tags || []).join(' ')].join(' ').toLowerCase();
  return hay.includes(q);
}

function renderProducts(){
  const grid = $('#productsGrid');
  if (!grid) return;

  const list = PRODUCTS.filter(matchesProduct);
  if (!list.length){
    grid.innerHTML = `<div class="cart-empty">Nenhum produto encontrado. Tente outro filtro ou termo de busca.</div>`;
    return;
  }

  grid.innerHTML = list.map(p => {
    const price = formatPrice(p.price);
    return `
      <article class="product" data-id="${escapeHtml(p.id)}">
        <div class="product__media">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" loading="lazy" />
        </div>
        <div class="product__body">
          <div class="product__name">${escapeHtml(p.name)}</div>
          <div class="product__meta">
            <div class="product__price">${price}</div>
            <div class="product__tag">${escapeHtml(p.badge)}</div>
          </div>
          <div class="product__actions">
            <button class="btn-sm" data-action="details">Detalhes</button>
            <button class="btn-sm btn-sm--primary" data-action="quickadd">+ Carrinho</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  // Bind events
  $all('.product', grid).forEach(card => {
    card.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button');
      if (!btn) return;
      const id = card.getAttribute('data-id');
      if (!id) return;
      if (btn.dataset.action === 'details') openProductModal(id);
      if (btn.dataset.action === 'quickadd') quickAdd(id);
    });
  });
}

function quickAdd(productId){
  const p = PRODUCTS.find(x => x.id === productId);
  if (!p) return;
  const size = state.activeSizeByProduct[productId] || p.sizes?.[1] || p.sizes?.[0] || 'M';
  addToCart(productId, size, 1);
  openCart();
}

// ----- Cart -----
function addToCart(productId, size, qty){
  qty = clamp(qty || 1, 1, 99);
  const key = `${productId}__${size}`;
  const existing = state.cart.find(x => x.key === key);
  if (existing){
    existing.qty = clamp((existing.qty || 0) + qty, 1, 99);
  } else {
    state.cart.push({ key, productId, size, qty });
  }
  saveCart();
  renderCart();
  updateCartBadge();
}

function setQty(key, qty){
  const it = state.cart.find(x => x.key === key);
  if (!it) return;
  it.qty = clamp(qty, 1, 99);
  saveCart();
  renderCart();
  updateCartBadge();
}

function removeItem(key){
  state.cart = state.cart.filter(x => x.key !== key);
  saveCart();
  renderCart();
  updateCartBadge();
}

function updateCartBadge(){
  const el = $('#cartCount');
  if (el) el.textContent = String(cartCount());
}

function renderCart(){
  const wrap = $('#cartItems');
  const sub = $('#cartSubtotal');
  const cartSub = $('#cartSub');
  if (!wrap) return;

  const count = cartCount();
  if (cartSub) cartSub.textContent = `${count} ${count === 1 ? 'item' : 'itens'}`;
  if (sub) sub.textContent = formatPrice(cartSubtotal());

  if (!state.cart.length){
    wrap.innerHTML = `<div class="cart-empty">Seu carrinho está vazio. Bora colocar disciplina no checkout 😄</div>`;
    return;
  }

  wrap.innerHTML = state.cart.map(it => {
    const p = PRODUCTS.find(x => x.id === it.productId);
    if (!p) return '';
    return `
      <div class="cart-item" data-key="${escapeHtml(it.key)}">
        <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" />
        <div>
          <div class="cart-item__name">${escapeHtml(p.name)}</div>
          <div class="cart-item__meta">Tamanho: <strong>${escapeHtml(it.size)}</strong> • ${escapeHtml(p.badge)}</div>
          <div class="cart-item__row">
            <div class="qty" aria-label="Quantidade">
              <button data-action="dec" aria-label="Diminuir">−</button>
              <span>${it.qty}</span>
              <button data-action="inc" aria-label="Aumentar">+</button>
            </div>
            <div>
              <strong>${formatPrice(p.price * it.qty)}</strong>
              <div><button class="remove" data-action="remove">remover</button></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  $all('.cart-item', wrap).forEach(row => {
    row.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button');
      if (!btn) return;
      const key = row.getAttribute('data-key');
      const it = state.cart.find(x => x.key === key);
      if (!it) return;

      if (btn.dataset.action === 'inc') setQty(key, (it.qty || 1) + 1);
      if (btn.dataset.action === 'dec') setQty(key, (it.qty || 1) - 1);
      if (btn.dataset.action === 'remove') removeItem(key);
    });
  });

  renderCheckoutSummary();
}

// ----- Product modal -----
function openProductModal(productId){
  const p = PRODUCTS.find(x => x.id === productId);
  if (!p) return;

  const modal = $('#productModal');
  const content = $('#productModalContent');
  if (!modal || !content) return;

  const activeSize = state.activeSizeByProduct[productId] || p.sizes?.[1] || p.sizes?.[0] || 'M';

  content.innerHTML = `
    <div class="pm__media">
      <img src="${escapeHtml(p.gallery?.[0] || p.image)}" alt="${escapeHtml(p.name)}" />
    </div>
    <div class="pm__body">
      <div class="pm__name">${escapeHtml(p.name)}</div>
      <div class="pm__desc">${escapeHtml(p.desc)}</div>
      <div class="pm__price">${formatPrice(p.price)}</div>

      <div class="tiny" style="margin-top:8px">Categoria: <strong>${escapeHtml(p.badge)}</strong></div>

      <div style="margin-top:12px; font-weight:900; letter-spacing:.02em">Tamanho</div>
      <div class="sizes" id="sizesWrap">
        ${p.sizes.map(s => `<button class="size ${s === activeSize ? 'is-active' : ''}" data-size="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('')}
      </div>

      <div class="pm__actions">
        <button class="btn btn--ghost" data-action="close">Voltar</button>
        <button class="btn btn--primary" data-action="add">Adicionar ao carrinho</button>
      </div>

      <div class="tiny" style="margin-top:10px">* Modelagem street/oversize. Ajuste a tabela de medidas quando publicar.</div>
    </div>
  `;

  content.classList.add('pm');

  // bind size selection
  const sizesWrap = $('#sizesWrap', content);
  sizesWrap?.addEventListener('click', (ev) => {
    const btn = ev.target.closest('button');
    if (!btn) return;
    const size = btn.dataset.size;
    if (!size) return;
    state.activeSizeByProduct[productId] = size;
    $all('.size', sizesWrap).forEach(x => x.classList.toggle('is-active', x.dataset.size === size));
  });

  // ações do modal (add/close)
  content.onclick = (ev) => {
    const btn = ev.target.closest('button');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'close') closeProductModal();
    if (action === 'add') {
      const size = state.activeSizeByProduct[productId] || activeSize;
      addToCart(productId, size, 1);
      closeProductModal();
      openCart();
      toast('Adicionado ao carrinho!');
    }
  };

  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
}

function closeProductModal(){
  const modal = $('#productModal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
}

// ----- Cart drawer open/close -----
function openCart(){
  const drawer = $('#cartDrawer');
  if (!drawer) return;
  drawer.classList.add('is-open');
  drawer.setAttribute('aria-hidden', 'false');
}

function closeCart(){
  const drawer = $('#cartDrawer');
  if (!drawer) return;
  drawer.classList.remove('is-open');
  drawer.setAttribute('aria-hidden', 'true');
}

// ----- Checkout -----
function renderCheckoutSummary(){
  const items = $('#checkoutItems');
  const total = $('#checkoutTotal');
  if (!items || !total) return;

  if (!state.cart.length){
    items.innerHTML = `<div class="muted">Carrinho vazio.</div>`;
    total.textContent = formatPrice(0);
    return;
  }

  items.innerHTML = state.cart.map(it => {
    const p = PRODUCTS.find(x => x.id === it.productId);
    if (!p) return '';
    return `
      <div class="sumitem">
        <span>${escapeHtml(it.qty)}x ${escapeHtml(p.name)} <span class="muted">(tam. ${escapeHtml(it.size)})</span></span>
        <strong>${formatPrice(p.price * it.qty)}</strong>
      </div>
    `;
  }).join('');

  total.textContent = formatPrice(cartSubtotal());
}

function openCheckout(){
  if (!state.cart.length){
    toast('Seu carrinho está vazio.');
    return;
  }
  renderCheckoutSummary();

  const modal = $('#checkoutModal');
  if (!modal) return;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
}

function closeCheckout(){
  const modal = $('#checkoutModal');
  if (!modal) return;
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
}

function buildWhatsAppMessage(formData){
  const lines = [];
  lines.push('Olá! Quero fechar meu pedido na CORE.');
  if (formData?.nome) lines.push(`Nome: ${formData.nome}`);
  if (formData?.telefone) lines.push(`Telefone: ${formData.telefone}`);
  if (formData?.email) lines.push(`E-mail: ${formData.email}`);
  if (formData?.cep) lines.push(`CEP: ${formData.cep}`);
  if (formData?.endereco) lines.push(`Endereço: ${formData.endereco}`);
  if (formData?.pagamento) lines.push(`Pagamento: ${formData.pagamento.toUpperCase()}`);

  lines.push('');
  lines.push('Itens:');
  state.cart.forEach(it => {
    const p = PRODUCTS.find(x => x.id === it.productId);
    if (!p) return;
    lines.push(`- ${it.qty}x ${p.name} (tam. ${it.size}) — ${formatPrice(p.price * it.qty)}`);
  });
  lines.push('');
  lines.push(`Total: ${formatPrice(cartSubtotal())}`);
  lines.push('');
  lines.push('Pode me passar o link de pagamento/PIX e o prazo de envio?');

  return lines.join('\n');
}

function openWhatsAppWithText(text){
  const encoded = encodeURIComponent(text);
  const base = WA_PHONE ? `https://wa.me/${WA_PHONE}` : 'https://api.whatsapp.com/send';
  const url = `${base}?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

// ----- Init / bindings -----
function init(){
  // year
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());

  // products
  renderProducts();

  // cart
  renderCart();
  updateCartBadge();

  // filter
  const filterSelect = $('#filterSelect');
  filterSelect?.addEventListener('change', () => {
    state.filter = filterSelect.value;
    renderProducts();
  });

  // search toggle
  const btnSearch = $('#btnSearch');
  const searchWrap = $('#searchWrap');
  const searchInput = $('#searchInput');
  btnSearch?.addEventListener('click', () => {
    const willShow = searchWrap?.hasAttribute('hidden');
    if (!searchWrap) return;
    if (willShow) searchWrap.removeAttribute('hidden');
    else searchWrap.setAttribute('hidden', '');
    if (willShow) setTimeout(() => searchInput?.focus(), 0);
  });
  searchInput?.addEventListener('input', () => {
    state.search = searchInput.value;
    renderProducts();
  });

  // mobile nav
  const mobileNav = $('#mobileNav');
  $('#btnNav')?.addEventListener('click', () => {
    mobileNav?.classList.add('is-open');
    mobileNav?.setAttribute('aria-hidden', 'false');
  });
  $('#btnNavClose')?.addEventListener('click', () => {
    mobileNav?.classList.remove('is-open');
    mobileNav?.setAttribute('aria-hidden', 'true');
  });
  mobileNav?.addEventListener('click', (ev) => {
    if (ev.target === mobileNav) {
      mobileNav.classList.remove('is-open');
      mobileNav.setAttribute('aria-hidden', 'true');
    }
    if (ev.target.closest('.mobile-link')){
      mobileNav.classList.remove('is-open');
      mobileNav.setAttribute('aria-hidden', 'true');
    }
  });

  // cart open/close
  $('#btnCart')?.addEventListener('click', openCart);
  $('#btnCartClose')?.addEventListener('click', closeCart);
  $('#cartBackdrop')?.addEventListener('click', closeCart);
  $('#btnContinue')?.addEventListener('click', closeCart);

  // product modal close
  $('#btnProductClose')?.addEventListener('click', closeProductModal);
  $('#productBackdrop')?.addEventListener('click', closeProductModal);

  // checkout open/close
  $('#btnCheckout')?.addEventListener('click', () => { closeCart(); openCheckout(); });
  $('#btnCheckoutClose')?.addEventListener('click', closeCheckout);
  $('#checkoutBackdrop')?.addEventListener('click', closeCheckout);

  // checkout submit
  $('#checkoutForm')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!state.cart.length){
      toast('Carrinho vazio.');
      return;
    }

    const fd = new FormData(ev.target);
    const formData = Object.fromEntries(fd.entries());
    const msg = buildWhatsAppMessage(formData);
    openWhatsAppWithText(msg);

    toast('Pedido gerado! Abrindo WhatsApp…');
  });

  // newsletter
  $('#newsletterForm')?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const input = ev.target.querySelector('input[type="email"]');
    if (input) input.value = '';
    toast('Você entrou na lista VIP!');
  });

  // WA button (footer/contact)
  $('#waLink')?.addEventListener('click', (ev) => {
    ev.preventDefault();
    openWhatsAppWithText('Olá! Quero saber mais sobre a CORE.');
  });

  // ESC to close modals
  window.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape') return;
    closeProductModal();
    closeCheckout();
    closeCart();
    mobileNav?.classList.remove('is-open');
    mobileNav?.setAttribute('aria-hidden', 'true');
  });

  // Add toast styles once
  injectToastCSS();
}

function injectToastCSS(){
  const css = `
    .toast{
      position: fixed;
      left: 50%;
      bottom: 18px;
      transform: translate(-50%, 10px);
      opacity: 0;
      background: rgba(16,16,21,.98);
      border: 1px solid rgba(255,255,255,.14);
      color: #fff;
      padding: 12px 14px;
      border-radius: 14px;
      box-shadow: 0 18px 50px rgba(0,0,0,.45);
      font-weight: 800;
      letter-spacing: .02em;
      z-index: 999;
      transition: opacity .25s ease, transform .25s ease;
      max-width: min(560px, calc(100% - 28px));
      text-align: center;
    }
    .toast.is-on{opacity:1; transform: translate(-50%, 0)}
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
}

// Initial
init();
