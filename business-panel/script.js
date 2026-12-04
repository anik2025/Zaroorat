const API = '/api';

// Sections
const loginSection = document.getElementById('login-section');
const dashboardSection = document.getElementById('dashboard-section');
const registerSection = document.getElementById('register-section');
const catalogSection = document.getElementById('catalog-section');
const sidebarNav = document.getElementById('sidebar');
const navDashboard = document.getElementById('navDashboard');
const navCatalog = document.getElementById('navCatalog');
const navRegister = document.getElementById('navRegister');

// Login Form Elements
const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const loginBtn = document.getElementById('loginBtn');
const otpField = document.getElementById('otp-field');

// Dashboard Elements
const dashboardContent = document.getElementById('dashboard-content');
const dashboardMessage = document.getElementById('dashboardMessage');
const logoutBtn = document.getElementById('logoutBtn');
let ownerOrders = [];
// Registration Form Elements
const form = document.getElementById('businessForm');
const message = document.getElementById('formMessage');
const submitButton = form.querySelector('.btn-primary');

let currentSessionToken = localStorage.getItem('zaroorat_owner_token') || '';
let currentUserPhone = localStorage.getItem('zaroorat_owner_phone') || '';
let ownerBusinesses = [];
let ownerEnquiries = [];

let locations = {
  regions: [
    { name: "Andhra Pradesh", type: "STATE", cities: [{ name: "Visakhapatnam", areas: [] }, { name: "Vijayawada", areas: [] }] },
    { name: "Delhi", type: "UT", cities: [{ name: "New Delhi", areas: ["Connaught Place", "Karol Bagh", "Lajpat Nagar", "Saket", "Dwarka"] }] },
    { name: "Gujarat", type: "STATE", cities: [{ name: "Ahmedabad", areas: [] }, { name: "Surat", areas: [] }] },
    { name: "Haryana", type: "STATE", cities: [{ name: "Gurugram", areas: ["DLF Phase 1", "Sector 14", "Cyber City"] }, { name: "Faridabad", areas: ["Sector 15"] }] },
    { name: "Karnataka", type: "STATE", cities: [{ name: "Bengaluru", areas: ["Koramangala", "Indiranagar", "Jayanagar", "Whitefield"] }] },
    { name: "Madhya Pradesh", type: "STATE", cities: [{ name: "Bhopal", areas: ["MP Nagar", "Arera Colony"] }, { name: "Indore", areas: ["Vijay Nagar", "Palasia"] }] },
    { name: "Maharashtra", type: "STATE", cities: [{ name: "Mumbai", areas: ["Andheri", "Bandra", "Colaba", "Juhu"] }, { name: "Pune", areas: ["Koregaon Park", "Viman Nagar", "Hinjawadi"] }] },
    { name: "Rajasthan", type: "STATE", cities: [{ name: "Jaipur", areas: ["C-Scheme", "Malviya Nagar", "Vaishali Nagar", "Mansarovar"] }, { name: "Kota", areas: ["Talwandi", "Vigyan Nagar", "Indra Vihar", "Mahaveer Nagar", "Dadabari", "Jawahar Nagar", "Kunhadi", "Gumanpura"] }, { name: "Udaipur", areas: ["Hiran Magri", "Sukhadia Circle"] }] },
    { name: "Tamil Nadu", type: "STATE", cities: [{ name: "Chennai", areas: ["T. Nagar", "Anna Nagar", "Adyar", "Velachery"] }] },
    { name: "Telangana", type: "STATE", cities: [{ name: "Hyderabad", areas: ["Banjara Hills", "Jubilee Hills", "Gachibowli", "Hitech City"] }] },
    { name: "Uttar Pradesh", type: "STATE", cities: [{ name: "Lucknow", areas: ["Hazratganj", "Gomti Nagar", "Aliganj"] }, { name: "Noida", areas: ["Sector 18", "Sector 62"] }] },
    { name: "West Bengal", type: "STATE", cities: [{ name: "Kolkata", areas: ["Park Street", "Salt Lake", "New Town"] }] }
  ]
};

const categoriesList = [
  'Shopping & Retail', 'Property: Buy/Rent/Sell', 'Land & Plots', 'Houses & Flats', 'Commercial Property',
  'Vehicles', 'Agriculture', 'Tiffin & Food', 'PG & Hostel', 'Laundry', 'Repairs', 'Tutors',
  'Salon & Beauty', 'Printing', 'Bakery & Cakes', 'Cleaning', 'Packers & Movers', 'Tailor & Boutique',
  'Travel & Tourism', 'Healthcare', 'Jobs'
];

const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character]));

