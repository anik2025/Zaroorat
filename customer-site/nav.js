/**
 * ZAROORAT — Shared navigation, auth modal, and cart logic
 * Include this on every page BEFORE the page-specific script.
 */

const API = '/api';
const CUSTOMER_TOKEN_KEY = 'zaroorat_customer_token';
const LEGACY_CUSTOMER_TOKEN_KEY = 'kotamitra_customer_token';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));

function readCustomerToken() {
  try {
    const t = localStorage.getItem(CUSTOMER_TOKEN_KEY);
    if (t) return t;
    const legacy = sessionStorage.getItem(LEGACY_CUSTOMER_TOKEN_KEY);
    if (legacy) { localStorage.setItem(CUSTOMER_TOKEN_KEY, legacy); sessionStorage.removeItem(LEGACY_CUSTOMER_TOKEN_KEY); return legacy; }
  } catch (_) {}
  return '';
}
function clearCustomerToken() {
  try { localStorage.removeItem(CUSTOMER_TOKEN_KEY); sessionStorage.removeItem(LEGACY_CUSTOMER_TOKEN_KEY); } catch (_) {}
}

let currentAccessToken = readCustomerToken();

/* ── Cart badge ── */
function getCart() { try { return JSON.parse(localStorage.getItem('zaroorat_cart') || '{}'); } catch(_){ return {}; } }
function updateCartBadge() {
  const cart = getCart();
  const total = Object.values(cart).reduce((s, g) => s + Object.values(g.products || {}).reduce((a, p) => a + p.qty, 0), 0);
  document.querySelectorAll('.js-cart-badge').forEach(el => el.textContent = `Cart (${total})`);
}

/* ── Auth Modal ── */
function openAuthModal() {
  const bd = document.getElementById('authBackdrop');
  if (!bd) return;
  bd.hidden = false;
  document.body.classList.add('modal-open');
  document.getElementById('authPhone')?.focus();
}
function closeAuthModal() {
  const bd = document.getElementById('authBackdrop');
  if (!bd) return;
  bd.hidden = true;
  document.body.classList.remove('modal-open');
  document.getElementById('authForm')?.reset();
  const otpField = document.getElementById('otpField');
  if (otpField) otpField.hidden = true;
}

function updateLoginBtn() {
  document.querySelectorAll('.js-login-btn').forEach(btn => {
    btn.textContent = currentAccessToken ? '👤 Account' : 'Login';
  });
}

document.addEventListener('DOMContentLoaded', () => {
  updateCartBadge();
  updateLoginBtn();

  /* Mobile menu */
  document.getElementById('menuBtn')?.addEventListener('click', () => {
    document.getElementById('mobileMenu')?.classList.toggle('open');
  });

  /* Cart trigger → go to orders page (or open cart modal if on index) */
  document.querySelectorAll('.js-cart-trigger').forEach(el => {
    el.addEventListener('click', e => {
      e.preventDefault();
      if (typeof openCartModal === 'function') { openCartModal(); }
      else { window.location.href = 'orders.html'; }
    });
  });

  /* Login button */
  document.querySelectorAll('.js-login-btn').forEach(btn => {
    btn.addEventListener('click', async e => {
      e.preventDefault();
      if (currentAccessToken) {
        if (!confirm('Already signed in. Sign out?')) return;
        try {
          await fetch(`${API}/auth/logout`, { method:'POST', credentials:'include', headers:{ Authorization:`Bearer ${currentAccessToken}` } });
        } catch(_) {}
        clearCustomerToken();
        currentAccessToken = '';
        updateLoginBtn();
        alert('Signed out successfully.');
      } else {
        openAuthModal();
      }
    });
  });

  /* Auth backdrop close */
  document.getElementById('authBackdrop')?.addEventListener('click', e => { if (e.target.id === 'authBackdrop') closeAuthModal(); });
  document.getElementById('authClose')?.addEventListener('click', closeAuthModal);

  /* Auth form */
  const authForm = document.getElementById('authForm');
  let pendingPhone = '';
  if (authForm) {
    authForm.addEventListener('submit', async e => {
      e.preventDefault();
      const otpField = document.getElementById('otpField');
      const authPhone = document.getElementById('authPhone');
      const authOtp = document.getElementById('authOtp');
      const authSubmit = document.getElementById('authSubmit');
      const authMsg = document.getElementById('authMsg');

      if (otpField.hidden) {
        const phone = authPhone.value.replace(/\D/g, '');
        if (!/^\d{10}$/.test(phone)) { alert('Enter a valid 10-digit number.'); return; }
        authSubmit.disabled = true; authSubmit.textContent = 'Sending OTP...';
        try {
          const res = await fetch(`${API}/auth/request-otp`, { method:'POST', credentials:'include', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ phone }) });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed');
          pendingPhone = phone;
          otpField.hidden = false;
          if (data.developmentOtp) authOtp.value = data.developmentOtp;
          authSubmit.textContent = 'Verify & Login';
        } catch(err) { alert(err.message); }
        finally { authSubmit.disabled = false; }
      } else {
        const otp = authOtp.value.trim();
        if (!/^\d{6}$/.test(otp)) { alert('Enter a valid 6-digit OTP.'); return; }
        authSubmit.disabled = true; authSubmit.textContent = 'Verifying...';
        try {
          const res = await fetch(`${API}/auth/verify-otp`, { method:'POST', credentials:'include', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ phone: pendingPhone, otp }) });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Failed');
          currentAccessToken = data.accessToken;
          localStorage.setItem(CUSTOMER_TOKEN_KEY, currentAccessToken);
          updateLoginBtn();
          closeAuthModal();
          alert('Logged in successfully!');
        } catch(err) { if(authMsg) { authMsg.textContent = err.message; authMsg.className='auth-msg error'; } }
        finally { authSubmit.disabled = false; authSubmit.textContent = 'Verify & Login'; }
      }
    });
  }
});
