/**
 * ZAROORAT — Orders & Cart Page
 * URL: orders.html  (tabs: cart | checkout | history)
 */

let cart = (() => { try { return JSON.parse(localStorage.getItem('zaroorat_cart') || '{}'); } catch(_){ return {}; } })();

function saveCart() {
  try { localStorage.setItem('zaroorat_cart', JSON.stringify(cart)); } catch(_){}
  updateCartBadge();
  renderCartView();
  renderCheckoutSummary();
}

/* ── Tab switching ── */
function switchTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === `view-${tab}`));
  if (tab === 'cart')     renderCartView();
  if (tab === 'checkout') renderCheckoutView();
  if (tab === 'history')  loadOrderHistory();
}

document.addEventListener('DOMContentLoaded', () => {
  /* Tab clicks */
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  /* Jump to tab from URL hash e.g. orders.html#checkout */
  const hash = window.location.hash.replace('#','');
  if (['cart','checkout','history'].includes(hash)) switchTab(hash);
  else renderCartView();

  /* Cart trigger on this page → switch to cart tab */
  document.querySelectorAll('.js-cart-trigger').forEach(el => {
    el.addEventListener('click', e => { e.preventDefault(); switchTab('cart'); });
  });

  /* Place order button */
  document.getElementById('placeOrderBtn')?.addEventListener('click', placeOrder);

  /* Go to checkout */
  document.getElementById('goCheckoutBtn')?.addEventListener('click', () => switchTab('checkout'));
});

/* ── CART VIEW ── */
function renderCartView() {
  const bids = Object.keys(cart);
  const empty = document.getElementById('cartEmpty');
  const full  = document.getElementById('cartFull');

  if (!bids.length) {
    empty.style.display = 'block';
    full.style.display  = 'none';
    return;
  }
  empty.style.display = 'none';
  full.style.display  = 'block';

  let grand = 0;
  const groupsHtml = bids.map(bid => {
    const g = cart[bid];
    let groupTotal = 0;
    const itemsHtml = Object.keys(g.products).map(pname => {
      const p = g.products[pname];
      const sub = p.price * p.qty;
      groupTotal += sub; grand += sub;
      return `
      <div class="cart-item">
        <div style="flex:1;">
          <div class="cart-item-name">${esc(pname)}</div>
          ${p.price > 0 ? `<div class="cart-item-price">₹${p.price} each</div>` : ''}
        </div>
        <div class="qty-controls">
          <button class="qty-btn" onclick="changeQty('${esc(bid)}','${esc(pname)}',-1)">−</button>
          <span class="qty-num">${p.qty}</span>
          <button class="qty-btn" onclick="changeQty('${esc(bid)}','${esc(pname)}',1)">+</button>
          <button class="remove-btn" onclick="removeItem('${esc(bid)}','${esc(pname)}')" title="Remove">✕</button>
        </div>
        ${p.price > 0 ? `<span class="item-subtotal">₹${sub}</span>` : ''}
      </div>`;
    }).join('');

    return `
    <div class="cart-group">
      <div class="cart-group-head">
        <span>${esc(g.businessName)}</span>
        <span style="color:var(--text-muted);font-size:12px;font-weight:600;">₹${groupTotal}</span>
      </div>
      ${itemsHtml}
    </div>`;
  }).join('');

  document.getElementById('cartGroups').innerHTML = groupsHtml;

  /* Summary sidebar */
  const summaryRows = bids.map(bid => {
    const g = cart[bid];
    const sub = Object.values(g.products).reduce((s,p) => s + p.price * p.qty, 0);
    return `<div class="summary-row"><span>${esc(g.businessName)}</span><span>₹${sub}</span></div>`;
  }).join('');
  document.getElementById('summaryRows').innerHTML = summaryRows;
  document.getElementById('grandTotal').textContent = `₹${grand}`;
}

/* ── CHECKOUT VIEW ── */
function renderCheckoutView() {
  const bids = Object.keys(cart);
  const loginPrompt   = document.getElementById('checkoutLoginPrompt');
  const emptyPrompt   = document.getElementById('checkoutCartEmpty');
  const form          = document.getElementById('checkoutForm');

  if (!currentAccessToken) {
    loginPrompt.style.display = 'block';
    emptyPrompt.style.display = 'none';
    form.style.display        = 'none';
    return;
  }
  if (!bids.length) {
    loginPrompt.style.display = 'none';
    emptyPrompt.style.display = 'block';
    form.style.display        = 'none';
    return;
  }
  loginPrompt.style.display = 'none';
  emptyPrompt.style.display = 'none';
  form.style.display        = 'block';
  renderCheckoutSummary();
}

function renderCheckoutSummary() {
  const rows  = document.getElementById('checkoutSummaryRows');
  const total = document.getElementById('checkoutTotal');
  if (!rows || !total) return;
  const bids = Object.keys(cart);
  let grand  = 0;
  rows.innerHTML = bids.map(bid => {
    const g   = cart[bid];
    const sub = Object.values(g.products).reduce((s,p) => s + p.price * p.qty, 0);
    grand += sub;
    return Object.keys(g.products).map(pname => {
      const p = g.products[pname];
      return `<div class="summary-row"><span>${esc(pname)} × ${p.qty}</span><span>₹${p.price * p.qty}</span></div>`;
    }).join('');
  }).join('');
  total.textContent = `₹${grand}`;
}

