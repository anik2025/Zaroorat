const API = '/api';

// Sections
const loginSection = document.getElementById('login-section');
const dashboardSection = document.getElementById('dashboard-section');
const registerSection = document.getElementById('register-section');
const catalogSection = document.getElementById('catalog-section');
const billingSection = document.getElementById('billing-section');
const billingContent = document.getElementById('billing-content');
const navOrders = document.getElementById('navOrders');
const ordersSection = document.getElementById('orders-section');
const ordersContent = document.getElementById('orders-content');
const ordersMessage = document.getElementById('ordersMessage');
const sidebarNav = document.getElementById('sidebar');
const navDashboard = document.getElementById('navDashboard');
const navCatalog = document.getElementById('navCatalog');
const navRegister = document.getElementById('navRegister');
const navBilling = document.getElementById('navBilling');
const navWarehouses = document.getElementById('navWarehouses');
const navInventory = document.getElementById('navInventory');
const navAppointments = document.getElementById('navAppointments');
const navCrm = document.getElementById('navCrm');
const navProfile = document.getElementById('navProfile');
const navProcurement = document.getElementById('navProcurement');
const procurementSection = document.getElementById('procurement-section');
const procurementContent = document.getElementById('procurement-content');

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
let currentSessionToken = localStorage.getItem('zaroorat_owner_token') || '';
let currentUserPhone = localStorage.getItem('zaroorat_owner_phone') || '';
let ownerBusinesses = [];
let ownerEnquiries = [];
let selectedBusinessId = localStorage.getItem('zaroorat_selected_business_id') || null;

// New sections
const inventorySection = document.getElementById('inventory-section');
const warehouseSection = document.getElementById('warehouses-section');
const warehouseList = document.getElementById('warehouseList');
const warehouseMessage = document.getElementById('warehouseMessage');
const appointmentsSection = document.getElementById('appointments-section');
const crmSection = document.getElementById('crm-section');
const profileSection = document.getElementById('profile-section');
const inventoryContent = document.getElementById('inventory-content');
const inventoryMessage = document.getElementById('inventoryMessage');
const appointmentsContent = document.getElementById('appointments-content');
const appointmentsMessage = document.getElementById('appointmentsMessage');
const crmContent = document.getElementById('crm-content');
const crmMessage = document.getElementById('crmMessage');
const profileMessage = document.getElementById('profileMessage');

// Business switcher
const businessSwitchSelect = document.getElementById('businessSwitchSelect');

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
  if (document.getElementById('categoryDropdown')) {
    categoryDropdown = new CustomDropdown({
      containerId: 'categoryDropdown', triggerId: 'categoryTrigger', valueId: 'categoryValue',
      panelId: 'categoryPanel', searchId: 'categorySearch', optionsId: 'categoryOptions',
      hiddenInputId: 'categorySelect', placeholder: 'Select category'
    });
    categoryDropdown.setItems(categoriesList.map(c => ({ value: c, label: c })));
  }

  if (document.getElementById('stateDropdown')) stateDropdown = new CustomDropdown({
    containerId: 'stateDropdown', triggerId: 'stateTrigger', valueId: 'stateValue',
    panelId: 'statePanel', searchId: 'stateSearch', optionsId: 'stateOptions',
    hiddenInputId: 'stateSelect', placeholder: 'Select State / UT'
  });

  if (document.getElementById('cityDropdown')) cityDropdown = new CustomDropdown({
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

  if (document.getElementById('areaDropdown')) areaDropdown = new CustomDropdown({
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

  // Mobile Sidebar & Account Menu Setup
  const sidebarToggle = document.getElementById('sidebarToggle');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const accountMenuWrap = document.getElementById('accountMenuWrap');
  const userMenuBtn = document.getElementById('userMenuBtn');
  const accountDropdown = document.getElementById('accountDropdown');
  const accountMenuPhone = document.getElementById('accountMenuPhone');
  const accountMenuBizCount = document.getElementById('accountMenuBizCount');
  const userAvatarInitial = document.getElementById('userAvatarInitial');
  const accountRefreshBtn = document.getElementById('accountRefreshBtn');
  const accountLogoutBtn = document.getElementById('accountLogoutBtn');

  if (sidebarToggle && sidebarNav && sidebarBackdrop) {
    const toggleSidebar = (open) => {
      const isOpen = open !== undefined ? open : !sidebarNav.classList.contains('open');
      sidebarNav.classList.toggle('open', isOpen);
      sidebarBackdrop.hidden = !isOpen;
      sidebarToggle.setAttribute('aria-expanded', String(isOpen));
    };

    sidebarToggle.addEventListener('click', () => toggleSidebar());
    sidebarBackdrop.addEventListener('click', () => toggleSidebar(false));

    // Close sidebar on item click on mobile
    sidebarNav.querySelectorAll('.sidebar-item').forEach(item => {
      item.addEventListener('click', () => {
        if (window.innerWidth <= 1024) toggleSidebar(false);
      });
    });
  }

  if (userMenuBtn && accountDropdown) {
    userMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isHidden = accountDropdown.hidden;
      accountDropdown.hidden = !isHidden;
      userMenuBtn.setAttribute('aria-expanded', String(isHidden));
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#accountMenuWrap')) {
        accountDropdown.hidden = true;
        userMenuBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  if (accountRefreshBtn) {
    accountRefreshBtn.addEventListener('click', () => {
      accountDropdown.hidden = true;
      loadDashboardData();
      if (window.BPUI) window.BPUI.showToast('Refreshing dashboard data…', 'info');
    });
  }

  if (accountLogoutBtn) {
    accountLogoutBtn.addEventListener('click', () => {
      accountDropdown.hidden = true;
      handleLogout();
    });
  }

  window.handleSessionExpired = () => {
    handleLogout();
    if (window.BPUI) window.BPUI.showToast('Session expired. Please log in again.', 'error');
  };

  const wizardForm = document.getElementById('businessWizardForm');
  if (wizardForm) {
    const phoneInput = wizardForm.querySelector('input[name="phone"]');
    const whatsappInput = wizardForm.querySelector('input[name="whatsapp"]');
    const sameAsRegistered = document.getElementById('sameAsRegistered');

    if (sameAsRegistered && phoneInput && whatsappInput) {
      sameAsRegistered.addEventListener('change', (e) => {
        whatsappInput.value = e.target.checked ? phoneInput.value : '';
      });
      phoneInput.addEventListener('input', () => {
        if (sameAsRegistered.checked) whatsappInput.value = phoneInput.value;
      });
      whatsappInput.addEventListener('input', () => { sameAsRegistered.checked = false; });
    }
  }

// Navigation handlers
  navDashboard.addEventListener('click', () => {
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navDashboard.classList.add('active');
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    warehouseSection.hidden = true;
    dashboardSection.hidden = false;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    if (localStorage.getItem('zaroorat_owner_role') !== 'owner') {
      checkAuthAndRender();
      return;
    }
    loadDashboardData();
  });

  navOrders.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navBilling.classList.remove('active');
    navInventory.classList.remove('active');
    navAppointments.classList.remove('active');
    navCrm.classList.remove('active');
    navWarehouses.classList.remove('active');
    navOrders.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    warehouseSection.hidden = true;
    ordersSection.hidden = false;
    loadOrdersSection();
  });

  navCatalog.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navOrders.classList.remove('active');
    navCatalog.classList.add('active');
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    warehouseSection.hidden = true;
    ordersSection.hidden = true;
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = false;
    loadCatalogSection();
  });

  navRegister.addEventListener('click', () => {
    navRegister.classList.add('active');
    navDashboard.classList.remove('active');
    navCatalog.classList.remove('active');
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    registerSection.hidden = false;
    dashboardSection.hidden = true;
    catalogSection.hidden = true;
    if (typeof initWizard === 'function') initWizard();
  });

  navBilling.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navInventory.classList.remove('active');
    navAppointments.classList.remove('active');
    navCrm.classList.remove('active');
    navBilling.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    warehouseSection.hidden = true;
    billingSection.hidden = false;
    loadBillingSection();
  });

  navWarehouses.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navBilling.classList.remove('active');
    navWarehouses.classList.remove('active');
    navInventory.classList.remove('active');
    navAppointments.classList.remove('active');
    navCrm.classList.remove('active');
    navWarehouses.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    warehouseSection.hidden = false;
    loadWarehousesSection();
  });

  navInventory.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navBilling.classList.remove('active');
    navAppointments.classList.remove('active');
    navCrm.classList.remove('active');
    navInventory.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    inventorySection.hidden = false;
    loadInventorySection();
  });

  navAppointments.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navBilling.classList.remove('active');
    navInventory.classList.remove('active');
    navCrm.classList.remove('active');
    navAppointments.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    inventorySection.hidden = true;
    crmSection.hidden = true;
    warehouseSection.hidden = true;
    appointmentsSection.hidden = false;
    loadAppointmentsSection();
  });

  navCrm.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navBilling.classList.remove('active');
    navInventory.classList.remove('active');
    navAppointments.classList.remove('active');
    navCrm.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    warehouseSection.hidden = true;
    crmSection.hidden = false;
    loadCrmSection();
  });

  navProcurement.addEventListener('click', () => {
    navDashboard.classList.remove('active');
    navRegister.classList.remove('active');
    navCatalog.classList.remove('active');
    navBilling.classList.remove('active');
    navOrders.classList.remove('active');
    navProfile.classList.remove('active');
    navInventory.classList.remove('active');
    navWarehouses.classList.remove('active');
    navAppointments.classList.remove('active');
    navCrm.classList.remove('active');
    navProcurement.classList.add('active');
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    ordersSection.hidden = true;
    profileSection.hidden = true;
    inventorySection.hidden = true;
    warehouseSection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    procurementSection.hidden = false;
    loadProcurementSection();
  });

  async function loadBillingSection() {
    billingContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Loading subscription plans...</div>`;
    try {
      const res = await fetch(`${API}/subscriptions/plans`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load plans');

        const plans = data.plans || [];
      if (!plans.length) {
        if (window.BPUI) window.BPUI.renderEmptyState(billingContent, { icon: '◒', title: 'No plans available', description: 'Subscription plans will appear here when enabled.' });
        return;
      }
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
      if (window.BPUI) window.BPUI.renderErrorState(billingContent, err.message, () => loadBillingSection());
      else billingContent.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load billing: ${esc(err.message)}</div>`;
    }
  }

  window.initiateSubscription = async (planId) => {
    if (window.BPUI) window.BPUI.showToast(`Razorpay subscription upgrade flow for ${planId} coming in Milestone 7`, 'info');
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
    const sbToggle = document.getElementById('sidebarToggle');
    const bizSwitcher = document.getElementById('businessSwitcher');
    const accWrap = document.getElementById('accountMenuWrap');
    if (sbToggle) sbToggle.hidden = true;
    if (bizSwitcher) bizSwitcher.hidden = true;
    if (accWrap) accWrap.hidden = true;

    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    loginSection.hidden = false;
    loginForm.reset();
    otpField.hidden = true;
    loginBtn.textContent = 'Request OTP →';
    setLoginMessage('', '');
    if (window.BPUI) window.BPUI.showToast('Logged out successfully.', 'success');
  };

  if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);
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
        currentSessionToken = '';
        currentUserPhone = '';
        localStorage.removeItem('zaroorat_owner_token');
        localStorage.removeItem('zaroorat_owner_phone');
        localStorage.removeItem('zaroorat_owner_role');
        setLoginMessage('This number is not linked to a business owner account yet. Use “Add Business” from the customer site, then verify the business phone here.', 'error');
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
  const sbToggle = document.getElementById('sidebarToggle');
  const bizSwitcher = document.getElementById('businessSwitcher');
  const accWrap = document.getElementById('accountMenuWrap');

  if (!currentSessionToken) {
    loginSection.hidden = false;
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    sidebarNav.hidden = true;
    const anonymousToggle = document.getElementById('sidebarToggle');
    const anonymousSwitcher = document.getElementById('businessSwitcher');
    const anonymousAccount = document.getElementById('accountMenuWrap');
    if (anonymousToggle) anonymousToggle.hidden = true;
    if (anonymousSwitcher) anonymousSwitcher.hidden = true;
    if (anonymousAccount) anonymousAccount.hidden = true;
    if (sbToggle) sbToggle.hidden = true;
    if (bizSwitcher) bizSwitcher.hidden = true;
    if (accWrap) accWrap.hidden = true;
    return;
  }

  const storedRole = localStorage.getItem('zaroorat_owner_role');

  // Only owner sessions may enter the owner panel. Customer sessions are never upgraded client-side.
  if (storedRole !== 'owner') {
    localStorage.removeItem('zaroorat_owner_token');
    localStorage.removeItem('zaroorat_owner_phone');
    localStorage.removeItem('zaroorat_owner_role');
    currentSessionToken = '';
    currentUserPhone = '';
    loginSection.hidden = false;
    dashboardSection.hidden = true;
    registerSection.hidden = true;
    catalogSection.hidden = true;
    billingSection.hidden = true;
    inventorySection.hidden = true;
    appointmentsSection.hidden = true;
    crmSection.hidden = true;
    sidebarNav.hidden = true;
    if (sbToggle) sbToggle.hidden = true;
    if (bizSwitcher) bizSwitcher.hidden = true;
    if (accWrap) accWrap.hidden = true;
    setLoginMessage('Please verify a business owner account to continue.', 'error');
    return;
  }

  // Verify token by loading dashboard data
  loginSection.hidden = true;
  sidebarNav.hidden = false;
  if (sbToggle) sbToggle.hidden = false;
  if (bizSwitcher) bizSwitcher.hidden = false;
  if (accWrap) accWrap.hidden = false;
  navDashboard.classList.add('active');
  dashboardSection.hidden = false;
  loadDashboardData();
}