class CustomDropdown {
  constructor(config) {
    this.container = document.getElementById(config.containerId);
    this.trigger = document.getElementById(config.triggerId);
    this.valueSpan = document.getElementById(config.valueId);
    this.panel = document.getElementById(config.panelId);
    this.searchInput = document.getElementById(config.searchId);
    this.optionsContainer = document.getElementById(config.optionsId);
    this.hiddenInput = document.getElementById(config.hiddenInputId);
    this.placeholder = config.placeholder;
    this.onSelect = config.onSelect || (() => {});
    this.items = [];
    this.selectedValue = '';
    this.highlightIndex = -1;
    this.lockOpen = false;
    this.initEvents();
  }
  setItems(items) {
    this.items = items;
    this.renderOptions(items);
  }
  setValue(val, label) {
    this.selectedValue = val;
    this.hiddenInput.value = val;
    if (val) {
      this.valueSpan.textContent = label || val;
      this.valueSpan.classList.remove('is-placeholder');
    } else {
      this.valueSpan.textContent = this.placeholder;
      this.valueSpan.classList.add('is-placeholder');
    }
  }
  setDisabled(disabled, placeholder) {
    this.trigger.disabled = disabled;
    if (placeholder) {
      this.placeholder = placeholder;
      if (!this.selectedValue) {
        this.valueSpan.textContent = placeholder;
        this.valueSpan.classList.add('is-placeholder');
      }
    }
    if (disabled) this.close();
  }
  open() {
    if (this.trigger.disabled || this.lockOpen) return;
    document.querySelectorAll('.custom-dropdown').forEach(d => { if (d !== this.container) d.classList.remove('open'); });
    document.querySelectorAll('.dropdown-panel').forEach(p => { if (p !== this.panel) p.hidden = true; });
    this.container.classList.add('open');
    this.panel.hidden = false;
    this.trigger.setAttribute('aria-expanded', 'true');
    this.searchInput.value = '';
    this.renderOptions(this.items);
    setTimeout(() => this.searchInput.focus(), 50);
  }
  close() {
    this.container.classList.remove('open');
    this.panel.hidden = true;
    this.trigger.setAttribute('aria-expanded', 'false');
    this.highlightIndex = -1;
  }
  toggle() { if (this.lockOpen) return; if (this.panel.hidden) this.open(); else this.close(); }
  renderOptions(list) {
    if (!list.length) { this.optionsContainer.innerHTML = `<div class="dropdown-empty">No matching options found</div>`; return; }
    this.optionsContainer.innerHTML = list.map((item, idx) => {
      const val = typeof item === 'string' ? item : item.value;
      const label = typeof item === 'string' ? item : item.label;
      const isSelected = val === this.selectedValue;
      const isHighlighted = idx === this.highlightIndex;
      return `<div class="dropdown-option ${isSelected ? 'selected' : ''} ${isHighlighted ? 'highlighted' : ''}" data-value="${esc(val)}" data-label="${esc(label)}" role="option" aria-selected="${isSelected}">${esc(label)}</div>`;
    }).join('');
  }
  initEvents() {
    this.trigger.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); if (this.lockOpen) return; this.toggle(); });
    this.searchInput.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase().trim();
      const filtered = this.items.filter(item => { const label = typeof item === 'string' ? item : item.label; return label.toLowerCase().includes(q); });
      this.highlightIndex = -1;
      this.renderOptions(filtered);
    });
    this.searchInput.addEventListener('keydown', (e) => {
      const optionElements = Array.from(this.optionsContainer.querySelectorAll('.dropdown-option'));
      if (e.key === 'ArrowDown') { e.preventDefault(); this.highlightIndex = Math.min(this.highlightIndex + 1, optionElements.length - 1); this.updateHighlight(optionElements); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); this.highlightIndex = Math.max(this.highlightIndex - 1, 0); this.updateHighlight(optionElements); }
      else if (e.key === 'Enter') { e.preventDefault(); if (this.highlightIndex >= 0 && optionElements[this.highlightIndex]) { const el = optionElements[this.highlightIndex]; this.selectOption(el.dataset.value, el.dataset.label); } }
      else if (e.key === 'Escape') { this.close(); this.trigger.focus(); }
    });
    this.optionsContainer.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); const option = e.target.closest('.dropdown-option'); if (!option) return; this.selectOption(option.dataset.value, option.dataset.label); });
  }
  updateHighlight(optionElements) {
    optionElements.forEach((el, idx) => {
      if (idx === this.highlightIndex) { el.classList.add('highlighted'); el.scrollIntoView({ block: 'nearest' }); }
      else el.classList.remove('highlighted');
    });
  }
  selectOption(val, label) {
    this.setValue(val, label);
    this.close();
    this.lockOpen = true;
    setTimeout(() => { this.lockOpen = false; }, 350);
    this.trigger.focus();
    this.onSelect(val);
  }
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.custom-dropdown')) {
    document.querySelectorAll('.custom-dropdown').forEach(d => d.classList.remove('open'));
    document.querySelectorAll('.dropdown-panel').forEach(p => p.hidden = true);
  }
});

let categoryDropdown, stateDropdown, cityDropdown, areaDropdown;
let editCategoryDropdown, editStateDropdown, editCityDropdown, editAreaDropdown;

