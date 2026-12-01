/**
 * ZAROORAT — Category Results Page
 * URL: category.html?cat=Tutors  OR  category.html?q=repair
 */

const params   = new URLSearchParams(window.location.search);
const catParam = params.get('cat') || '';
const qParam   = params.get('q')   || '';
const query    = catParam || qParam || 'All';

let allBusinesses = [];
let activeChip    = 'all';
let sortMode      = 'default';

/* ── Page head copy ── */
document.getElementById('breadcrumbCat').textContent = query;
document.getElementById('pageTitle').innerHTML =
  `Results for <em>${esc(query)}</em>`;
document.getElementById('pageSubtitle').textContent =
  'Trusted local businesses · ZAROORAT';
document.title = `${query} — ZAROORAT`;

/* Pre-fill refine input */
document.getElementById('refineInput').value = query;

/* ── Fetch ── */
async function fetchResults(q) {
  document.getElementById('skeletonGrid').style.display = 'grid';
  document.getElementById('resultsGrid').style.display  = 'none';
  document.getElementById('noResults').style.display    = 'none';

  try {
    const url = `${API}/search/unified?q=${encodeURIComponent(q)}`;
    const res  = await fetch(url, { credentials: 'include', headers: { 'x-demo-mode': 'true' } });
    if (!res.ok) throw new Error('API error');
    const data = await res.json();
    allBusinesses = (data.businesses || []).map(normalizeBusiness);
  } catch (_) {
    // Fallback: search the already-loaded businesses list from API
    try {
      const res  = await fetch(`${API}/businesses?demo=true`, { credentials: 'include', headers: { 'x-demo-mode': 'true' } });
      const data = await res.json();
      const all  = (data.businesses || []).map(normalizeBusiness);
      allBusinesses = all.filter(b => matchesCategory(b, q));
    } catch (__) {
      allBusinesses = [];
    }
  }

  renderResults();
}

function normalizeBusiness(b) {
  const cat = String(b.category || '').toLowerCase();
  return {
    ...b,
    type: cat.includes('food') || cat.includes('bakery') ? 'food'
        : cat.includes('tutor') || cat.includes('pg')    ? 'study'
        : 'service',
    icon: cat.includes('food')    ? '🍛'
        : cat.includes('repair')  ? '🔧'
        : cat.includes('laundry') ? '🧺'
        : cat.includes('pg')      ? '🏠'
        : cat.includes('tutor')   ? '📚'
        : cat.includes('salon')   ? '✂️'
        : cat.includes('travel')  ? '✈️'
        : cat.includes('health')  ? '🏥'
        : '✦',
    rating:  b.rating      || 'New',
    reviews: b.reviewCount || 0,
    tag:     b.isVerified  ? 'Verified' : b.isFeatured ? 'Featured' : 'Listed',
    meta:    b.description || b.category || '',
  };
}

function matchesCategory(b, t) {
  if (!t || t === 'All') return true;
  const tl   = t.toLowerCase();
  const vals = [b.category, b.parentCategory, b.subcategory, b.name]
               .map(v => String(v || '').toLowerCase());
  return vals.some(v => v.includes(tl) || tl.includes(v));
}

/* ── Render ── */
function getVisible() {
  let list = [...allBusinesses];
  if (activeChip === 'verified') list = list.filter(b => b.isVerified);
  if (activeChip === 'featured') list = list.filter(b => b.isFeatured);
  if (sortMode   === 'rating')   list.sort((a, b) => (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0));
  if (sortMode   === 'name')     list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  return list;
}