async function loadDashboardData() {
  const sbToggle = document.getElementById('sidebarToggle');
  const bizSwitcher = document.getElementById('businessSwitcher');
  const accWrap = document.getElementById('accountMenuWrap');
  if (sbToggle) sbToggle.hidden = false;
  if (bizSwitcher) bizSwitcher.hidden = false;
  if (accWrap) accWrap.hidden = false;

  if (window.BPUI) {
    window.BPUI.renderLoading(dashboardContent, 'Loading your dashboard and businesses…');
  } else {
    dashboardContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Loading your dashboard...</div>`;
  }

  try {
    const [bizRes, enqRes, orderRes] = await Promise.all([
      fetch(`${API}/owner/businesses`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } }),
      fetch(`${API}/owner/enquiries`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } }),
      fetch(`${API}/owner/orders`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } })
    ]);

    if (bizRes.status === 401 || enqRes.status === 401 || orderRes.status === 401) {
      // Session expired or invalid
      if (typeof window.handleSessionExpired === 'function') {
        window.handleSessionExpired();
      } else {
        localStorage.removeItem('zaroorat_owner_token');
        localStorage.removeItem('zaroorat_owner_phone');
        currentSessionToken = '';
        currentUserPhone = '';
        loginSection.hidden = false;
        dashboardSection.hidden = true;
        registerSection.hidden = true;
        sidebarNav.hidden = true;
        if (sbToggle) sbToggle.hidden = true;
        if (bizSwitcher) bizSwitcher.hidden = true;
        if (accWrap) accWrap.hidden = true;
        setLoginMessage('Session expired. Please log in again.', 'error');
      }
      return;
    }

    const bizData = await bizRes.json();
    const enqData = await enqRes.json();
    const orderData = await orderRes.json();

    ownerBusinesses = bizData.businesses || [];
    ownerEnquiries = enqData.enquiries || [];
    ownerOrders = orderData.orders || [];

    // Update account menu info
    const phoneEl = document.getElementById('accountMenuPhone');
    const bizCountEl = document.getElementById('accountMenuBizCount');
    const avatarEl = document.getElementById('userAvatarInitial');
    if (phoneEl) phoneEl.textContent = `+91 ${currentUserPhone || '9876543210'}`;
    if (bizCountEl) bizCountEl.textContent = `${ownerBusinesses.length} Registered Business${ownerBusinesses.length === 1 ? '' : 'es'}`;
    if (avatarEl && currentUserPhone) avatarEl.textContent = currentUserPhone.slice(-1);

    renderBusinessSwitcher();
    renderDashboard();
  } catch (err) {
    if (window.BPUI) {
      window.BPUI.renderErrorState(dashboardContent, err.message, () => loadDashboardData());
    } else {
      dashboardContent.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load dashboard data: ${esc(err.message)}</div>`;
    }
  }
}

function renderBusinessSwitcher() {
  if (!businessSwitchSelect) return;
  businessSwitchSelect.innerHTML = '<option value="">Select business</option>' +
    ownerBusinesses.map(b => `<option value="${esc(b.id)}">${esc(b.name)} (${esc(b.category)})</option>`).join('');
  // Restore selection if still valid, otherwise select first
  if (selectedBusinessId && ownerBusinesses.some(b => b.id === selectedBusinessId)) {
    businessSwitchSelect.value = selectedBusinessId;
  } else if (ownerBusinesses.length > 0) {
    businessSwitchSelect.value = ownerBusinesses[0].id;
    selectedBusinessId = ownerBusinesses[0].id;
    localStorage.setItem('zaroorat_selected_business_id', selectedBusinessId);
  }

  const hasBusinesses = ownerBusinesses.length > 0;
  businessSwitchSelect.disabled = !hasBusinesses;
}