async function loadLocations() {
  try {
    const res = await fetch(`${API}/locations`, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to load locations');
    const data = await res.json();
    if (data && data.regions && data.regions.length > 0) {
      locations = data;
    }
  } catch (err) {
    console.warn('Could not load locations, using fallback', err);
  }
  if (stateDropdown) {
    stateDropdown.setItems((locations.regions || []).map(r => ({ value: r.name, label: r.name })));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  categoryDropdown = new CustomDropdown({
    containerId: 'categoryDropdown',
    triggerId: 'categoryTrigger',
    valueId: 'categoryValue',
    panelId: 'categoryPanel',
    searchId: 'categorySearch',
    optionsId: 'categoryOptions',
    hiddenInputId: 'categorySelect',
    placeholder: 'Select category'
  });
  categoryDropdown.setItems(categoriesList.map(c => ({ value: c, label: c })));

  stateDropdown = new CustomDropdown({
    containerId: 'stateDropdown',
    triggerId: 'stateTrigger',
    valueId: 'stateValue',
    panelId: 'statePanel',
    searchId: 'stateSearch',
    optionsId: 'stateOptions',
    hiddenInputId: 'stateSelect',
    placeholder: 'Select State / UT',
    onSelect: (stateName) => {
      const reg = locations.regions.find(r => r.name === stateName);
      const cities = reg?.cities || [];
      cityDropdown.setValue('', 'Select City');
      areaDropdown.setValue('', 'Select Area first');
      cityDropdown.setItems(cities.map(c => ({ value: c.name, label: c.name })));
      cityDropdown.setDisabled(false, 'Select City');
      areaDropdown.setItems([]);
      areaDropdown.setDisabled(true, 'Select City first');
    }
  });

  cityDropdown = new CustomDropdown({
    containerId: 'cityDropdown',
    triggerId: 'cityTrigger',
    valueId: 'cityValue',
    panelId: 'cityPanel',
    searchId: 'citySearch',
    optionsId: 'cityOptions',
    hiddenInputId: 'citySelect',
    placeholder: 'Select State first',
    onSelect: (cityName) => {
      const reg = locations.regions.find(r => r.name === stateDropdown.selectedValue);
      const city = reg?.cities?.find(c => c.name === cityName);
      const areas = city?.areas || [];
      areaDropdown.setValue('', 'Select Area');
      areaDropdown.setItems(areas.map(a => ({ value: a, label: a })));
      areaDropdown.setDisabled(areas.length === 0, areas.length === 0 ? 'No areas available' : 'Select Area');
    }
  });

  areaDropdown = new CustomDropdown({
    containerId: 'areaDropdown',
    triggerId: 'areaTrigger',
    valueId: 'areaValue',
    panelId: 'areaPanel',
    searchId: 'areaSearch',
    optionsId: 'areaOptions',
    hiddenInputId: 'areaSelect',
    placeholder: 'Select City first'
  });

  loadLocations();
  checkAuthAndRender();

  const phoneInput = form.querySelector('input[name="phone"]');
  const whatsappInput = form.querySelector('input[name="whatsapp"]');
  const sameAsRegistered = document.getElementById('sameAsRegistered');

  sameAsRegistered.addEventListener('change', (e) => {
    if (e.target.checked) {
      whatsappInput.value = phoneInput.value;
    } else {
      whatsappInput.value = '';
    }
  });

  phoneInput.addEventListener('input', () => {
    if (sameAsRegistered.checked) {
      whatsappInput.value = phoneInput.value;
    }
  });

  whatsappInput.addEventListener('input', () => {
    sameAsRegistered.checked = false;
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    message.textContent = '';
    message.className = 'form-message';

    if (!form.reportValidity()) return;
    const consent = document.getElementById('consent');
    if (!consent?.checked) {
      message.textContent = 'Please confirm that the information is accurate.';
      message.className = 'form-message error';
      return;
    }

    const formData = new FormData(form);
    const splitList = value => String(value || '').split(',').map(item => item.trim()).filter(Boolean);
    const payload = {
      name: String(formData.get('name') || '').trim(),
      category: String(formData.get('category') || '').trim(),
      ownerName: String(formData.get('ownerName') || '').trim(),
      phone: String(formData.get('phone') || '').trim(),
      whatsapp: String(formData.get('whatsapp') || '').trim(),
      state: String(formData.get('state') || '').trim(),
      city: String(formData.get('city') || '').trim(),
      area: String(formData.get('area') || '').trim(),
      address: String(formData.get('address') || '').trim(),
      description: String(formData.get('description') || '').trim(),
      products: splitList(formData.get('products')),
      pricing: String(formData.get('pricing') || '').trim(),
      images: splitList(formData.get('images'))
    };

    submitButton.disabled = true;
    submitButton.textContent = 'Submitting...';
    try {
      const response = await fetch(`${API}/businesses`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Unable to submit the business listing.');
      if (data.business?.id) localStorage.setItem('zaroorat_pending_claim_business_id', data.business.id);
      form.reset();
      categoryDropdown?.setValue('', 'Select category');
      stateDropdown?.setValue('', 'Select State / UT');
      cityDropdown?.setValue('', 'Select State first');
      areaDropdown?.setValue('', 'Select City first');
      cityDropdown?.setDisabled(true, 'Select State first');
      areaDropdown?.setDisabled(true, 'Select City first');
      message.textContent = 'Listing submitted for approval. Verify this business phone by signing in, then complete ownership verification from your dashboard.';
      message.className = 'form-message success';
    } catch (error) {
      message.textContent = error.message || 'Unable to submit the business listing.';
      message.className = 'form-message error';
    } finally {
      submitButton.disabled = false;
      submitButton.innerHTML = 'Submit for Approval <span>→</span>';
    }
  });

// Navigation handlers
  navDashboard.addEventListener('click', () => {
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navDashboard.classList.add('active');
    dashboardSection.hidden = false;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    if (localStorage.getItem('zaroorat_owner_role') !== 'owner') {
      ownerBusinesses = [];
      ownerEnquiries = [];
      ownerOrders = [];
      renderDashboard();
      return;
    }
    loadDashboardData();
  });

  navCatalog.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = false;
    loadCatalogSection();
  });

  navRegister.addEventListener('click', () => {
    navRegister.classList.add('active');
    navDashboard.classList.remove('active');
    navCatalog.classList.remove('active');
    registerSection.hidden = false;
    dashboardSection.hidden = true;
    catalogSection.hidden = true;
    if (typeof initWizard === 'function') initWizard();
  });

  const navBilling = document.getElementById('navBilling');
  const billingSection = document.getElementById('billing-section');
  const billingContent = document.getElementById('billing-content');
  const billingMessage = document.getElementById('billingMessage');

  navBilling.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navBilling.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = false;
    loadBillingSection();
  });

  async function loadBillingSection() {
    billingContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Loading subscription plans...</div>`;
    try {
      const res = await fetch(`${API}/subscriptions/plans`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load plans');

      const plans = data.plans || [];
      billingContent.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:var(--bp-space-6);">
          ${plans.map(p => `
            <div class="sheet" style="padding:var(--bp-space-6);display:flex;flex-direction:column;gap:var(--bp-space-4);">
              <h3 style="margin:0;font-size:var(--bp-text-xl);">${esc(p.name)}</h3>
              <p style="margin:0;color:var(--bp-text-secondary);">${esc(p.description)}</p>
              <div style="font-size:var(--bp-text-2xl);font-weight:800;color:var(--bp-text-main);">₹${(p.amount / 100).toFixed(2)} <span style="font-size:var(--bp-text-base);font-weight:400;color:var(--bp-text-muted);">/${p.interval}</span></div>
              <button class="btn-primary" onclick="initiateSubscription('${esc(p.id)}')">Upgrade to ${esc(p.name)}</button>
            </div>
          `).join('')}
        </div>
      `;
    } catch (err) {
      billingContent.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load billing: ${esc(err.message)}</div>`;
    }
  }

  window.initiateSubscription = async (planId) => {
    alert('Subscription flow for ' + planId + ' (Not implemented yet)');
  };

  const handleLogout = async () => {
    try {
      if (currentSessionToken) {
        await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } });
      }
    } catch (e) {}
    localStorage.removeItem('zaroorat_owner_token');
    localStorage.removeItem('zaroorat_owner_phone');
    localStorage.removeItem('zaroorat_owner_role');
    currentSessionToken = '';
    currentUserPhone = '';
    sidebarNav.hidden = true;
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    loginSection.hidden = false;
    loginForm.reset();
    otpField.hidden = true;
    loginBtn.textContent = 'Request OTP →';
    setLoginMessage('', '');
  };

  logoutBtn.addEventListener('click', handleLogout);
  const logoutBtnTop = document.getElementById('logoutBtnTop');
  if (logoutBtnTop) logoutBtnTop.addEventListener('click', handleLogout);
});

function setLoginMessage(text, type) {
  loginMessage.textContent = text;
  loginMessage.className = `form-message ${type}`;
}

let pendingOtpPhone = '';

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setLoginMessage('', '');
  const phoneInput = loginForm.querySelector('input[name="phone"]');
  const otpInput = loginForm.querySelector('input[name="otp"]');

  if (!otpField.hidden) {
    // Verify OTP step
    const phone = pendingOtpPhone;
    const otp = otpInput.value.trim();
    if (!/^\d{6}$/.test(otp)) {
      return setLoginMessage('Please enter a valid 6-digit OTP code.', 'error');
    }
    loginBtn.disabled = true;
    loginBtn.textContent = 'Verifying...';
    try {
      const res = await fetch(`${API}/auth/verify-otp`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'OTP verification failed');

      currentSessionToken = data.accessToken;
      currentUserPhone = phone;
      localStorage.setItem('zaroorat_owner_token', currentSessionToken);
      localStorage.setItem('zaroorat_owner_phone', currentUserPhone);
      localStorage.setItem('zaroorat_owner_role', data.role || 'customer');

      // If the session is a customer (no claimed business yet), show an empty
      // dashboard with a registration prompt instead of calling owner-only APIs
      // that would return 401 and bounce the user back to login.
      if (data.role !== 'owner') {
        loginForm.reset();
        otpField.hidden = true;
        loginSection.hidden = true;
        sidebarNav.hidden = false;
        navDashboard.classList.add('active');
        navRegister.classList.remove('active');
        navCatalog.classList.remove('active');
        dashboardSection.hidden = false;
        ownerBusinesses = [];
        ownerEnquiries = [];
        ownerOrders = [];
        renderDashboard();
        return;
      }

      const pendingClaimId = localStorage.getItem('zaroorat_pending_claim_business_id');
      if (pendingClaimId) {
        const claimResponse = await fetch(`${API}/owner/claim`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
          body: JSON.stringify({ businessId: pendingClaimId })
        });
        const claimData = await claimResponse.json().catch(() => ({}));
        if (!claimResponse.ok) throw new Error(claimData.error || 'Ownership verification failed');
        localStorage.removeItem('zaroorat_pending_claim_business_id');
      }

      loginForm.reset();
      otpField.hidden = true;
      loginSection.hidden = true;
      sidebarNav.hidden = false;
      navDashboard.classList.add('active');
      navRegister.classList.remove('active');
      dashboardSection.hidden = false;
      loadDashboardData();
    } catch (err) {
      setLoginMessage(err.message, 'error');
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = 'Verify OTP & Login 🚀';
    }
  } else {
    // Request OTP step
    const phone = phoneInput.value.replace(/\D/g, '');
    if (!/^\d{10}$/.test(phone)) {
      return setLoginMessage('Please enter a valid 10-digit mobile number.', 'error');
    }
    loginBtn.disabled = true;
    loginBtn.textContent = 'Requesting OTP...';
    try {
      const res = await fetch(`${API}/auth/request-otp`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to request OTP');

      pendingOtpPhone = phone;
      otpField.hidden = false;
      if (data.developmentOtp) {
        otpInput.value = data.developmentOtp;
        setLoginMessage(`OTP sent successfully! (Dev OTP auto-filled: ${data.developmentOtp})`, 'success');
      } else {
        setLoginMessage('OTP sent successfully to your mobile number.', 'success');
      }
      loginBtn.textContent = 'Verify OTP & Login 🚀';
    } catch (err) {
      setLoginMessage(err.message, 'error');
    } finally {
      loginBtn.disabled = false;
    }
  }
});

async function checkAuthAndRender() {
  if (!currentSessionToken) {
    loginSection.hidden = false;
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    sidebarNav.hidden = true;
    return;
  }

  const storedRole = localStorage.getItem('zaroorat_owner_role');

  // If the stored session is not an owner, show empty dashboard without calling owner-only APIs
  if (storedRole !== 'owner') {
    loginSection.hidden = true;
    sidebarNav.hidden = false;
    navDashboard.classList.add('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    dashboardSection.hidden = false;
    ownerBusinesses = [];
    ownerEnquiries = [];
    ownerOrders = [];
    renderDashboard();
    return;
  }

  // Verify token by loading dashboard data
  loginSection.hidden = true;
  sidebarNav.hidden = false;
  navDashboard.classList.add('active');
  dashboardSection.hidden = false;
  loadDashboardData();
}

async function loadDashboardData() {
  dashboardContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Loading your dashboard...</div>`;
  try {
    const [bizRes, enqRes, orderRes] = await Promise.all([
      fetch(`${API}/owner/businesses`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } }),
      fetch(`${API}/owner/enquiries`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } }),
      fetch(`${API}/owner/orders`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } })
    ]);

    if (bizRes.status === 401 || enqRes.status === 401 || orderRes.status === 401) {
      // Session expired or invalid
      localStorage.removeItem('zaroorat_owner_token');
      localStorage.removeItem('zaroorat_owner_phone');
      currentSessionToken = '';
      currentUserPhone = '';
      loginSection.hidden = false;
      dashboardSection.hidden = true;
      registerSection.hidden = true;
      sidebarNav.hidden = true;
      setLoginMessage('Session expired. Please log in again.', 'error');
      return;
    }

    const bizData = await bizRes.json();
    const enqData = await enqRes.json();
    const orderData = await orderRes.json();

    ownerBusinesses = bizData.businesses || [];
    ownerEnquiries = enqData.enquiries || [];
    ownerOrders = orderData.orders || [];

    renderDashboard();
  } catch (err) {
    dashboardContent.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load dashboard data: ${esc(err.message)}</div>`;
  }
}

async function updateOrderStatus(orderId, newStatus) {
  try {
    const res = await fetch(`${API}/owner/orders/${orderId}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${currentSessionToken}`
      },
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update order status');
    const order = ownerOrders.find(o => o.id === orderId);
    if (order) order.status = newStatus;
    renderDashboard();
  } catch (err) {
    alert('Error updating order status: ' + err.message);
    loadDashboardData();
  }
}

function renderDashboard() {
  const totalBiz = ownerBusinesses.length;
  const approvedBiz = ownerBusinesses.filter(b => b.status === 'approved').length;
  const pendingBiz = ownerBusinesses.filter(b => b.status === 'pending').length;
  const totalEnq = ownerEnquiries.length;
  const newEnq = ownerEnquiries.filter(e => e.status === 'new').length;
  const totalOrders = ownerOrders.length;
  const pendingOrders = ownerOrders.filter(o => o.status === 'pending').length;

  dashboardContent.innerHTML = `
    <div class="metric-grid">
      <div class="metric-card">
        <div class="metric-header">
          <span class="metric-label">My Listings</span>
          <div class="metric-icon">🏪</div>
        </div>
        <div class="metric-value">${totalBiz}</div>
        <div class="metric-subtitle">${approvedBiz} approved · ${pendingBiz} pending</div>
      </div>
      <div class="metric-card">
        <div class="metric-header">
          <span class="metric-label">Customer Enquiries</span>
          <div class="metric-icon">💬</div>
        </div>
        <div class="metric-value">${totalEnq}</div>
        <div class="metric-subtitle">${newEnq} new enquiries</div>
      </div>
      <div class="metric-card">
        <div class="metric-header">
          <span class="metric-label">Customer Orders</span>
          <div class="metric-icon">📦</div>
        </div>
        <div class="metric-value">${totalOrders}</div>
        <div class="metric-subtitle">${pendingOrders} pending orders</div>
      </div>
      <div class="metric-card">
        <div class="metric-header">
          <span class="metric-label">Account Phone</span>
          <div class="metric-icon">📞</div>
        </div>
        <div class="metric-value">+91 ${esc(currentUserPhone)}</div>
        <div class="metric-subtitle">Verified Owner</div>
      </div>
    </div>

    <!-- Incoming Orders Section -->
    <div class="sheet">
      <div class="sheet-header">
        <div class="section-meta">
          <span class="section-eyebrow">ORDERS</span>
          <h2>Incoming Customer Orders</h2>
        </div>
      </div>
      <div class="sheet-body">
        ${ownerOrders.length === 0 ? `
          <div class="empty-state">
            <div class="empty-icon">📦</div>
            <h3>No customer orders yet</h3>
            <p>Orders placed by customers will appear here.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order ID &amp; Date</th>
                  <th>Customer Details</th>
                  <th>Ordered Items</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Update Status</th>
                </tr>
              </thead>
              <tbody>
                ${ownerOrders.map(o => {
                  const dateStr = new Date(o.createdAt).toLocaleString();
                  let badgeClass = 'badge badge-info';
                  let badgeText = o.status;
                  if (o.status === 'confirmed') { badgeClass = 'badge badge-info'; badgeText = 'Confirmed'; }
                  else if (o.status === 'completed') { badgeClass = 'badge badge-success'; badgeText = 'Completed'; }
                  else if (o.status === 'cancelled') { badgeClass = 'badge badge-danger'; badgeText = 'Cancelled'; }

                  return `
                    <tr>
                      <td>
                        <div style="font-weight:700;color:var(--bp-text-main);font-family:monospace;font-size:var(--bp-text-sm);">${esc(o.id.slice(0, 8))}...</div>
                        <small style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${dateStr}</small>
                      </td>
                      <td>
                        <div style="font-weight:700;color:var(--bp-text-main);">${esc(o.customerName)}</div>
                        <a href="tel:${esc(o.customerPhone)}" style="color:var(--bp-primary);font-size:var(--bp-text-xs);text-decoration:none;">📞 +91 ${esc(o.customerPhone)}</a>
                        <div style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);margin-top:2px;max-width:200px;">${esc(o.deliveryAddress)}</div>
                      </td>
                      <td style="color:var(--bp-text-secondary);">
                        ${(o.items || []).map(i => `<div style="font-size:var(--bp-text-xs);">${esc(i.name)} &times; <b>${i.quantity}</b> (₹${i.price})</div>`).join('')}
                      </td>
                      <td style="font-weight:800;color:var(--bp-text-main);font-size:var(--bp-text-base);">₹${o.totalAmount}</td>
                      <td>
                        <span class="${badgeClass}">${badgeText}</span>
                      </td>
                      <td>
                        <select class="order-status-select" data-id="${esc(o.id)}" style="width:100%;padding:var(--bp-space-1) var(--bp-space-3);border:1px solid var(--bp-border);border-radius:var(--bp-radius-sm);background:var(--bp-bg-input);color:var(--bp-text-main);font-size:var(--bp-text-sm);outline:none;">
                          <option value="pending" ${o.status === 'pending' ? 'selected' : ''}>Pending</option>
                          <option value="confirmed" ${o.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                          <option value="completed" ${o.status === 'completed' ? 'selected' : ''}>Completed</option>
                          <option value="cancelled" ${o.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                        </select>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>

    <div class="sheet" style="margin-top:var(--bp-space-6);">
      <div class="sheet-header">
        <div class="section-meta">
          <span class="section-eyebrow">LISTINGS</span>
          <h2>My Businesses</h2>
        </div>
        <button class="btn-primary btn-sm" id="addAnotherBizBtn">+ Add Another Business</button>
      </div>
      <div class="sheet-body">
        ${ownerBusinesses.length === 0 ? `
          <div class="empty-state">
            <div class="empty-icon">🏢</div>
            <h3>No businesses registered yet</h3>
            <p>Register your first business to start receiving orders and enquiries.</p>
            <button class="btn-primary" id="addFirstBizBtn" style="margin-top:var(--bp-space-4);">Register Your First Business →</button>
          </div>
        ` : `
          <div class="business-list" style="display:flex;flex-direction:column;gap:var(--bp-space-3);">
            ${ownerBusinesses.map(b => `
              <div class="sheet" style="padding:var(--bp-space-5);display:flex;justify-content:space-between;align-items:flex-start;gap:var(--bp-space-4);flex-wrap:wrap;">
                <div style="flex:1;min-width:260px;">
                  <div style="display:flex;align-items:center;gap:var(--bp-space-2);margin-bottom:var(--bp-space-2);">
                    <h4 style="margin:0;font-size:var(--bp-text-lg);color:var(--bp-text-main);font-weight:700;">${esc(b.name)}</h4>
                    <span class="badge ${b.status === 'approved' ? 'badge-success' : b.status === 'rejected' ? 'badge-danger' : 'badge-info'}">${b.status.toUpperCase()}</span>
                    ${b.isFeatured ? '<span class="badge badge-warning">FEATURED</span>' : ''}
                  </div>
                  <p style="margin:0 0 var(--bp-space-2);font-size:var(--bp-text-sm);color:var(--bp-text-muted);"><b>${esc(b.category)}</b> • ${esc(b.area)}, ${esc(b.city)}, ${esc(b.state)}</p>
                  <p style="margin:0;font-size:var(--bp-text-sm);color:var(--bp-text-secondary);">${esc(b.address)}</p>
                </div>
                <div style="display:flex;gap:var(--bp-space-2);align-items:center;">
                  <button class="btn-primary btn-sm edit-biz-btn" data-id="${esc(b.id)}">Edit Profile</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>

    <div class="sheet" style="margin-top:var(--bp-space-6);">
      <div class="sheet-header">
        <div class="section-meta">
          <span class="section-eyebrow">ENQUIRIES</span>
          <h2>Customer Enquiries</h2>
        </div>
      </div>
      <div class="sheet-body">
        ${ownerEnquiries.length === 0 ? `
          <div class="empty-state">
            <div class="empty-icon">💬</div>
            <h3>No enquiries yet</h3>
            <p>Customer enquiries for your businesses will appear here.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Business</th>
                  <th>Message</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${ownerEnquiries.map(e => {
                  const biz = ownerBusinesses.find(b => b.id === e.businessId);
                  let badgeClass = 'badge badge-info';
                  if (e.status === 'contacted') badgeClass = 'badge badge-warning';
                  else if (e.status === 'closed') badgeClass = 'badge badge-success';
                  return `
                    <tr>
                      <td>
                        <div style="font-weight:700;color:var(--bp-text-main);">${esc(e.customerName)}</div>
                        <a href="tel:${esc(e.customerPhone)}" style="color:var(--bp-primary);font-size:var(--bp-text-xs);text-decoration:none;">📞 +91 ${esc(e.customerPhone)}</a>
                      </td>
                      <td style="color:var(--bp-text-secondary);">${esc(biz ? biz.name : 'Unknown Business')}</td>
                      <td style="color:var(--bp-text-main);max-width:260px;word-break:break-word;">${esc(e.message)}</td>
                      <td style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${new Date(e.createdAt).toLocaleString()}</td>
                      <td>
                        <select class="enquiry-status-select" data-id="${esc(e.id)}" style="width:100%;padding:var(--bp-space-1) var(--bp-space-3);border:1px solid var(--bp-border);border-radius:var(--bp-radius-sm);background:var(--bp-bg-input);color:var(--bp-text-main);font-size:var(--bp-text-sm);outline:none;">
                          <option value="new" ${e.status === 'new' ? 'selected' : ''}>New</option>
                          <option value="contacted" ${e.status === 'contacted' ? 'selected' : ''}>Contacted</option>
                          <option value="closed" ${e.status === 'closed' ? 'selected' : ''}>Closed</option>
                        </select>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;
}

async function updateEnquiryStatus(enquiryId, newStatus) {
  try {
    const res = await fetch(`${API}/owner/enquiries/${enquiryId}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${currentSessionToken}`
      },
      body: JSON.stringify({ status: newStatus })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update enquiry status');
    // Refresh enquiries list locally
    const enq = ownerEnquiries.find(e => e.id === enquiryId);
    if (enq) enq.status = newStatus;
  } catch (err) {
    alert('Error updating status: ' + err.message);
    loadDashboardData();
  }
}

// Edit Business Modal State & Logic
function openEditBusinessModal(businessId) {
  const b = ownerBusinesses.find(item => item.id === businessId);
  if (!b) return alert('Business not found');

  // Create modal overlay dynamically
  const modalHTML = `
    <div id="editBizModal" style="position:fixed;inset:0;background:rgba(9,13,26,0.85);backdrop-filter:blur(8px);z-index:999;display:flex;align-items:center;justify-content:center;padding:20px;">
      <div class="form-card" style="width:100%;max-width:650px;max-height:90vh;overflow-y:auto;position:relative;">
        <div class="form-heading">
          <div>
            <span class="eyebrow">EDIT PROFILE</span>
            <h2>${esc(b.name)}</h2>
            <p>Update your business profile details (Status: ${b.status.toUpperCase()})</p>
          </div>
          <button type="button" id="closeEditModalBtn" style="background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;">✕</button>
        </div>
        <form id="editBizForm" style="display:flex;flex-direction:column;gap:15px;">
          <label class="input-label">Business Name *<input name="name" required value="${esc(b.name)}" maxlength="80"></label>
          <label class="input-label">Category *<input name="category" required value="${esc(b.category)}" maxlength="80"></label>
          <label class="input-label">Owner Name *<input name="ownerName" required value="${esc(b.ownerName)}" maxlength="80"></label>
          <label class="input-label">WhatsApp Number
            <div class="phone-input-wrap"><span class="prefix">+91</span><input name="whatsapp" type="tel" inputmode="numeric" value="${esc(b.whatsapp || '')}" maxlength="10"></div>
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;">
            <label class="input-label">State *<input name="state" required value="${esc(b.state)}"></label>
            <label class="input-label">City *<input name="city" required value="${esc(b.city)}"></label>
            <label class="input-label">Area *<input name="area" required value="${esc(b.area)}"></label>
          </div>
          <label class="input-label">Full Address *<input name="address" required value="${esc(b.address)}" maxlength="180"></label>
          <label class="input-label">Business Description
            <textarea name="description" rows="3" maxlength="500">${esc(b.description || '')}</textarea>
          </label>
          <label class="input-label">Products / Services (comma separated)
            <textarea name="products" rows="2" maxlength="500">${esc(Array.isArray(b.products) ? b.products.map(product => typeof product === 'object' && product !== null ? `${product.name || ''}${product.price !== undefined ? ` | ${product.price}` : ''}` : product).join(', ') : '')}</textarea>
          </label>
          <label class="input-label">Pricing Info
            <input name="pricing" value="${esc(b.pricing || '')}" maxlength="150">
          </label>
          <label class="input-label">Image URLs (comma separated)
            <input name="images" value="${esc(Array.isArray(b.images) ? b.images.join(', ') : '')}" maxlength="500">
          </label>
          <div class="form-actions" style="margin-top:10px;">
            <button type="button" class="submit-btn" id="cancelEditModalBtn" style="background:var(--muted);">Cancel</button>
            <button type="submit" class="submit-btn">Save Changes 🚀</button>
          </div>
          <div class="form-message" id="editModalMessage" role="status"></div>
        </form>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', modalHTML);

  const modalEl = document.getElementById('editBizModal');
  const closeBtn = document.getElementById('closeEditModalBtn');
  const cancelBtn = document.getElementById('cancelEditModalBtn');
  if (closeBtn) closeBtn.addEventListener('click', () => modalEl && modalEl.remove());
  if (cancelBtn) cancelBtn.addEventListener('click', () => modalEl && modalEl.remove());

  const editForm = document.getElementById('editBizForm');
  const editMsg = document.getElementById('editModalMessage');

  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    editMsg.textContent = '';
    editMsg.className = 'form-message';

    const formData = Object.fromEntries(new FormData(editForm).entries());
    formData.whatsapp = formData.whatsapp ? formData.whatsapp.replace(/\D/g, '') : '';
    formData.products = String(formData.products || '').split(',').map(item => {
      const [name, price] = item.split('|').map(value => value.trim());
      return price === undefined ? name : { name, price: Number(price) };
    }).filter(item => typeof item === 'string' ? item : item.name);
    if (formData.whatsapp && !/^\d{10}$/.test(formData.whatsapp)) {
      editMsg.textContent = 'WhatsApp number must be 10 digits.';
      editMsg.className = 'form-message error';
      return;
    }

    try {
      const res = await fetch(`${API}/owner/businesses/${businessId}`, {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${currentSessionToken}`
        },
        body: JSON.stringify(formData)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update business profile');

      document.getElementById('editBizModal').remove();
      loadDashboardData();
    } catch (err) {
      editMsg.textContent = err.message;
      editMsg.className = 'form-message error';
    }
  });
}

