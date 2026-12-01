/**
 * ZAROORAT — Business Detail Page
 * URL: business.html?id=<businessId>
 */

const params = new URLSearchParams(window.location.search);
const bizId  = params.get('id') || '';

let bizData  = null;
let cart     = (() => { try { return JSON.parse(localStorage.getItem('zaroorat_cart') || '{}'); } catch(_){ return {}; } })();

function saveCart() {
  try { localStorage.setItem('zaroorat_cart', JSON.stringify(cart)); } catch(_){}
  updateCartBadge();
}

/* ── Fetch business ── */
async function loadBusiness() {
  if (!bizId) { showError(); return; }

  try {
    // Try direct business lookup first
    const res  = await fetch(`${API}/businesses?demo=true`, { credentials:'include', headers:{'x-demo-mode':'true'} });
    if (!res.ok) throw new Error('API error');
    const data = await res.json();
    const all  = data.businesses || [];
    bizData    = all.find(b => String(b.id) === String(bizId)) || null;

    if (!bizData) throw new Error('Not found');
    renderBusiness(bizData);
    loadReviews(bizId);
  } catch(_) {
    showError();
  }
}

function renderBusiness(b) {
  const cat   = String(b.category || '').toLowerCase();
  const icon  = cat.includes('food')    ? '🍛'
              : cat.includes('repair')  ? '🔧'
              : cat.includes('laundry') ? '🧺'
              : cat.includes('pg')      ? '🏠'
              : cat.includes('tutor')   ? '📚'
              : cat.includes('salon')   ? '✂️'
              : cat.includes('travel')  ? '✈️'
              : cat.includes('health')  ? '🏥'
              : '✦';

  /* Breadcrumb */
  const catEl = document.getElementById('breadcrumbCat');
  catEl.textContent = b.category || 'Category';
  catEl.href = `category.html?cat=${encodeURIComponent(b.category || '')}`;
  document.getElementById('breadcrumbName').textContent = b.name || '';
  document.title = `${b.name} — ZAROORAT`;

  /* Hero */
  document.getElementById('bizIconBox').textContent = icon;
  document.getElementById('bizName').textContent    = b.name || '';

  /* Badges */
  const badges = [];
  if (b.isVerified) badges.push(`<span class="badge badge-verified">✓ Verified</span>`);
  if (b.isFeatured) badges.push(`<span class="badge badge-featured">★ Featured</span>`);
  if (b.category)   badges.push(`<span class="badge badge-category">${esc(b.category)}</span>`);
  document.getElementById('bizBadges').innerHTML = badges.join('');

  /* Meta row */
  const meta = [];
  if (b.area || b.city) meta.push(`<span>📍 ${esc(b.area || b.city || b.state || '')}</span>`);
  if (b.rating)         meta.push(`<span>★ ${esc(b.rating)} (${esc(b.reviewCount || 0)} reviews)</span>`);
  document.getElementById('bizMetaRow').innerHTML = meta.join('');

  /* CTA group in hero */
  const phone = String(b.whatsapp || b.phone || '').replace(/\D/g,'').replace(/^0/,'91');
  document.getElementById('bizCtaGroup').innerHTML = phone
    ? `<a href="https://wa.me/${phone}?text=Hello%20${encodeURIComponent(b.name)},%20I%20found%20you%20on%20Zaroorat."
          target="_blank" rel="noopener" class="primary-btn" style="white-space:nowrap;">💬 WhatsApp</a>`
    : '';

  /* Show hero */
  document.getElementById('heroSkeleton').style.display = 'none';
  document.getElementById('heroContent').style.display  = 'block';

  /* Description */
  if (b.description) {
    document.getElementById('bizDescription').textContent = b.description;
    document.getElementById('descCard').style.display = 'block';
  }

  /* Products */
  if (Array.isArray(b.products) && b.products.length) {
    renderProducts(b);
    document.getElementById('productsCard').style.display = 'block';
  }

  /* Sidebar contact */
  const rows = [];
  if (b.area || b.city) rows.push(`<div class="contact-row"><div class="contact-icon">📍</div><span>${esc([b.area, b.city, b.state].filter(Boolean).join(', '))}</span></div>`);
  if (b.address)        rows.push(`<div class="contact-row"><div class="contact-icon">🏠</div><span>${esc(b.address)}</span></div>`);
  if (b.category)       rows.push(`<div class="contact-row"><div class="contact-icon">🗂️</div><span>${esc(b.category)}</span></div>`);
  document.getElementById('contactDetails').innerHTML = rows.join('');

  if (phone) {
    const wa = document.getElementById('waBtn');
    wa.href = `https://wa.me/${phone}?text=Hello%20${encodeURIComponent(b.name)},%20I%20found%20you%20on%20Zaroorat.`;
    wa.style.display = 'flex';
  }

  document.getElementById('enquireBtn').addEventListener('click', () => openEnquiry(b.id, b.name));

  /* Rating sidebar */
  if (b.rating) {
    document.getElementById('ratingBig').textContent = b.rating;
    const stars = Math.round(parseFloat(b.rating) || 0);
    document.getElementById('starsRow').innerHTML = Array.from({length:5}, (_,i) =>
      `<span style="opacity:${i < stars ? 1 : 0.25}">★</span>`).join('');
    document.getElementById('reviewsCount').textContent = `${b.reviewCount || 0} reviews`;
    document.getElementById('ratingCard').style.display = 'block';
  }

  /* Show body */
  document.getElementById('bodySkeleton').style.display = 'none';
  document.getElementById('bodyContent').style.display  = 'block';
}