if (businessSwitchSelect) businessSwitchSelect.addEventListener('change', () => {
  selectedBusinessId = businessSwitchSelect.value || null;
  localStorage.setItem('zaroorat_selected_business_id', selectedBusinessId || '');
  renderDashboard();
  // Refresh the visible business-scoped module without a full-page reload.
  if (!dashboardSection.hidden) return;
  if (!catalogSection.hidden) loadCatalogSection();
  else if (!inventorySection.hidden) loadInventorySection();
  else if (!appointmentsSection.hidden) loadAppointmentsSection();
  else if (!crmSection.hidden) loadCrmSection();
});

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
    if (window.BPUI) window.BPUI.showToast(`Could not update order: ${err.message}`, 'error');
    loadDashboardData();
  }
}

function renderDashboard() {
  const bizId = selectedBusinessId;
  const biz = ownerBusinesses.find(b => b.id === bizId);
  const bizOrders = bizId ? ownerOrders.filter(o => o.businessId === bizId) : ownerOrders;
  const bizEnquiries = bizId ? ownerEnquiries.filter(e => e.businessId === bizId) : ownerEnquiries;

  const totalBiz = ownerBusinesses.length;
  const approvedBiz = ownerBusinesses.filter(b => b.status === 'approved').length;
  const pendingBiz = ownerBusinesses.filter(b => b.status === 'pending').length;
  const totalEnq = bizEnquiries.length;
  const newEnq = bizEnquiries.filter(e => e.status === 'new').length;
  const totalOrders = bizOrders.length;
  const pendingOrders = bizOrders.filter(o => o.status === 'pending').length;
  const activeProducts = biz ? Number(biz.catalogCount || biz.productCount || 0) : 0;
  const pendingActions = pendingOrders + newEnq + ownerBusinesses.filter(b => b.status === 'rejected').length;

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
          <span class="metric-label">Pending Actions</span>
          <div class="metric-icon">⚡</div>
        </div>
        <div class="metric-value">${pendingActions}</div>
        <div class="metric-subtitle">${pendingOrders} orders · ${newEnq} new enquiries</div>
      </div>
      <div class="metric-card">
        <div class="metric-header">
          <span class="metric-label">Active Business</span>
          <div class="metric-icon">🏢</div>
        </div>
        <div class="metric-value metric-value-name">${biz ? esc(biz.name) : '—'}</div>
        <div class="metric-subtitle">${biz ? esc(biz.category) : 'Select from switcher'}${biz && activeProducts ? ` · ${activeProducts} products` : ''}</div>
      </div>
    </div>

    <div style="text-align:center;padding:var(--bp-space-8);color:var(--bp-text-muted);">
      ${biz ? `<p style="font-weight:600;">Viewing: ${esc(biz.name)} — ${esc(biz.area)}, ${esc(biz.city)}, ${esc(biz.state)}</p>` : '<p>Use the business switcher at the top to view a specific business.</p>'}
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
        ${bizOrders.length === 0 ? `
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
                ${bizOrders.map(o => {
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
        ${bizEnquiries.length === 0 ? `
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
                ${bizEnquiries.map(e => {
                  const b = ownerBusinesses.find(b => b.id === e.businessId);
                  let badgeClass = 'badge badge-info';
                  if (e.status === 'contacted') badgeClass = 'badge badge-warning';
                  else if (e.status === 'closed') badgeClass = 'badge badge-success';
                  return `
                    <tr>
                      <td>
                        <div style="font-weight:700;color:var(--bp-text-main);">${esc(e.customerName)}</div>
                        <a href="tel:${esc(e.customerPhone)}" style="color:var(--bp-primary);font-size:var(--bp-text-xs);text-decoration:none;">📞 +91 ${esc(e.customerPhone)}</a>
                      </td>
                      <td style="color:var(--bp-text-secondary);">${esc(b ? b.name : 'Unknown Business')}</td>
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
    if (window.BPUI) window.BPUI.showToast(`Could not update enquiry: ${err.message}`, 'error');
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
let catalogPage = 1;
let catalogPageSize = 12;
let catalogFilters = { search: '', type: 'all', category: 'all' };
let catalogCategories = [];

const catalogBizSelect = document.getElementById('catalogBizSelect');
const catalogContent = document.getElementById('catalog-content');
const catalogBizTitle = document.getElementById('catalogBizTitle');
const catalogItemsGrid = document.getElementById('catalog-items-grid');
const catalogMessage = document.getElementById('catalogMessage');
const addCatalogItemBtn = document.getElementById('addCatalogItemBtn');
const catalogSearchInput = document.getElementById('catalogSearchInput');
const catalogTypeFilter = document.getElementById('catalogTypeFilter');
const catalogCategoryFilter = document.getElementById('catalogCategoryFilter');
const catalogResultCount = document.getElementById('catalogResultCount');
const catalogPagination = document.getElementById('catalogPagination');

function setCatalogMessage(text, type) {
  catalogMessage.textContent = text;
  catalogMessage.className = `form-message ${type}`;
}

async function loadCatalogSection() {
  const approved = ownerBusinesses.filter(b => b.status === 'approved');
  catalogBizSelect.innerHTML = '<option value="">— choose a business —</option>' +
    approved.map(b => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('');
  catalogContent.hidden = true;
  setCatalogMessage('', '');

  await loadCatalogCategories();
  if (approved.length === 1) {
    catalogBizSelect.value = approved[0].id;
    loadCatalogForBusiness(approved[0].id, approved[0].name);
  } else if (catalogBusinessId && approved.find(b => b.id === catalogBusinessId)) {
    catalogBizSelect.value = catalogBusinessId;
    const biz = approved.find(b => b.id === catalogBusinessId);
    loadCatalogForBusiness(catalogBusinessId, biz.name);
  }
}

async function loadCatalogCategories() {
  try {
    const res = await fetch(`${API}/categories`, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to load categories');
    const data = await res.json();
    const cats = (data.categories || []).filter(c => c.group !== 'property' && c.id !== 'jobs');
    catalogCategories = cats;
    catalogCategoryFilter.innerHTML = '<option value="all">All Categories</option>' +
      cats.map(c => `<option value="${esc(c.name)}">${esc(c.name)}</option>`).join('');
  } catch (err) {
    console.warn('Could not load catalog categories', err);
  }
}

catalogBizSelect.addEventListener('change', () => {
  const id = catalogBizSelect.value;
  if (!id) { catalogContent.hidden = true; return; }
  const biz = ownerBusinesses.find(b => b.id === id);
  loadCatalogForBusiness(id, biz ? biz.name : id);
});

if (catalogSearchInput) catalogSearchInput.addEventListener('input', () => {
  catalogFilters.search = catalogSearchInput.value.trim();
  catalogPage = 1;
  renderCatalogItems();
});
if (catalogTypeFilter) catalogTypeFilter.addEventListener('change', () => {
  catalogFilters.type = catalogTypeFilter.value;
  catalogPage = 1;
  renderCatalogItems();
});
if (catalogCategoryFilter) catalogCategoryFilter.addEventListener('change', () => {
  catalogFilters.category = catalogCategoryFilter.value;
  catalogPage = 1;
  renderCatalogItems();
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

async function loadCatalogForBusiness(bizId, bizName) {
  catalogBusinessId = bizId;
  catalogBizTitle.textContent = bizName || bizId;
  catalogContent.hidden = false;
  catalogPage = 1;
  catalogFilters = { search: '', type: 'all', category: 'all' };
  if (catalogSearchInput) catalogSearchInput.value = '';
  if (catalogTypeFilter) catalogTypeFilter.value = 'all';
  if (catalogCategoryFilter) catalogCategoryFilter.value = 'all';
  catalogItemsGrid.innerHTML = `<div style="grid-column:1/-1;padding:40px;text-align:center;color:var(--bp-text-muted);">Loading catalog…</div>`;
  setCatalogMessage('', '');
  if (catalogResultCount) catalogResultCount.textContent = '';
  if (catalogPagination) catalogPagination.innerHTML = '';
  try {
    const res = await fetch(`${API}/owner/catalog?businessId=${encodeURIComponent(bizId)}`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${currentSessionToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load catalog');
    catalogItems = (data.items || []).filter(item => item && !item.deleted);
    renderCatalogItems();
  } catch (err) {
    catalogItemsGrid.innerHTML = '';
    setCatalogMessage('Failed to load catalog: ' + err.message, 'error');
  }
}

function renderCatalogItems() {
  const filtered = catalogItems.filter(item => {
    const q = catalogFilters.search.toLowerCase();
    const matchesSearch = !q || (item.name || '').toLowerCase().includes(q) || (item.description || '').toLowerCase().includes(q) || (item.sku || '').toLowerCase().includes(q);
    const matchesType = catalogFilters.type === 'all' || item.type === catalogFilters.type;
    const matchesCategory = catalogFilters.category === 'all' || item.category === catalogFilters.category;
    return matchesSearch && matchesType && matchesCategory;
  });

  if (catalogResultCount) {
    catalogResultCount.textContent = `${filtered.length} item${filtered.length !== 1 ? 's' : ''}`;
  }

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filtered.length / catalogPageSize));
  if (catalogPage > totalPages) catalogPage = totalPages;
  const start = (catalogPage - 1) * catalogPageSize;
  const pageItems = filtered.slice(start, start + catalogPageSize);

  renderPagination(totalPages);

  if (pageItems.length === 0) {
    catalogItemsGrid.innerHTML = `<div style="grid-column:1/-1;padding:40px;text-align:center;">
        <span style="font-size:40px;display:block;margin-bottom:12px;">📦</span>
        <p style="color:var(--bp-text-muted);font-size:var(--bp-text-sm);">No catalog items match your filters.</p>
      </div>`;
    return;
  }
  catalogItemsGrid.innerHTML = pageItems.map(item => {
    const stockBg = item.inStock ? 'var(--bp-success-light)' : 'var(--bp-danger-light)';
    const stockColor = item.inStock ? 'var(--bp-success-hover)' : 'var(--bp-danger-hover)';
    const stockLabel = item.inStock ? 'In Stock' : 'Out of Stock';
    const typeBadge = item.type === 'service' ? `<span class="badge badge-info" style="font-size:var(--bp-text-xs);padding:2px 8px;">Service</span>` : `<span class="badge badge-success" style="font-size:var(--bp-text-xs);padding:2px 8px;">Goods</span>`;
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
            ${typeBadge}
          </div>
          ${item.category ? `<p style="margin:0;font-size:var(--bp-text-xs);color:var(--bp-primary);font-weight:600;">${esc(item.category)}</p>` : ''}
          ${item.sku ? `<p style="margin:0;font-size:var(--bp-text-xs);color:var(--bp-text-muted);">SKU: ${esc(item.sku)}</p>` : ''}
          ${item.description ? `<p style="margin:0;font-size:var(--bp-text-sm);color:var(--bp-text-secondary);line-height:1.4;">${esc(item.description)}</p>` : ''}
          <p style="margin:0;font-size:var(--bp-text-xl);font-weight:800;color:var(--bp-text-main);">${item.price > 0 ? `₹${item.price}` : 'Free'}</p>
          <span class="badge ${item.inStock ? 'badge-success' : 'badge-danger'}" style="font-size:var(--bp-text-xs);padding:2px 8px;align-self:flex-start;">${stockLabel}</span>
          <div style="display:flex;gap:var(--bp-space-2);margin-top:auto;">
            <button class="btn-primary btn-sm catalog-view-btn" data-id="${esc(item.id)}" style="flex:1;padding:var(--bp-space-2) var(--bp-space-3);font-size:var(--bp-text-xs);">View</button>
            <button class="btn-primary btn-sm catalog-edit-btn" data-id="${esc(item.id)}" style="flex:1;padding:var(--bp-space-2) var(--bp-space-3);font-size:var(--bp-text-xs);">Edit</button>
            <button class="btn-danger btn-sm catalog-delete-btn" data-id="${esc(item.id)}" style="flex:1;padding:var(--bp-space-2) var(--bp-space-3);font-size:var(--bp-text-xs);">Archive</button>
          </div>
        </div>
      </div>`;
  }).join('');
}

function renderPagination(totalPages) {
  if (!catalogPagination) return;
  if (totalPages <= 1) { catalogPagination.innerHTML = ''; return; }
  const p = catalogPage;
  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= p - 2 && i <= p + 2)) pages.push(i);
    else if (i === p - 3 || i === p + 3) pages.push('...');
  }
  // dedupe while preserving order
  const seen = new Set();
  const clean = pages.filter(x => { if (seen.has(x)) return false; seen.add(x); return true; });
  catalogPagination.innerHTML = clean.map(x => {
    if (x === '...') return `<span style="padding:6px 10px;color:var(--bp-text-muted);font-size:var(--bp-text-sm);">…</span>`;
    const active = x === p ? 'background:var(--bp-primary);color:#fff;' : '';
    return `<button class="catalog-page-btn" data-page="${x}" style="padding:6px 12px;border:1px solid var(--bp-border);background:${active};color:${p == x ? '#fff' : 'var(--bp-text-main)'};border-radius:var(--bp-radius-md);cursor:pointer;font-size:var(--bp-text-sm);">${x}</button>`;
  }).join('');
  catalogPagination.querySelectorAll('.catalog-page-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      catalogPage = Number(btn.dataset.page);
      renderCatalogItems();
    });
  });
}