// Dashboard Event Delegation
dashboardContent.addEventListener('click', (e) => {
  if (e.target.id === 'addAnotherBizBtn' || e.target.id === 'addFirstBizBtn') {
    navRegister.click();
  } else if (e.target.classList.contains('edit-biz-btn')) {
    openEditBusinessModal(e.target.dataset.id);
  }
});

dashboardContent.addEventListener('change', (e) => {
  if (e.target.classList.contains('enquiry-status-select')) {
    updateEnquiryStatus(e.target.dataset.id, e.target.value);
  } else if (e.target.classList.contains('order-status-select')) {
    updateOrderStatus(e.target.dataset.id, e.target.value);
  }
});

// ─── Catalog Management ───────────────────────────────────────────────────────

let catalogBusinessId = null;
let catalogItems = [];

const catalogBizSelect = document.getElementById('catalogBizSelect');
const catalogContent = document.getElementById('catalog-content');
const catalogBizTitle = document.getElementById('catalogBizTitle');
const catalogItemsGrid = document.getElementById('catalog-items-grid');
const catalogMessage = document.getElementById('catalogMessage');
const addCatalogItemBtn = document.getElementById('addCatalogItemBtn');

function setCatalogMessage(text, type) {
  catalogMessage.textContent = text;
  catalogMessage.className = `form-message ${type}`;
}