function renderProducts(b) {
  const list = document.getElementById('productsList');
  list.innerHTML = b.products.map(p => {
    const name  = typeof p === 'object' ? (p.name || '') : String(p);
    const price = typeof p === 'object' ? (p.price || 0) : 0;
    return `
    <div class="product-row">
      <span class="product-row-name">${esc(name)}</span>
      ${price > 0 ? `<span class="product-row-price">₹${price}</span>` : '<span></span>'}
      <button class="add-btn" type="button"
        data-biz-id="${esc(b.id)}"
        data-biz-name="${esc(b.name)}"
        data-prod-name="${esc(name)}"
        data-prod-price="${price}">+ Add</button>
    </div>`;
  }).join('');

  list.querySelectorAll('.add-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      addToCart(btn.dataset.bizId, btn.dataset.bizName, btn.dataset.prodName, Number(btn.dataset.prodPrice));
      btn.textContent = 'Added ✓';
      btn.classList.add('added');
      setTimeout(() => { btn.textContent = '+ Add'; btn.classList.remove('added'); }, 1200);
    });
  });
}

async function loadReviews(id) {
  try {
    const res  = await fetch(`${API}/businesses/${id}/reviews`, { credentials:'include' });
    if (!res.ok) return;
    const data = await res.json();
    const reviews = data.reviews || [];
    if (!reviews.length) return;

    const card = document.getElementById('reviewsCard');
    document.getElementById('reviewsList').innerHTML = reviews.slice(0, 5).map(r => `
      <div style="padding:14px 0;border-bottom:1px solid rgba(255,255,255,0.06);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="color:#fff;font-size:14px;">${esc(r.customerName || 'Customer')}</strong>
          <span style="color:var(--gold);font-size:13px;">${'★'.repeat(r.rating || 0)}${'☆'.repeat(5 - (r.rating||0))}</span>
        </div>
        <p style="color:#94a3b8;font-size:13px;margin:0;line-height:1.6;">${esc(r.comment || '')}</p>
      </div>`).join('');
    card.style.display = 'block';
  } catch(_){}
}

/* ── Cart ── */
function addToCart(bizId, bizName, prodName, price) {
  if (!cart[bizId]) cart[bizId] = { businessName: bizName, products: {} };
  if (!cart[bizId].products[prodName]) cart[bizId].products[prodName] = { price, qty: 0 };
  cart[bizId].products[prodName].qty++;
  saveCart();
}