addCatalogItemBtn.addEventListener('click', () => openCatalogItemModal(null));

catalogItemsGrid.addEventListener('click', e => {
  const viewBtn = e.target.closest('.catalog-view-btn');
  const editBtn = e.target.closest('.catalog-edit-btn');
  const deleteBtn = e.target.closest('.catalog-delete-btn');
  if (viewBtn) {
    const item = catalogItems.find(i => i.id === viewBtn.dataset.id);
    if (item) openCatalogItemDetail(item);
  } else if (editBtn) {
    const item = catalogItems.find(i => i.id === editBtn.dataset.id);
    if (item) openCatalogItemModal(item);
  } else if (deleteBtn) {
    const item = catalogItems.find(i => i.id === deleteBtn.dataset.id);
    if (item) confirmArchiveCatalogItem(item);
  }
});

async function confirmArchiveCatalogItem(item) {
  if (!item) return;
  if (!confirm(`Archive "${item.name}" from your catalog?`)) return;
  try {
    const res = await fetch(`${API}/owner/catalog/${item.id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { Authorization: `Bearer ${currentSessionToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to archive item');
    catalogItems = catalogItems.filter(i => i.id !== item.id);
    renderCatalogItems();
    setCatalogMessage('Item archived.', 'success');
  } catch (err) {
    setCatalogMessage('Archive failed: ' + err.message, 'error');
  }
}

function openCatalogItemModal(existingItem) {
  const isEdit = !!existingItem;
  const title = isEdit ? 'Edit Catalog Item' : 'Add Catalog Item';

  const modalHtml = `
    <div id="catalogItemModal" style="position:fixed;inset:0;background:rgba(9,13,26,0.88);backdrop-filter:blur(8px);z-index:999;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;">
      <div class="form-card" style="width:100%;max-width:720px;position:relative;max-height:90vh;overflow-y:auto;">
        <div class="form-heading">
          <div>
            <span class="eyebrow">${isEdit ? 'EDIT ITEM' : 'NEW ITEM'}</span>
            <h2>${title}</h2>
          </div>
          <button type="button" id="closeCatalogModal" style="background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;">✕</button>
        </div>
        <form id="catalogItemForm" style="display:flex;flex-direction:column;gap:16px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <label class="input-label">Item Type *
              <select name="type" id="catalogItemTypeSelect" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
                <option value="goods" ${existingItem?.type === 'service' ? '' : 'selected'}>Goods / Product</option>
                <option value="service" ${existingItem?.type === 'service' ? 'selected' : ''}>Service</option>
              </select>
            </label>
            <label class="input-label">Category *
              <select name="category" id="catalogCategorySelect" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
                <option value="">— Select Category —</option>
                ${catalogCategories.map(c => `<option value="${esc(c.name)}" ${existingItem?.category === c.name ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
              </select>
            </label>
          </div>

          <label class="input-label">Item Name *
            <input name="name" required maxlength="150" value="${esc(existingItem?.name || '')}" placeholder="e.g. Organic Basmati Rice or Consulting">
          </label>
          <label class="input-label">Description
            <textarea name="description" rows="2" maxlength="500" placeholder="Short description…">${esc(existingItem?.description || '')}</textarea>
          </label>

          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;">
            <label class="input-label">Retail Price (₹) *
              <input name="price" type="number" min="0" step="0.01" value="${existingItem?.price ?? ''}" placeholder="0">
            </label>
            <label class="input-label">Wholesale Price (₹)
              <input name="wholesalePrice" type="number" min="0" step="0.01" value="${existingItem?.wholesalePrice ?? ''}" placeholder="0">
            </label>
            <label class="input-label">Tax Slab (%)
              <select name="taxPercent" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
                ${[0, 5, 12, 18, 28].map(s => `<option value="${s}" ${existingItem?.taxPercent === s ? 'selected' : ''}>${s}%</option>`).join('')}
              </select>
            </label>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <label class="input-label">SKU
              <input name="sku" maxlength="64" value="${esc(existingItem?.sku || '')}" placeholder="e.g. RICE-5KG">
            </label>
            <label class="input-label">Barcode / EAN
              <input name="barcode" maxlength="64" value="${esc(existingItem?.barcode || '')}" placeholder="e.g. 8901234567890">
            </label>
          </div>

          <!-- Dynamic Category Attributes Container -->
          <div id="dynamicAttributesContainer" style="background:var(--bp-bg-elevated);padding:14px;border-radius:var(--bp-radius-md);border:1px solid var(--bp-border);">
            <h4 style="margin:0 0 10px 0;font-size:var(--bp-text-sm);color:var(--bp-primary);">Category Attributes</h4>
            <div id="attributesFieldsGrid" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;"></div>
          </div>

          <!-- Service specific fields container -->
          <div id="serviceFieldsContainer" style="display:${existingItem?.type === 'service' ? 'block' : 'none'};background:var(--bp-bg-elevated);padding:14px;border-radius:var(--bp-radius-md);border:1px solid var(--bp-border);">
            <h4 style="margin:0 0 10px 0;font-size:var(--bp-text-sm);color:var(--bp-primary);">Service Configuration</h4>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
              <label class="input-label">Duration (Minutes)
                <input name="durationMinutes" type="number" min="0" max="1440" value="${existingItem?.serviceConfig?.durationMinutes ?? 30}">
              </label>
              <label class="input-label">Service Location Type
                <select name="locationType" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
                  <option value="on_site" ${existingItem?.serviceConfig?.locationType === 'doorstep' ? '' : 'selected'}>On-Site (At Shop)</option>
                  <option value="doorstep" ${existingItem?.serviceConfig?.locationType === 'doorstep' ? 'selected' : ''}>Doorstep (At Customer)</option>
                </select>
              </label>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <label class="input-label">Rate Type
                <select name="rateType" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
                  <option value="fixed" ${existingItem?.serviceConfig?.rateType === 'hourly' ? '' : 'selected'}>Fixed Price</option>
                  <option value="hourly" ${existingItem?.serviceConfig?.rateType === 'hourly' ? 'selected' : ''}>Hourly Rate</option>
                  <option value="per_session" ${existingItem?.serviceConfig?.rateType === 'per_session' ? 'selected' : ''}>Per Session</option>
                  <option value="monthly" ${existingItem?.serviceConfig?.rateType === 'monthly' ? 'selected' : ''}>Monthly Subscription</option>
                  <option value="on_request" ${existingItem?.serviceConfig?.rateType === 'on_request' ? 'selected' : ''}>On Request / Quote</option>
                </select>
              </label>
              <label class="input-label">Service Areas (comma-separated)
                <input name="serviceAreas" value="${esc(Array.isArray(existingItem?.serviceConfig?.serviceAreas) ? existingItem.serviceConfig.serviceAreas.join(', ') : (existingItem?.serviceConfig?.serviceAreas || ''))}" placeholder="e.g. Talwandi, Vigyan Nagar">
              </label>
            </div>
          </div>

          <!-- Product Variants Editor Container -->
          <div id="variantsContainer" style="display:${existingItem?.type === 'service' ? 'none' : 'block'};background:var(--bp-bg-elevated);padding:14px;border-radius:var(--bp-radius-md);border:1px solid var(--bp-border);">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <h4 style="margin:0;font-size:var(--bp-text-sm);color:var(--bp-primary);">Product Variants (Optional, Max 50)</h4>
              <button type="button" id="addVariantRowBtn" class="btn-ghost btn-sm">+ Add Variant</button>
            </div>
            <div id="variantRowsList" style="display:flex;flex-direction:column;gap:10px;"></div>
          </div>

          <label class="input-label" style="display:flex;align-items:center;gap:10px;flex-direction:row;">
            <input type="checkbox" name="inStock" id="inStockCheck" ${existingItem === null || existingItem?.inStock !== false ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--violet);">
            <span>In Stock / Available</span>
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
  const typeSelect = document.getElementById('catalogItemTypeSelect');
  const serviceFields = document.getElementById('serviceFieldsContainer');
  const variantsContainer = document.getElementById('variantsContainer');
  const categorySelect = document.getElementById('catalogCategorySelect');
  const attrGrid = document.getElementById('attributesFieldsGrid');
  const variantRowsList = document.getElementById('variantRowsList');
  const addVariantBtn = document.getElementById('addVariantRowBtn');

  // Existing attributes and variants state
  let currentAttributes = existingItem?.attributes || {};
  let currentVariants = existingItem?.variants || [];

  function renderAttributesForCategory(catName) {
    const cat = catalogCategories.find(c => c.name === catName);
    if (!cat || !cat.attributes || cat.attributes.length === 0) {
      attrGrid.innerHTML = `<p style="grid-column:1/-1;margin:0;font-size:var(--bp-text-xs);color:var(--bp-text-muted);">No specific attributes defined for this category.</p>`;
      return;
    }
    attrGrid.innerHTML = cat.attributes.map(attr => {
      const val = currentAttributes[attr.name] ?? '';
      if (attr.type === 'select') {
        return `<label class="input-label">${esc(attr.label)} ${attr.required ? '*' : ''}
          <select name="attr_${attr.name}" ${attr.required ? 'required' : ''} style="width:100%;padding:8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
            <option value="">— Select —</option>
            ${(attr.options || []).map(opt => `<option value="${esc(opt)}" ${val === opt ? 'selected' : ''}>${esc(opt)}</option>`).join('')}
          </select>
        </label>`;
      } else if (attr.type === 'checkbox') {
        return `<label class="input-label" style="display:flex;align-items:center;gap:8px;flex-direction:row;grid-column:1/-1;">
          <input type="checkbox" name="attr_${attr.name}" ${val === true || val === 'true' ? 'checked' : ''} style="width:16px;height:16px;">
          <span>${esc(attr.label)}</span>
        </label>`;
      } else if (attr.type === 'number') {
        return `<label class="input-label">${esc(attr.label)} ${attr.required ? '*' : ''}
          <input type="number" name="attr_${attr.name}" value="${esc(val)}" placeholder="${esc(attr.placeholder || '')}" ${attr.required ? 'required' : ''} style="width:100%;padding:8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
        </label>`;
      } else {
        return `<label class="input-label">${esc(attr.label)} ${attr.required ? '*' : ''}
          <input type="text" name="attr_${attr.name}" value="${esc(val)}" placeholder="${esc(attr.placeholder || '')}" ${attr.required ? 'required' : ''} style="width:100%;padding:8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
        </label>`;
      }
    }).join('');
  }

  function renderVariantRows() {
    if (currentVariants.length === 0) {
      variantRowsList.innerHTML = `<p style="margin:0;font-size:var(--bp-text-xs);color:var(--bp-text-muted);">No variants added. Click "+ Add Variant" to add sized/colored options.</p>`;
      return;
    }
    variantRowsList.innerHTML = currentVariants.map((v, idx) => `
      <div class="variant-row" data-index="${idx}" style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr auto;gap:8px;align-items:center;background:var(--bp-bg-card);padding:8px;border-radius:var(--bp-radius-sm);border:1px solid var(--bp-border);">
        <input type="text" class="var-name" value="${esc(v.name || '')}" placeholder="Variant name *" required style="padding:6px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-sm);color:var(--bp-text-main);font-size:12px;">
        <input type="text" class="var-sku" value="${esc(v.sku || '')}" placeholder="SKU" style="padding:6px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-sm);color:var(--bp-text-main);font-size:12px;">
        <input type="number" class="var-price" value="${v.price ?? ''}" placeholder="Price" min="0" step="0.01" style="padding:6px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-sm);color:var(--bp-text-main);font-size:12px;">
        <input type="number" class="var-stock" value="${v.stockQuantity ?? 0}" placeholder="Stock" min="0" style="padding:6px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-sm);color:var(--bp-text-main);font-size:12px;">
        <button type="button" class="btn-danger btn-sm remove-var-btn" data-index="${idx}" style="padding:6px 10px;font-size:12px;">✕</button>
      </div>
    `).join('');

    variantRowsList.querySelectorAll('.remove-var-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const i = Number(btn.dataset.index);
        collectVariantRowsFromDOM();
        currentVariants.splice(i, 1);
        renderVariantRows();
      });
    });
  }

  function collectVariantRowsFromDOM() {
    const rows = variantRowsList.querySelectorAll('.variant-row');
    const updated = [];
    rows.forEach(row => {
      const name = row.querySelector('.var-name').value.trim();
      const sku = row.querySelector('.var-sku').value.trim();
      const price = row.querySelector('.var-price').value === '' ? 0 : Number(row.querySelector('.var-price').value);
      const stockQuantity = row.querySelector('.var-stock').value === '' ? 0 : Number(row.querySelector('.var-stock').value);
      if (name) {
        updated.push({
          id: currentVariants[updated.length]?.id || crypto.randomUUID(),
          name, sku, price, stockQuantity, attributes: {}
        });
      }
    });
    currentVariants = updated;
  }

  addVariantBtn.addEventListener('click', () => {
    collectVariantRowsFromDOM();
    if (currentVariants.length >= 50) {
      alert('Maximum 50 variants allowed per item.');
      return;
    }
    currentVariants.push({ id: crypto.randomUUID(), name: '', sku: '', price: 0, stockQuantity: 10, attributes: {} });
    renderVariantRows();
  });

  categorySelect.addEventListener('change', () => {
    renderAttributesForCategory(categorySelect.value);
  });

  typeSelect.addEventListener('change', () => {
    const isService = typeSelect.value === 'service';
    serviceFields.style.display = isService ? 'block' : 'none';
    variantsContainer.style.display = isService ? 'none' : 'block';
  });

  // Initial render
  renderAttributesForCategory(categorySelect.value);
  renderVariantRows();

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
      collectVariantRowsFromDOM();
      const fd = new FormData(form);
      let imageUrl = fd.get('imageUrl')?.trim() || '';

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

      // Collect dynamic attributes
      const attributes = {};
      const cat = catalogCategories.find(c => c.name === categorySelect.value);
      if (cat && cat.attributes) {
        cat.attributes.forEach(attr => {
          const el = form.elements[`attr_${attr.name}`];
          if (el) {
            if (attr.type === 'checkbox') {
              attributes[attr.name] = el.checked;
            } else if (el.value.trim() !== '') {
              attributes[attr.name] = el.value.trim();
            }
          }
        });
      }

      const itemType = fd.get('type');
      const payload = {
        businessId: catalogBusinessId,
        type: itemType,
        name: fd.get('name')?.trim(),
        description: fd.get('description')?.trim() || '',
        price: fd.get('price') === '' ? 0 : Number(fd.get('price')),
        wholesalePrice: fd.get('wholesalePrice') === '' ? 0 : Number(fd.get('wholesalePrice')),
        taxPercent: Number(fd.get('taxPercent') || 0),
        sku: fd.get('sku')?.trim() || '',
        barcode: fd.get('barcode')?.trim() || '',
        category: fd.get('category')?.trim() || '',
        inStock: document.getElementById('inStockCheck').checked,
        imageUrl,
        attributes,
        variants: itemType === 'goods' ? currentVariants : [],
        serviceConfig: itemType === 'service' ? {
          durationMinutes: Number(fd.get('durationMinutes') || 30),
          locationType: fd.get('locationType') || 'on_site',
          rateType: fd.get('rateType') || 'fixed',
          serviceAreas: fd.get('serviceAreas') || '',
          bookingEnabled: true
        } : undefined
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
      setCatalogMessage(isEdit ? 'Item updated successfully.' : 'Item added to catalog successfully.', 'success');
      if (window.BPUI) window.BPUI.showToast(isEdit ? 'Catalog item updated' : 'Catalog item added', 'success');
    } catch (err) {
      msgEl.textContent = err.message;
      msgEl.className = 'form-message error';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = isEdit ? 'Save Changes 🚀' : 'Add Item 🚀';
    }
  });
}