async function placeOrder() {
  const name    = document.getElementById('coName')?.value.trim();
  const address = document.getElementById('coAddress')?.value.trim();
  const msgEl   = document.getElementById('checkoutOrderMsg');

  if (!name || !address) {
    showOrderMsg('Please fill in your name and delivery address.', 'error'); return;
  }

  const bids = Object.keys(cart);
  if (!bids.length) { showOrderMsg('Cart is empty.', 'error'); return; }

  /* Place one order per business group */
  const btn = document.getElementById('placeOrderBtn');
  btn.disabled = true; btn.textContent = 'Placing order...';

  let allOk = true;
  for (const bid of bids) {
    const g     = cart[bid];
    const items = Object.keys(g.products).map(pname => ({
      name:     pname,
      price:    g.products[pname].price,
      quantity: g.products[pname].qty,
    }));
    try {
      const res  = await fetch(`${API}/orders`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${currentAccessToken}`, 'x-demo-mode': 'true' },
        body: JSON.stringify({ businessId: bid, customerName: name, customerPhone: '0000000000', items, deliveryAddress: address }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order failed');
      delete cart[bid];
    } catch(err) {
      allOk = false;
      showOrderMsg(`Error: ${err.message}`, 'error');
    }
  }

  saveCart();
  btn.disabled = false; btn.textContent = 'Place Order →';

  if (allOk) {
    showOrderMsg('🎉 Order placed successfully! Check your Order History for status updates.', 'success');
    document.getElementById('coName').value    = '';
    document.getElementById('coAddress').value = '';
    setTimeout(() => switchTab('history'), 2500);
  }
}

function showOrderMsg(text, type) {
  const el = document.getElementById('checkoutOrderMsg');
  if (!el) return;
  el.textContent  = text;
  el.className    = `form-status show ${type}`;
}

/* ── ORDER HISTORY ── */
async function loadOrderHistory() {
  const loginPrompt = document.getElementById('historyLoginPrompt');
  const loading     = document.getElementById('historyLoading');
  const empty       = document.getElementById('historyEmpty');
  const list        = document.getElementById('historyList');

  if (!currentAccessToken) {
    loginPrompt.style.display = 'block';
    loading.style.display     = 'none';
    empty.style.display       = 'none';
    list.innerHTML            = '';
    return;
  }

  loginPrompt.style.display = 'none';
  loading.style.display     = 'block';
  empty.style.display       = 'none';
  list.innerHTML             = '';

  try {
    const res  = await fetch(`${API}/customer/orders`, {
      credentials: 'include',
      headers: { 'Authorization': `Bearer ${currentAccessToken}`, 'x-demo-mode': 'true' },
    });
    const data = await res.json();
    loading.style.display = 'none';
    if (!res.ok) throw new Error(data.error || 'Failed');

    const orders = data.orders || [];
    if (!orders.length) { empty.style.display = 'block'; return; }

    list.innerHTML = orders.map(order => {
      const date    = new Date(order.createdAt).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' });
      const sCls    = `status-${order.status || 'pending'}`;
      const itemsHtml = (order.items || []).map(item =>
        `<span style="display:inline-flex;gap:6px;">${esc(item.name)} × ${item.quantity}${item.price > 0 ? ` <b style="color:var(--cyan);">₹${item.price * item.quantity}</b>` : ''}</span>`
      ).join(' &nbsp;·&nbsp; ');

      return `
      <div class="order-card">
        <div class="order-card-head">
          <div>
            <div class="order-id">Order #${order.id?.slice(0,8) || '—'}…</div>
            <div class="order-date">${date}</div>
          </div>
          <span class="status-pill ${sCls}">${order.status || 'pending'}</span>
        </div>
        <div class="order-items">${itemsHtml}</div>
        <div class="order-footer">
          <div>
            <div class="order-total-label">Total paid</div>
            <div class="order-total-val">₹${order.totalAmount || 0}</div>
          </div>
          <div class="order-address">📍 ${esc(order.deliveryAddress || '—')}</div>
        </div>
      </div>`;
    }).join('');
  } catch(err) {
    loading.style.display = 'none';
    list.innerHTML = `<p style="color:var(--coral);text-align:center;padding:40px 0;">${esc(err.message)}</p>`;
  }
}

/* ── Cart mutation helpers (exposed globally for inline onclick) ── */
function changeQty(bid, pname, delta) {
  if (!cart[bid]?.products[pname]) return;
  cart[bid].products[pname].qty = Math.max(1, cart[bid].products[pname].qty + delta);
  saveCart();
}
function removeItem(bid, pname) {
  if (!cart[bid]) return;
  delete cart[bid].products[pname];
  if (!Object.keys(cart[bid].products).length) delete cart[bid];
  saveCart();
}

window.changeQty   = changeQty;
window.removeItem  = removeItem;
window.switchTab   = switchTab;