function renderResults() {
  document.getElementById('skeletonGrid').style.display = 'none';
  const list = getVisible();
  const grid = document.getElementById('resultsGrid');
  const none = document.getElementById('noResults');
  const count = document.getElementById('resultsCount');

  if (!list.length) {
    grid.style.display = 'none';
    none.style.display = 'block';
    document.getElementById('noResultsQuery').textContent = query;
    count.textContent = '';
    return;
  }

  count.innerHTML = `Showing <strong>${list.length}</strong> business${list.length !== 1 ? 'es' : ''} for "${esc(query)}"`;
  none.style.display  = 'none';
  grid.style.display  = 'grid';

  grid.innerHTML = list.map(b => {
    const phone = String(b.whatsapp || '').replace(/\D/g, '').replace(/^0/, '91');
    return `
    <article class="business-card" style="cursor:pointer;" onclick="window.location.href='business.html?id=${esc(b.id)}'">
      <div class="card-image ${esc(b.type)}">
        <span style="font-size:48px;">${esc(b.icon)}</span>
        <span class="verified">✓ ${esc(b.tag)}</span>
        <button class="heart" type="button" aria-label="Save ${esc(b.name)}" onclick="event.stopPropagation()">♡</button>
      </div>
      <div class="card-body">
        <div class="card-title">
          <h3>${esc(b.name)}</h3>
          <span class="rating">★ ${esc(b.rating)} (${esc(b.reviews)})</span>
        </div>
        <p class="card-meta">📍 ${esc(b.area || b.city || b.state || 'India')} &nbsp;·&nbsp; ${esc(b.meta)}</p>
        <div class="card-footer">
          ${b.id ? `<button type="button" class="wa-link" style="background:none;border:none;cursor:pointer;font-family:inherit;font-size:inherit;padding:0;color:var(--blue);font-weight:700;"
              onclick="event.stopPropagation(); openEnquiry('${esc(b.id)}','${esc(b.name)}')">Enquire ↗</button>` : ''}
          ${phone ? `<a class="wa-link" href="https://wa.me/${encodeURIComponent(phone)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">WhatsApp ↗</a>` : ''}
        </div>
      </div>
    </article>`;
  }).join('');

  /* 3-D tilt on cards */
  document.querySelectorAll('.business-card').forEach(card => {
    card.addEventListener('mousemove', e => {
      const r  = card.getBoundingClientRect();
      const dx = ((e.clientX - r.left) / r.width  - 0.5) * 2;
      const dy = ((e.clientY - r.top)  / r.height - 0.5) * 2;
      card.style.transform = `perspective(900px) rotateX(${dy * -6}deg) rotateY(${dx * 6}deg) translateY(-4px)`;
    });
    card.addEventListener('mouseleave', () => { card.style.transform = ''; });
  });
}

/* ── Enquiry modal ── */
function openEnquiry(id, name) {
  document.getElementById('enquiryBusinessId').value = id;
  document.getElementById('enquiryTitle').textContent = `Enquire: ${name}`;
  document.getElementById('enquiryModalMsg').textContent = '';
  document.getElementById('enquiryModalForm').reset();
  document.getElementById('enquiryBusinessId').value = id;
  document.getElementById('enquiryBackdrop').hidden = false;
}

document.addEventListener('DOMContentLoaded', () => {
  /* Enquiry modal close */
  document.getElementById('enquiryClose').addEventListener('click', () => {
    document.getElementById('enquiryBackdrop').hidden = true;
  });
  document.getElementById('enquiryBackdrop').addEventListener('click', e => {
    if (e.target.id === 'enquiryBackdrop') document.getElementById('enquiryBackdrop').hidden = true;
  });

  /* Enquiry form submit */
  document.getElementById('enquiryModalForm').addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target;
    const fd   = Object.fromEntries(new FormData(form));
    fd.customerPhone = fd.customerPhone.replace(/\D/g, '');
    const msg = document.getElementById('enquiryModalMsg');

    if (!/^\d{10}$/.test(fd.customerPhone)) {
      msg.textContent = 'Enter a valid 10-digit number.';
      msg.style.color = 'var(--coral)';
      return;
    }
    try {
      const res  = await fetch(`${API}/enquiries`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(fd),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      msg.textContent = '✓ Enquiry sent! The business will contact you soon.';
      msg.style.color = '#10b981';
      setTimeout(() => { document.getElementById('enquiryBackdrop').hidden = true; }, 1800);
    } catch (err) {
      msg.textContent = err.message;
      msg.style.color = 'var(--coral)';
    }
  });

  /* Chip filters */
  document.getElementById('filterChips').addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    activeChip = chip.dataset.filter;
    renderResults();
  });

  /* Sort */
  document.getElementById('sortSelect').addEventListener('change', e => {
    sortMode = e.target.value;
    renderResults();
  });

  /* Refine search */
  document.getElementById('refineBtn').addEventListener('click', () => {
    const q = document.getElementById('refineInput').value.trim();
    if (!q) return;
    window.location.href = `category.html?q=${encodeURIComponent(q)}`;
  });
  document.getElementById('refineInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('refineBtn').click();
  });

  /* Kick off fetch */
  fetchResults(query);
});