function openCatalogItemDetail(item) {
  const modalHtml = `
    <div id="catalogDetailModal" style="position:fixed;inset:0;background:rgba(9,13,26,0.88);backdrop-filter:blur(8px);z-index:999;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;">
      <div class="form-card" style="width:100%;max-width:540px;position:relative;">
        <div class="form-heading">
          <div>
            <span class="eyebrow">ITEM DETAILS</span>
            <h2>${esc(item.name)}</h2>
          </div>
          <button type="button" id="closeDetailModal" style="background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;">✕</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px;margin-top:10px;">
          ${item.imageUrl ? `<img src="${esc(item.imageUrl)}" alt="${esc(item.name)}" style="max-height:180px;object-fit:cover;border-radius:var(--bp-radius-md);">` : ''}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;background:var(--bp-bg-elevated);padding:12px;border-radius:var(--bp-radius-md);">
            <div><strong>Type:</strong> ${item.type === 'service' ? 'Service' : 'Goods / Product'}</div>
            <div><strong>Category:</strong> ${esc(item.category || '—')}</div>
            <div><strong>Price:</strong> ₹${item.price}</div>
            <div><strong>Wholesale:</strong> ₹${item.wholesalePrice || 0}</div>
            <div><strong>SKU:</strong> ${esc(item.sku || '—')}</div>
            <div><strong>Barcode:</strong> ${esc(item.barcode || '—')}</div>
            <div><strong>Tax Slab:</strong> ${item.taxPercent || 0}%</div>
            <div><strong>Stock Status:</strong> ${item.inStock ? 'In Stock' : 'Out of Stock'}</div>
          </div>
          ${item.description ? `<div><strong>Description:</strong><p style="margin:4px 0 0;color:var(--bp-text-secondary);">${esc(item.description)}</p></div>` : ''}
          ${item.type === 'service' && item.serviceConfig ? `<div style="background:var(--bp-bg-elevated);padding:12px;border-radius:var(--bp-radius-md);"><strong>Service Config:</strong><br>Duration: ${item.serviceConfig.durationMinutes} mins | Location: ${item.serviceConfig.locationType}</div>` : ''}
          <div style="display:flex;justify-content:flex-end;margin-top:10px;">
            <button type="button" id="closeDetailBtn" class="btn-primary btn-sm">Close</button>
          </div>
        </div>
      </div>
    </div>`;
  document.body.insertAdjacentHTML('beforeend', modalHtml);
  const modal = document.getElementById('catalogDetailModal');
  const closeModal = () => modal.remove();
  document.getElementById('closeDetailModal').addEventListener('click', closeModal);
  document.getElementById('closeDetailBtn').addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
}