/* ── Cart modal (mini) ── */
function openCartModal() {
  renderMiniCart();
  document.getElementById('cartBackdrop').hidden = false;
}
function renderMiniCart() {
  const items = document.getElementById('cartItems');
  const total = document.getElementById('cartTotal');
  const bids  = Object.keys(cart);
  if (!bids.length) {
    items.innerHTML = '<p style="text-align:center;color:var(--text-muted);padding:20px 0;">Cart is empty.</p>';
    total.textContent = '';
    return;
  }
  let grand = 0;
  items.innerHTML = bids.map(bid => {
    const g = cart[bid];
    return Object.keys(g.products).map(pname => {
      const p = g.products[pname];
      grand += p.price * p.qty;
      return `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06);font-size:13px;">
        <span style="color:#fff;">${esc(g.businessName)} — ${esc(pname)} × ${p.qty}</span>
        <span style="color:var(--cyan);font-weight:700;">₹${p.price * p.qty}</span>
      </div>`;
    }).join('');
  }).join('');
  total.innerHTML = `<span style="color:var(--text-muted);">Total:</span> <span style="color:var(--cyan);font-size:16px;">₹${grand}</span>`;
}

/* ── Enquiry modal ── */
function openEnquiry(id, name) {
  document.getElementById('enquiryBusinessId').value  = id;
  document.getElementById('enquiryTitle').textContent = `Enquire: ${name}`;
  document.getElementById('enquiryMsg').textContent   = '';
  document.getElementById('enquiryForm').reset();
  document.getElementById('enquiryBusinessId').value  = id;
  document.getElementById('enquiryBackdrop').hidden   = false;
}

/* ── Error state ── */
function showError() {
  document.getElementById('heroSkeleton').style.display = 'none';
  document.getElementById('heroContent').style.display  = 'none';
  document.getElementById('bodySkeleton').style.display = 'none';
  document.getElementById('bodyContent').style.display  = 'none';
  document.getElementById('errorState').style.display   = 'block';
}

/* ── DOMContentLoaded ── */
document.addEventListener('DOMContentLoaded', () => {
  loadBusiness();

  /* Cart trigger override for this page */
  document.querySelectorAll('.js-cart-trigger').forEach(el => {
    el.addEventListener('click', e => { e.preventDefault(); openCartModal(); });
  });

  document.getElementById('cartClose')?.addEventListener('click', () => {
    document.getElementById('cartBackdrop').hidden = true;
  });
  document.getElementById('cartBackdrop')?.addEventListener('click', e => {
    if (e.target.id === 'cartBackdrop') document.getElementById('cartBackdrop').hidden = true;
  });

  /* Enquiry close */
  document.getElementById('enquiryClose')?.addEventListener('click', () => {
    document.getElementById('enquiryBackdrop').hidden = true;
  });
  document.getElementById('enquiryBackdrop')?.addEventListener('click', e => {
    if (e.target.id === 'enquiryBackdrop') document.getElementById('enquiryBackdrop').hidden = true;
  });

  /* Enquiry submit */
  document.getElementById('enquiryForm')?.addEventListener('submit', async e => {
    e.preventDefault();
    const fd  = Object.fromEntries(new FormData(e.target));
    fd.customerPhone = fd.customerPhone.replace(/\D/g,'');
    const msg = document.getElementById('enquiryMsg');
    if (!/^\d{10}$/.test(fd.customerPhone)) {
      msg.textContent = 'Enter a valid 10-digit number.'; msg.style.color = 'var(--coral)'; return;
    }
    try {
      const res  = await fetch(`${API}/enquiries`, { method:'POST', credentials:'include', headers:{'Content-Type':'application/json'}, body:JSON.stringify(fd) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      msg.textContent = '✓ Enquiry sent! The owner will contact you.'; msg.style.color = '#10b981';
      setTimeout(() => { document.getElementById('enquiryBackdrop').hidden = true; }, 1800);
    } catch(err) { msg.textContent = err.message; msg.style.color = 'var(--coral)'; }
  });
});