function loadCatalogSection() {
  const approved = ownerBusinesses.filter(b => b.status === 'approved');
  catalogBizSelect.innerHTML = '<option value="">— choose a business —</option>' +
    approved.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');
  catalogContent.hidden = true;
  setCatalogMessage('', '');

  if (approved.length === 1) {
    catalogBizSelect.value = approved[0].id;
    loadCatalogForBusiness(approved[0].id, approved[0].name);
  } else if (catalogBusinessId && approved.find(b => b.id === catalogBusinessId)) {
    catalogBizSelect.value = catalogBusinessId;
    const biz = approved.find(b => b.id === catalogBusinessId);
    loadCatalogForBusiness(catalogBusinessId, biz.name);
  }
}

catalogBizSelect.addEventListener('change', () => {
  const id = catalogBizSelect.value;
  if (!id) { catalogContent.hidden = true; return; }
  const biz = ownerBusinesses.find(b => b.id === id);
  loadCatalogForBusiness(id, biz ? biz.name : id);
});

async function loadCatalogForBusiness(bizId, bizName) {
  catalogBusinessId = bizId;
  catalogBizTitle.textContent = bizName || bizId;
  catalogContent.hidden = false;
  catalogItemsGrid.innerHTML = `<div style="color:var(--silver);padding:20px;">Loading catalog…</div>`;
  setCatalogMessage('', '');
  try {
    const res = await fetch(`${API}/owner/catalog?businessId=${encodeURIComponent(bizId)}`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${currentSessionToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load catalog');
    catalogItems = data.items || [];
    renderCatalogItems();
  } catch (err) {
    catalogItemsGrid.innerHTML = '';
    setCatalogMessage('Failed to load catalog: ' + err.message, 'error');
  }
}

function renderCatalogItems() {
  if (catalogItems.length === 0) {
    catalogItemsGrid.innerHTML = `<div style="grid-column:1/-1;padding:40px;text-align:center;">
        <span style="font-size:40px;display:block;margin-bottom:12px;">📦</span>
        <p style="color:var(--bp-text-muted);font-size:var(--bp-text-sm);">No catalog items yet. Add your first product or service.</p>
      </div>`;
    return;
  }
  catalogItemsGrid.innerHTML = catalogItems.map(item => {
    const stockBg = item.inStock ? 'var(--bp-success-light)' : 'var(--bp-danger-light)';
    const stockColor = item.inStock ? 'var(--bp-success-hover)' : 'var(--bp-danger-hover)';
    const stockLabel = item.inStock ? 'In Stock' : 'Out of Stock';
    const imgHtml = item.imageUrl
      ? `<div style="height:140px;overflow:hidden;border-radius:var(--bp-radius-lg) var(--bp-radius-lg) 0 0;background:var(--bp-bg-elevated);">
           <img src="${esc(item.imageUrl)}" alt="${esc(item.name)}" style="width:100%;height:100%;object-fit:cover;" loading="lazy" onerror="this.style.display='none'">
         </div>`
      : `<div style="height:80px;display:flex;align-items:center;justify-content:center;font-size:36px;background:var(--bp-bg-elevated);border-radius:var(--bp-radius-lg) var(--bp-radius-lg) 0 0;">🛍️</div>`;
    return `
      <div class="sheet" style="display:flex;flex-direction:column;overflow:hidden;border-radius:var(--bp-radius-xl);border:1px solid var(--bp-border);">
        ${imgHtml}
        <div style="padding:var(--bp-space-4);flex:1;display:flex;flex-direction:column;gap:var(--bp-space-2);">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:var(--bp-space-2);">
            <h4 style="margin:0;font-size:var(--bp-text-lg);color:var(--bp-text-main);line-height:1.3;font-weight:700;">${esc(item.name)}</h4>
            <span class="badge ${item.inStock ? 'badge-success' : 'badge-danger'}" style="font-size:var(--bp-text-xs);padding:2px 8px;">${stockLabel}</span>
          </div>
          ${item.category ? `<p style="margin:0;font-size:var(--bp-text-xs);color:var(--bp-primary);font-weight:600;">${esc(item.category)}</p>` : ''}
          ${item.description ? `<p style="margin:0;font-size:var(--bp-text-sm);color:var(--bp-text-secondary);line-height:1.4;">${esc(item.description)}</p>` : ''}
          <p style="margin:0;font-size:var(--bp-text-xl);font-weight:800;color:var(--bp-text-main);">${item.price > 0 ? `₹${item.price}` : 'Free'}</p>
          <div style="display:flex;gap:var(--bp-space-2);margin-top:auto;">
            <button class="btn-primary btn-sm catalog-edit-btn" data-id="${esc(item.id)}" style="flex:1;padding:var(--bp-space-2) var(--bp-space-3);font-size:var(--bp-text-xs);">Edit</button>
            <button class="btn-danger btn-sm catalog-delete-btn" data-id="${esc(item.id)}" style="flex:1;padding:var(--bp-space-2) var(--bp-space-3);font-size:var(--bp-text-xs);">Delete</button>
          </div>
        </div>
      </div>`;
  }).join('');
}

addCatalogItemBtn.addEventListener('click', () => openCatalogItemModal(null));

catalogItemsGrid.addEventListener('click', e => {
  const editBtn = e.target.closest('.catalog-edit-btn');
  const deleteBtn = e.target.closest('.catalog-delete-btn');
  if (editBtn) {
    const item = catalogItems.find(i => i.id === editBtn.dataset.id);
    if (item) openCatalogItemModal(item);
  } else if (deleteBtn) {
    confirmDeleteCatalogItem(deleteBtn.dataset.id);
  }
});

async function confirmDeleteCatalogItem(itemId) {
  const item = catalogItems.find(i => i.id === itemId);
  if (!item) return;
  if (!confirm(`Delete "${item.name}" from your catalog?`)) return;
  try {
    const res = await fetch(`${API}/owner/catalog/${itemId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${currentSessionToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to delete item');
    catalogItems = catalogItems.filter(i => i.id !== itemId);
    renderCatalogItems();
    setCatalogMessage('Item deleted.', 'success');
  } catch (err) {
    setCatalogMessage('Delete failed: ' + err.message, 'error');
  }
}

function openCatalogItemModal(existingItem) {
  const isEdit = !!existingItem;
  const title = isEdit ? 'Edit Catalog Item' : 'Add Catalog Item';

  const modalHtml = `
    <div id="catalogItemModal" style="position:fixed;inset:0;background:rgba(9,13,26,0.88);backdrop-filter:blur(8px);z-index:999;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;">
      <div class="form-card" style="width:100%;max-width:520px;position:relative;">
        <div class="form-heading">
          <div>
            <span class="eyebrow">${isEdit ? 'EDIT ITEM' : 'NEW ITEM'}</span>
            <h2>${title}</h2>
          </div>
          <button type="button" id="closeCatalogModal" style="background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;">✕</button>
        </div>
        <form id="catalogItemForm" style="display:flex;flex-direction:column;gap:14px;">
          <label class="input-label">Item Name *
            <input name="name" required maxlength="150" value="${esc(existingItem?.name || '')}" placeholder="e.g. Chocolate Truffle Cake">
          </label>
          <label class="input-label">Description
            <textarea name="description" rows="2" maxlength="500" placeholder="Short description…">${esc(existingItem?.description || '')}</textarea>
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <label class="input-label">Price (₹)
              <input name="price" type="number" min="0" step="0.01" value="${existingItem?.price ?? ''}" placeholder="0">
            </label>
            <label class="input-label">Category
              <input name="category" maxlength="80" value="${esc(existingItem?.category || '')}" placeholder="e.g. Cakes">
            </label>
          </div>
          <label class="input-label" style="display:flex;align-items:center;gap:10px;flex-direction:row;">
            <input type="checkbox" name="inStock" id="inStockCheck" ${existingItem === null || existingItem?.inStock !== false ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--violet);">
            <span>In Stock</span>
          </label>
          <label class="input-label">Image
            <div style="display:flex;flex-direction:column;gap:8px;margin-top:6px;">
              <input name="imageUrl" type="url" value="${esc(existingItem?.imageUrl || '')}" placeholder="https://… or leave blank to upload" style="margin-top:0;">
              <div style="color:var(--silver);font-size:11px;">— or upload an image (JPEG / PNG / WebP, max 3 MB) —</div>
              <input type="file" id="catalogImageFile" accept="image/jpeg,image/png,image/webp" style="color:var(--silver);font-size:12px;">
              <div id="catalogImagePreview" style="display:none;margin-top:4px;">
                <img id="catalogPreviewImg" src="" alt="Preview" style="max-height:120px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);">
              </div>
            </div>
          </label>
          <div class="form-message" id="catalogModalMessage" role="status"></div>
          <div class="form-actions" style="margin-top:4px;">
            <button type="button" id="cancelCatalogModal" class="submit-btn" style="background:var(--muted);">Cancel</button>
            <button type="submit" class="submit-btn" id="catalogModalSubmitBtn">${isEdit ? 'Save Changes 🚀' : 'Add Item 🚀'}</button>
          </div>
        </form>
      </div>
    </div>`;

  document.body.insertAdjacentHTML('beforeend', modalHtml);

  const modal = document.getElementById('catalogItemModal');
  const form = document.getElementById('catalogItemForm');
  const msgEl = document.getElementById('catalogModalMessage');
  const submitBtn = document.getElementById('catalogModalSubmitBtn');
  const fileInput = document.getElementById('catalogImageFile');
  const preview = document.getElementById('catalogImagePreview');
  const previewImg = document.getElementById('catalogPreviewImg');

  document.getElementById('closeCatalogModal').addEventListener('click', () => modal.remove());
  document.getElementById('cancelCatalogModal').addEventListener('click', () => modal.remove());

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) { preview.style.display = 'none'; return; }
    const reader = new FileReader();
    reader.onload = e => {
      previewImg.src = e.target.result;
      preview.style.display = 'block';
    };
    reader.readAsDataURL(file);
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    msgEl.textContent = '';
    msgEl.className = 'form-message';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving…';

    try {
      const fd = new FormData(form);
      let imageUrl = fd.get('imageUrl')?.trim() || '';

      // If a file was selected, upload it first
      const file = fileInput.files[0];
      if (file) {
        const reader = new FileReader();
        const dataUri = await new Promise((resolve, reject) => {
          reader.onload = ev => resolve(ev.target.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const uploadRes = await fetch(`${API}/owner/upload`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
          body: JSON.stringify({ data: dataUri })
        });
        const uploadData = await uploadRes.json();
        if (!uploadRes.ok) throw new Error(uploadData.error || 'Image upload failed');
        imageUrl = uploadData.url;
      }

      const payload = {
        businessId: catalogBusinessId,
        name: fd.get('name')?.trim(),
        description: fd.get('description')?.trim() || '',
        price: fd.get('price') === '' ? 0 : Number(fd.get('price')),
        category: fd.get('category')?.trim() || '',
        inStock: document.getElementById('inStockCheck').checked,
        imageUrl
      };

      let res, data;
      if (isEdit) {
        res = await fetch(`${API}/owner/catalog/${existingItem.id}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
          body: JSON.stringify(payload)
        });
      } else {
        res = await fetch(`${API}/owner/catalog`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
          body: JSON.stringify(payload)
        });
      }

      data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save item');

      modal.remove();
      await loadCatalogForBusiness(catalogBusinessId, catalogBizTitle.textContent);
      setCatalogMessage(isEdit ? 'Item updated.' : 'Item added to catalog.', 'success');
    } catch (err) {
      msgEl.textContent = err.message;
      msgEl.className = 'form-message error';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = isEdit ? 'Save Changes 🚀' : 'Add Item 🚀';
    }
  });
}