// ─── Inventory & Stock Movement ───────────────────────────────────────────────

async function loadInventorySection() {
  const bizId = selectedBusinessId;
  if (!bizId) {
    inventoryContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Select a business from the top switcher.</div>`;
    return;
  }
  inventoryContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Loading inventory…</div>`;
  try {
    const [balRes, movRes] = await Promise.all([
      fetch(`${API}/owner/businesses/${bizId}/inventory`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } }),
      fetch(`${API}/owner/businesses/${bizId}/inventory/movements`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } })
    ]);
    if (!balRes.ok) throw new Error('Failed to load inventory');
    if (!movRes.ok) throw new Error('Failed to load movements');
    const balData = await balRes.json();
    const movData = await movRes.json();
    renderInventorySection(bizId, balData.balances || [], movData.movements || []);
  } catch (err) {
    inventoryContent.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load inventory: ${esc(err.message)}</div>`;
  }
}

function renderInventorySection(bizId, balances, movements) {
  const totalOnHand = balances.reduce((s, b) => s + Number(b.onHand || 0), 0);
  const lowStock = balances.filter(b => Number(b.available || 0) <= Number(b.reorderPoint || 5));
  inventoryContent.innerHTML = `
    <div class="metric-grid" style="margin-bottom:var(--bp-space-8);">
      <div class="metric-card">
        <div class="metric-header"><span class="metric-label">Total On Hand</span><div class="metric-icon">📦</div></div>
        <div class="metric-value">${totalOnHand}</div>
        <div class="metric-subtitle">Across all warehouses</div>
      </div>
      <div class="metric-card">
        <div class="metric-header"><span class="metric-label">Low Stock Alerts</span><div class="metric-icon">⚠️</div></div>
        <div class="metric-value">${lowStock.length}</div>
        <div class="metric-subtitle">Below reorder point</div>
      </div>
      <div class="metric-card">
        <div class="metric-header"><span class="metric-label">Recent Movements</span><div class="metric-icon">🔄</div></div>
        <div class="metric-value">${movements.length}</div>
        <div class="metric-subtitle">This month</div>
      </div>
    </div>

    <div class="sheet" style="margin-top:var(--bp-space-6);">
      <div class="sheet-header">
        <div class="section-meta"><span class="section-eyebrow">STOCK BALANCES</span><h2>Inventory by Warehouse</h2></div>
      </div>
      <div class="sheet-body">
        ${balances.length === 0 ? `<div class="empty-state"><div class="empty-icon">📭</div><h3>No inventory data</h3><p>Record a movement to create stock balances.</p></div>` : `
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Item / Variant</th><th>Warehouse</th><th>On Hand</th><th>Available</th><th>Min Stock</th><th>Status</th></tr>
            </thead>
            <tbody>
              ${balances.map(b => {
                const avail = Number(b.available || 0);
                const min = Number(b.reorder_point || 5);
                const status = avail === 0 ? 'Out of Stock' : (avail <= min ? 'Low Stock' : 'OK');
                const badge = status === 'OK' ? 'badge-success' : (status === 'Low Stock' ? 'badge-warning' : 'badge-danger');
                return `<tr>
                  <td>${esc(b.itemId || b.id)}<br><small style="color:var(--bp-text-muted);">Variant: ${esc(b.variantId || '-')}</small></td>
                  <td>${esc(b.warehouseId)}</td>
                  <td style="font-weight:700;color:var(--bp-text-main);">${b.onHand}</td>
                  <td>${avail}</td>
                  <td>${min}</td>
                  <td><span class="badge ${badge}">${status}</span></td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`}
      </div>
    </div>

    <div class="sheet" style="margin-top:var(--bp-space-6);">
      <div class="sheet-header"><div class="section-meta"><span class="section-eyebrow">MOVEMENTS</span><h2>Stock Movements</h2></div></div>
      <div class="sheet-body">
        ${movements.length === 0 ? `<div class="empty-state"><div class="empty-icon">📭</div><h3>No movements yet</h3><p>Use + Record Movement to log stock changes.</p></div>` : `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Date</th><th>Type</th><th>Item</th><th>Variant</th><th>Qty</th><th>Unit Cost</th><th>Notes</th></tr></thead>
            <tbody>
              ${movements.slice(0, 20).map(m => `
                <tr>
                  <td style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${new Date(m.created_at || m.createdAt).toLocaleDateString()}</td>
                  <td><span class="badge badge-info" style="font-size:var(--bp-text-xs);">${esc(m.movementType)}</span></td>
                  <td>${esc(m.itemId)}</td>
                  <td>${esc(m.variantId || '-')}</td>
                  <td>${m.quantity}</td>
                  <td>₹${Number(m.unit_cost || m.unitCost || 0).toFixed(0)}</td>
                  <td style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${esc(m.notes || '')}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
      </div>
    </div>
  `;

  // Record movement handler
  const addBtn = document.getElementById('addMovementBtn');
  addBtn.onclick = () => openMovementModal(bizId);
}

async function openMovementModal(bizId) {
  // Load warehouses and items for this business
  const [whRes, catRes] = await Promise.all([
    fetch(`${API}/owner/businesses/${bizId}/warehouses`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } }),
    fetch(`${API}/owner/catalog?businessId=${encodeURIComponent(bizId)}`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } })
  ]);
  const whData = await whRes.json();
  const catData = await catRes.json();
  const warehouses = whData.warehouses || [];
  const items = catData.items || [];

  const modalHtml = `
    <div id="movementModal" style="position:fixed;inset:0;background:rgba(9,13,26,0.88);backdrop-filter:blur(8px);z-index:999;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;">
      <div class="form-card" style="width:100%;max-width:560px;position:relative;">
        <div class="form-heading"><div><span class="eyebrow">RECORD MOVEMENT</span><h2>Stock Movement</h2></div><button type="button" id="closeMovementModal" style="background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;">✕</button></div>
        <form id="movementForm" style="display:flex;flex-direction:column;gap:14px;">
          <label class="input-label">Warehouse *
            <select name="warehouseId" required style="width:100%;padding:12px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
              <option value="">Select warehouse</option>${warehouses.map(w => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join('')}</select>
          </label>
          <label class="input-label">Item *
            <select name="itemId" required style="width:100%;padding:12px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
              <option value="">Select item</option>${items.map(i => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join('')}</select>
          </label>
          <label class="input-label">Variant ID <small>(optional)</small>
            <input name="variantId" placeholder="Variant SKU or ID" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <label class="input-label">Movement Type *
            <select name="movementType" required style="width:100%;padding:12px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
              <option value="PURCHASE">Purchase (Inbound)</option>
              <option value="SALE">Sale (Outbound)</option>
              <option value="ADJUSTMENT">Adjustment</option>
              <option value="RETURN_CUSTOMER">Customer Return</option>
              <option value="TRANSFER_OUT">Transfer Out</option>
              <option value="TRANSFER_IN">Transfer In</option>
            </select>
          </label>
          <label class="input-label">Quantity *
            <input name="quantity" type="number" min="1" required style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <label class="input-label">Unit Cost (₹)
            <input name="unitCost" type="number" min="0" step="0.01" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <label class="input-label">Notes
            <input name="notes" placeholder="Reference, PO #, etc." style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <div class="form-message" id="movementModalMessage" role="status"></div>
          <div class="form-actions" style="margin-top:4px;">
            <button type="button" id="cancelMovementModal" class="submit-btn" style="background:var(--muted);">Cancel</button>
            <button type="submit" class="submit-btn">Record Movement</button>
          </div>
        </form>
      </div>
    </div>`;

  document.body.insertAdjacentHTML('beforeend', modalHtml);
  const modal = document.getElementById('movementModal');
  const form = document.getElementById('movementForm');
  const msgEl = document.getElementById('movementModalMessage');

  document.getElementById('closeMovementModal').onclick = () => modal.remove();
  document.getElementById('cancelMovementModal').onclick = () => modal.remove();

  form.onsubmit = async (e) => {
    e.preventDefault();
    msgEl.textContent = '';
    const fd = new FormData(form);
    const payload = {
      warehouseId: fd.get('warehouseId'),
      itemId: fd.get('itemId'),
      variantId: fd.get('variantId') || '',
      movementType: fd.get('movementType'),
      quantity: Number(fd.get('quantity')),
      unitCost: Number(fd.get('unitCost') || 0),
      notes: fd.get('notes') || ''
    };
    try {
      const res = await fetch(`${API}/owner/businesses/${bizId}/inventory/movements`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to record movement');
      modal.remove();
      loadInventorySection();
      inventoryMessage.textContent = 'Stock movement recorded successfully.';
      inventoryMessage.className = 'form-message success';
    } catch (err) {
      msgEl.textContent = err.message;
      msgEl.className = 'form-message error';
    }
  };
}

// ─── Warehouses Management ────────────────────────────────────────────────────

async function loadWarehousesSection() {
  const bizId = selectedBusinessId;
  if (!bizId) {
    warehouseList.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Select a business from the top switcher.</div>`;
    return;
  }
  warehouseList.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Loading warehouses…</div>`;
  try {
    const res = await fetch(`${API}/owner/businesses/${bizId}/warehouses`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } });
    if (!res.ok) throw new Error('Failed to load warehouses');
    const data = await res.json();
    renderWarehousesSection(bizId, data.warehouses || []);
  } catch (err) {
    warehouseList.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load warehouses: ${esc(err.message)}</div>`;
  }
}

function renderWarehousesSection(bizId, warehouses) {
  warehouseList.innerHTML = `
    ${warehouses.length === 0 ? `<div class="empty-state"><div class="empty-icon">🏭</div><h3>No warehouses registered</h3><p>Add a warehouse to manage multi-location stock and transfers.</p></div>` : `
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>Name / Code</th><th>City / State</th><th>Address</th><th>Status</th><th>Default</th><th>Actions</th></tr>
        </thead>
        <tbody>
          ${warehouses.map(w => `
            <tr>
              <td><strong>${esc(w.name)}</strong><br><small style="color:var(--bp-text-muted);">Code: ${esc(w.code || '-')}</small></td>
              <td>${esc(w.city)}, ${esc(w.state)}</td>
              <td style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${esc(w.address || '-')}</td>
              <td><span class="badge ${w.isActive !== false ? 'badge-success' : 'badge-danger'}">${w.isActive !== false ? 'Active' : 'Inactive'}</span></td>
              <td>${w.isDefault ? '<span class="badge badge-info">Default</span>' : '-'}</td>
              <td>
                <button class="btn-ghost btn-xs editWarehouseBtn" data-id="${esc(w.id)}">Edit</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`}
  `;

  document.getElementById('addWarehouseBtn').onclick = () => openWarehouseModal(bizId, null);
  document.querySelectorAll('.editWarehouseBtn').forEach(btn => {
    btn.onclick = () => {
      const whId = btn.getAttribute('data-id');
      const wh = warehouses.find(w => w.id === whId);
      if (wh) openWarehouseModal(bizId, wh);
    };
  });
}

async function openWarehouseModal(bizId, warehouse) {
  const isEdit = Boolean(warehouse);
  const modalHtml = `
    <div id="warehouseModal" style="position:fixed;inset:0;background:rgba(9,13,26,0.88);backdrop-filter:blur(8px);z-index:999;display:flex;align-items:center;justify-content:center;padding:20px;overflow-y:auto;">
      <div class="form-card" style="width:100%;max-width:520px;position:relative;">
        <div class="form-heading"><div><span class="eyebrow">${isEdit ? 'EDIT WAREHOUSE' : 'NEW WAREHOUSE'}</span><h2>${isEdit ? 'Edit Warehouse' : 'Create Warehouse'}</h2></div><button type="button" id="closeWarehouseModal" style="background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;">✕</button></div>
        <form id="warehouseForm" style="display:flex;flex-direction:column;gap:14px;">
          <label class="input-label">Warehouse Name *
            <input name="name" required value="${esc(warehouse?.name || '')}" placeholder="e.g. Central Hub Kota" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <label class="input-label">Warehouse Code *
            <input name="code" required value="${esc(warehouse?.code || '')}" placeholder="e.g. WH-KOTA-01" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <label class="input-label">Address
            <input name="address" value="${esc(warehouse?.address || '')}" placeholder="Plot / Street address" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
            <label class="input-label">City
              <input name="city" value="${esc(warehouse?.city || 'Kota')}" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
            </label>
            <label class="input-label">State
              <input name="state" value="${esc(warehouse?.state || 'Rajasthan')}" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
            </label>
          </div>
          ${isEdit ? `
          <label class="input-label" style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input name="isActive" type="checkbox" ${warehouse.isActive !== false ? 'checked' : ''}> Active Warehouse
          </label>` : ''}
          <div class="form-message" id="warehouseModalMessage" role="status"></div>
          <div class="form-actions" style="margin-top:4px;">
            <button type="button" id="cancelWarehouseModal" class="submit-btn" style="background:var(--muted);">Cancel</button>
            <button type="submit" class="submit-btn">${isEdit ? 'Save Changes' : 'Create Warehouse'}</button>
          </div>
        </form>
      </div>
    </div>`;

  document.body.insertAdjacentHTML('beforeend', modalHtml);
  const modal = document.getElementById('warehouseModal');
  const form = document.getElementById('warehouseForm');
  const msgEl = document.getElementById('warehouseModalMessage');

  document.getElementById('closeWarehouseModal').onclick = () => modal.remove();
  document.getElementById('cancelWarehouseModal').onclick = () => modal.remove();

  form.onsubmit = async (e) => {
    e.preventDefault();
    msgEl.textContent = '';
    const fd = new FormData(form);
    const payload = {
      name: fd.get('name'),
      code: fd.get('code'),
      address: fd.get('address'),
      city: fd.get('city'),
      state: fd.get('state'),
      isActive: isEdit ? fd.get('isActive') === 'on' : true
    };
    try {
      const url = isEdit ? `${API}/owner/warehouses/${warehouse.id}` : `${API}/owner/businesses/${bizId}/warehouses`;
      const method = isEdit ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method, credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save warehouse');
      modal.remove();
      loadWarehousesSection();
      warehouseMessage.textContent = isEdit ? 'Warehouse updated successfully.' : 'Warehouse created successfully.';
      warehouseMessage.className = 'form-message success';
    } catch (err) {
      msgEl.textContent = err.message;
      msgEl.className = 'form-message error';
    }
  };
}

// ─── Appointments ─────────────────────────────────────────────────────────────

async function loadAppointmentsSection() {
  const bizId = selectedBusinessId;
  if (!bizId) {
    appointmentsContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Select a business from the top switcher.</div>`;
    return;
  }
  appointmentsContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Loading appointments…</div>`;
  try {
    // Load appointments via customer 360 endpoint for each customer profile; simpler: fetch staff + appointments
    const staffRes = await fetch(`${API}/owner/businesses/${bizId}/staff`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } });
    const staffData = await staffRes.json();
    const staff = staffData.staff || [];

    // Gather appointments from CRM/customer-profiles isn't direct; instead we render a booking UI + list from orders/customer_profiles
    // Here we show a booking form and a list of recent appointments stored under the business
    renderAppointmentsSection(bizId, staff);
  } catch (err) {
    appointmentsContent.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load appointments: ${esc(err.message)}</div>`;
  }
}

function renderAppointmentsSection(bizId, staff) {
  appointmentsContent.innerHTML = `
    <div class="sheet">
      <div class="sheet-header"><div class="section-meta"><span class="section-eyebrow">BOOKING</span><h2>Book New Appointment</h2></div></div>
      <div class="sheet-body">
        <form id="bookApptForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:var(--bp-space-4);">
          <label class="input-label">Customer Phone *
            <input name="customerPhone" type="tel" required placeholder="9811112222" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <label class="input-label">Staff Member
            <select name="staffId" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
              <option value="">Select staff (optional)</option>${staff.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select>
          </label>
          <label class="input-label">Service / Slot Time *
            <input name="slotTime" type="datetime-local" required style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <label class="input-label">Duration (min)
            <input name="durationMinutes" type="number" min="15" value="30" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <label class="input-label">Notes
            <input name="notes" placeholder="Consultation notes..." style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          </label>
          <div style="grid-column:1/-1;display:flex;gap:var(--bp-space-3);">
            <button type="button" id="cancelBookAppt" class="submit-btn" style="background:var(--muted);">Cancel</button>
            <button type="submit" class="btn-primary">Book Appointment</button>
          </div>
        </form>
      </div>
    </div>

    <div class="sheet" style="margin-top:var(--bp-space-6);">
      <div class="sheet-header"><div class="section-meta"><span class="section-eyebrow">SCHEDULE</span><h2>Upcoming Appointments</h2></div></div>
      <div class="sheet-body" id="apptListBody">
        <div style="text-align:center;padding:40px;color:var(--bp-text-muted)">No appointments scheduled yet.</div>
      </div>
    </div>
  `;

  document.getElementById('cancelBookAppt').onclick = () => {
    document.getElementById('bookApptForm').reset();
  };

  document.getElementById('bookApptForm').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      customerPhone: fd.get('customerPhone'),
      staffId: fd.get('staffId') || '',
      slotTime: fd.get('slotTime'),
      durationMinutes: Number(fd.get('durationMinutes') || 30),
      notes: fd.get('notes') || ''
    };
    try {
      const res = await fetch(`${API}/owner/businesses/${bizId}/appointments`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to book appointment');
      e.target.reset();
      appointmentsMessage.textContent = 'Appointment booked successfully.';
      appointmentsMessage.className = 'form-message success';
      loadAppointmentsSection();
    } catch (err) {
      appointmentsMessage.textContent = err.message;
      appointmentsMessage.className = 'form-message error';
    }
  };
}

// ─── CRM Customer 360 ─────────────────────────────────────────────────────────

async function loadCrmSection() {
  const bizId = selectedBusinessId;
  if (!bizId) {
    crmContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Select a business from the top switcher.</div>`;
    return;
  }
  crmContent.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted)">Loading CRM data…</div>`;
  try {
    // Pipeline
    const pipeRes = await fetch(`${API}/owner/businesses/${bizId}/crm/pipeline`, { credentials: 'include', headers: { Authorization: `Bearer ${currentSessionToken}` } });
    const pipeData = await pipeRes.json();
    const pipeline = pipeData.pipeline || [];

    // Enquiries for this business (filtered from global list)
    const bizEnquiries = ownerEnquiries.filter(e => e.businessId === bizId);

    renderCrmSection(bizId, pipeline, bizEnquiries);
  } catch (err) {
    crmContent.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load CRM: ${esc(err.message)}</div>`;
  }
}

function renderCrmSection(bizId, pipeline, enquiries) {
  const stageCounts = {};
  pipeline.forEach(p => { stageCounts[p.stage] = (stageCounts[p.stage] || 0) + 1; });

  crmContent.innerHTML = `
    <div class="metric-grid" style="margin-bottom:var(--bp-space-8);">
      <div class="metric-card">
        <div class="metric-header"><span class="metric-label">Pipeline Items</span><div class="metric-icon">📊</div></div>
        <div class="metric-value">${pipeline.length}</div>
        <div class="metric-subtitle">Active CRM pipeline</div>
      </div>
      <div class="metric-card">
        <div class="metric-header"><span class="metric-label">New Enquiries</span><div class="metric-icon">💬</div></div>
        <div class="metric-value">${enquiries.filter(e => e.status === 'new').length}</div>
        <div class="metric-subtitle">Awaiting first contact</div>
      </div>
    </div>

    <div class="sheet">
      <div class="sheet-header"><div class="section-meta"><span class="section-eyebrow">PIPELINE</span><h2>CRM Pipeline Stages</h2></div></div>
      <div class="sheet-body">
        ${pipeline.length === 0 ? `<div class="empty-state"><div class="empty-icon">📭</div><h3>No pipeline items</h3><p>Enquiries appear here once created.</p></div>` : `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Customer</th><th>Stage</th><th>Priority</th><th>Deal Value</th><th>Expected Close</th><th>Updated</th></tr></thead>
            <tbody>
              ${pipeline.map(p => {
                const enquiry = enquiries.find(e => e.id === p.enquiryId);
                return `<tr>
                  <td>${enquiry ? esc(enquiry.customerName) : esc(p.enquiryId.slice(0,8))}</td>
                  <td><span class="badge badge-info" style="font-size:var(--bp-text-xs);">${esc(p.stage)}</span></td>
                  <td><span class="badge badge-neutral" style="font-size:var(--bp-text-xs);">${esc(p.priority)}</span></td>
                  <td>₹${Number(p.deal_value || 0).toFixed(0)}</td>
                  <td style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${p.expected_close_date ? new Date(p.expected_close_date).toLocaleDateString() : '—'}</td>
                  <td style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${p.updated_at ? new Date(p.updated_at).toLocaleDateString() : '—'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`}
      </div>
    </div>

    <div class="sheet" style="margin-top:var(--bp-space-6);">
      <div class="sheet-header"><div class="section-meta"><span class="section-eyebrow">ENQUIRIES</span><h2>Customer Enquiries</h2></div></div>
      <div class="sheet-body">
        ${enquiries.length === 0 ? `<div class="empty-state"><div class="empty-icon">💬</div><h3>No enquiries</h3><p>Customer enquiries will appear here.</p></div>` : `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Customer</th><th>Phone</th><th>Message</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              ${enquiries.map(e => `
                <tr>
                  <td>${esc(e.customerName)}</td>
                  <td style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">+91 ${esc(e.customerPhone)}</td>
                  <td style="max-width:300px;color:var(--bp-text-secondary);font-size:var(--bp-text-xs);">${esc(e.message)}</td>
                  <td><span class="badge badge-info" style="font-size:var(--bp-text-xs);">${esc(e.status)}</span></td>
                  <td style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${new Date(e.created_at || e.createdAt).toLocaleDateString()}</td>
                </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
      </div>
    </div>
  `;
}
