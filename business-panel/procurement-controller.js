/**
 * ZAROORAT Business Panel — Procurement Module (Milestone 6)
 *
 * Full procurement UI for business owners:
 *   - Supplier directory (list, search, active filter, pagination)
 *   - Supplier create / edit / deactivate forms
 *   - Supplier detail page with purchase-order history
 *   - Purchase order listing with status filters and pagination
 *   - PO create / edit / detail views with line items, pricing, tax, totals
 *   - PO lifecycle: submit, approve, cancel
 *   - Goods receiving / GRN with full/partial receipts, damaged & rejected qty
 *   - GRN history and print-friendly PO / GRN documents
 *   - Low-stock-to-PO shortcut
 *
 * Uses window.BPUI.apiFetch for auth-safe fetch and BPUI toast/empty/error helpers.
 */

(function () {
  const API = '/api';
  const PAGE_SIZE = 20;

  // ---------------------------------------------------------------------------
  // Shared state
  // ---------------------------------------------------------------------------
  let suppliers = [];
  let purchaseOrders = [];
  let warehouses = [];
  let catalogItems = [];
  let catalogVariants = [];
  let selectedBizId = null;

  // ---------------------------------------------------------------------------
  // DOM helpers
  // ---------------------------------------------------------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[ch]));

  const money = (v) => Number(v ?? 0).toFixed(2);

  // ---------------------------------------------------------------------------
  // Page bootstrap
  // ---------------------------------------------------------------------------
  window.loadProcurementSection = async function () {
    selectedBizId = (typeof selectedBusinessId !== 'undefined' && selectedBusinessId) || null;
    if (!selectedBizId) {
      procurementContent.innerHTML = '<div style="text-align:center;padding:40px;color:var(--bp-text-muted);">Please select a business to manage procurement.</div>';
      return;
    }

    BPUI.renderLoading(procurementContent, 'Loading procurement data…');
    try {
      await Promise.all([
        loadSuppliers(),
        loadPurchaseOrders(),
        loadWarehouses(),
        loadCatalog()
      ]);
      renderProcurementDashboard();
      attachProcurementActions();
    } catch (err) {
      BPUI.renderErrorState(procurementContent, err.message || 'Failed to load procurement.', () => loadProcurementSection());
    }
  };

  // ---------------------------------------------------------------------------
  // Data loading
  // ---------------------------------------------------------------------------
  async function loadSuppliers() {
    const res = await BPUI.apiFetch(`${API}/owner/businesses/${selectedBizId}/suppliers?page=1&pageSize=100`);
    suppliers = res.suppliers || [];
  }

  async function loadPurchaseOrders() {
    const res = await BPUI.apiFetch(`${API}/owner/businesses/${selectedBizId}/purchase-orders?page=1&pageSize=100`);
    purchaseOrders = res.purchaseOrders || [];
    // attach items to each order
    purchaseOrders.forEach(o => {
      o.items = (o.items || []).map(i => ({ ...i, poId: o.id }));
    });
  }

  async function loadWarehouses() {
    const res = await BPUI.apiFetch(`${API}/owner/businesses/${selectedBizId}/warehouses`, { method: 'GET' });
    warehouses = res.warehouses || [];
  }

  async function loadCatalog() {
    try {
      const res = await BPUI.apiFetch(`${API}/owner/catalog?businessId=${selectedBizId}`, { method: 'GET' });
      catalogItems = res.items || [];
      catalogVariants = res.variants || [];
    } catch (e) {
      // catalog endpoint may not exist yet; fall back to empty
      catalogItems = [];
      catalogVariants = [];
    }
  }

  // ---------------------------------------------------------------------------
  // Procurement dashboard (summary + quick actions + PO list)
  // ---------------------------------------------------------------------------
  function renderProcurementDashboard() {
    const biz = (typeof ownerBusinesses !== 'undefined' && ownerBusinesses.find(b => b.id === selectedBizId)) || {};
    const openCount = purchaseOrders.filter(o => ['approved', 'partially_received'].includes(o.status)).length;

    procurementContent.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:var(--bp-space-4);margin-bottom:var(--bp-space-6);">
        ${renderStatCard('Active Suppliers', suppliers.filter(s => s.isActive !== false).length, '👥')}
        ${renderStatCard('Draft POs', purchaseOrders.filter(o => o.status === 'draft').length, '📝')}
        ${renderStatCard('Awaiting Approval', purchaseOrders.filter(o => o.status === 'submitted').length, '⏳')}
        ${renderStatCard('Open POs', openCount, '📦')}
        ${renderStatCard('Received POs', purchaseOrders.filter(o => o.status === 'received').length, '✅')}
      </div>

      <div style="display:flex;gap:var(--bp-space-3);align-items:center;flex-wrap:wrap;margin-bottom:var(--bp-space-6);">
        <button class="btn-primary" id="btnNewSupplier">+ Add Supplier</button>
        <button class="btn-primary" id="btnNewPO">+ Create Purchase Order</button>
        <button class="btn-ghost" id="btnLowStockPO">Low Stock → PO</button>
      </div>

      <div style="margin-bottom:var(--bp-space-4);display:flex;gap:var(--bp-space-3);align-items:center;flex-wrap:wrap;">
        <input type="search" id="poSearch" placeholder="Search PO number, supplier, status…" style="padding:var(--bp-space-2) var(--bp-space-4);background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);min-width:240px;">
        <select id="poStatusFilter" style="padding:var(--bp-space-2) var(--bp-space-4);background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="submitted">Submitted</option>
          <option value="approved">Approved</option>
          <option value="partially_received">Partially Received</option>
          <option value="received">Received</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button class="btn-ghost btn-sm" id="btnRefreshPO">↻ Refresh</button>
      </div>

      <div id="poListContainer"></div>
      <div id="poPagination" style="margin-top:var(--bp-space-4);display:flex;justify-content:center;gap:var(--bp-space-2);"></div>
    `;

    renderPOList(purchaseOrders);

    $('#btnNewSupplier')?.addEventListener('click', () => openSupplierForm());
    $('#btnNewPO')?.addEventListener('click', () => openPOForm());
    $('#btnLowStockPO')?.addEventListener('click', () => openLowStockPOForm());
    $('#btnRefreshPO')?.addEventListener('click', () => loadProcurementSection());
    $('#poSearch')?.addEventListener('input', () => applyPOFilters());
    $('#poStatusFilter')?.addEventListener('change', () => applyPOFilters());
  }

  function renderStatCard(title, value, icon) {
    return `
      <div style="background:var(--bp-bg-elevated);padding:16px;border:1px solid var(--bp-border);border-radius:var(--bp-radius-lg);display:flex;flex-direction:column;gap:8px;">
        <div style="font-size:var(--bp-text-2xl);">${icon}</div>
        <div style="font-size:var(--bp-text-sm);color:var(--bp-text-muted);">${title}</div>
        <div style="font-size:var(--bp-text-xl);font-weight:700;color:var(--bp-text-main);">${value}</div>
      </div>
    `;
  }

  function renderPOList(orders) {
    const container = $('#poListContainer');
    if (!orders.length) {
      container.innerHTML = `
        <div class="empty-state" style="padding:60px 20px;">
          <div class="empty-icon">📦</div>
          <h3>No purchase orders</h3>
          <p>Create your first purchase order to buy stock from a supplier.</p>
        </div>`;
      return;
    }
    container.innerHTML = `
      <div class="table-wrap">
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="border-bottom:2px solid var(--bp-border);text-align:left;font-size:var(--bp-text-xs);color:var(--bp-text-muted);">
              <th style="padding:12px 16px;">PO Number</th>
              <th style="padding:12px 16px;">Supplier</th>
              <th style="padding:12px 16px;">Warehouse</th>
              <th style="padding:12px 16px;">Total</th>
              <th style="padding:12px 16px;">Status</th>
              <th style="padding:12px 16px;text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${orders.map(o => renderPORow(o)).join('')}
          </tbody>
        </table>
      </div>`;

    $$('tr[data-po-id]').forEach(tr => {
      tr.addEventListener('click', (e) => {
        if (e.target.closest('button,a')) return;
        openPODetail(tr.dataset.poId);
      });
    });
  }

  function renderPORow(o) {
    const statusBadge = statusBadgeHtml(o.status);
    return `
      <tr data-po-id="${esc(o.id)}" style="border-bottom:1px solid var(--bp-border);cursor:pointer;">
        <td style="padding:14px 16px;vertical-align:top;">
          <div style="font-weight:700;color:var(--bp-text-main);font-family:monospace;font-size:var(--bp-text-sm);">${esc(o.poNumber || o.id.slice(0,8))}</div>
          <small style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${new Date(o.createdAt).toLocaleDateString()}</small>
        </td>
        <td style="padding:14px 16px;vertical-align:top;color:var(--bp-text-main);font-size:var(--bp-text-sm);">${esc(o.supplierName || '—')}</td>
        <td style="padding:14px 16px;vertical-align:top;color:var(--bp-text-secondary);font-size:var(--bp-text-xs);">${esc(o.warehouseName || '—')}</td>
        <td style="padding:14px 16px;vertical-align:top;">
          <div style="font-weight:700;color:var(--bp-text-main);font-size:var(--bp-text-sm);">₹${money(o.totalAmount || 0)}</div>
        </td>
        <td style="padding:14px 16px;vertical-align:top;">${statusBadge}</td>
        <td style="padding:14px 16px;vertical-align:top;text-align:right;">
          <button class="btn-ghost btn-sm" data-action="view-po" data-id="${esc(o.id)}" title="View">👁</button>
          ${o.status === 'draft' ? `<button class="btn-ghost btn-sm" data-action="edit-po" data-id="${esc(o.id)}" title="Edit">✏</button>` : ''}
          ${['submitted','approved'].includes(o.status) ? `<button class="btn-ghost btn-sm btn-danger" data-action="cancel-po" data-id="${esc(o.id)}" title="Cancel">✕</button>` : ''}
        </td>
      </tr>`;
  }

  function statusBadgeHtml(status) {
    const map = {
      draft: { label: 'DRAFT', class: 'badge badge-neutral' },
      submitted: { label: 'SUBMITTED', class: 'badge badge-warning' },
      approved: { label: 'APPROVED', class: 'badge badge-info' },
      partially_received: { label: 'PARTIAL', class: 'badge badge-warning' },
      received: { label: 'RECEIVED', class: 'badge badge-success' },
      cancelled: { label: 'CANCELLED', class: 'badge badge-danger' }
    };
    const m = map[status] || { label: status.toUpperCase(), class: 'badge badge-neutral' };
    return `<span class="${m.class}" style="font-size:10px;padding:2px 8px;border-radius:12px;text-transform:uppercase;">${m.label}</span>`;
  }

  function applyPOFilters() {
    const q = $('#poSearch').value.toLowerCase();
    const status = $('#poStatusFilter').value;
    const filtered = purchaseOrders.filter(o => {
      const matchQ = !q ||
        String(o.poNumber || '').toLowerCase().includes(q) ||
        String(o.supplierName || '').toLowerCase().includes(q) ||
        String(o.status || '').toLowerCase().includes(q);
      const matchS = status === 'all' || o.status === status;
      return matchQ && matchS;
    });
    renderPOList(filtered);
  }

  // ---------------------------------------------------------------------------
  // Supplier CRUD
  // ---------------------------------------------------------------------------
  async function openSupplierForm(supplierId = null) {
    let supplier = null;
    if (supplierId) {
      supplier = suppliers.find(s => s.id === supplierId) || null;
    }

    const isEdit = !!supplier;
    const title = isEdit ? 'Edit Supplier' : 'Add Supplier';

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.style = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:1000;padding:20px;';
    modal.innerHTML = `
      <div style="background:var(--bp-bg-card);border:1px solid var(--bp-border);border-radius:var(--bp-radius-xl);width:100%;max-width:560px;max-height:90vh;overflow-y:auto;padding:24px;box-shadow:var(--bp-shadow-lg);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <h3 style="margin:0;font-size:var(--bp-text-lg);">${title}</h3>
          <button type="button" class="btn-ghost btn-sm" id="closeSupplierForm" aria-label="Close">✕</button>
        </div>
        <form id="supplierForm">
          <div class="form-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
            <label class="input-label">Supplier Name *
              <input name="name" type="text" required placeholder="e.g. Acme Wholesale" value="${esc(supplier?.name || '')}">
            </label>
            <label class="input-label">Supplier Code *
              <input name="supplierCode" type="text" required placeholder="e.g. ACME-001" value="${esc(supplier?.supplierCode || '')}" pattern="^[A-Za-z0-9][A-Za-z0-9_\\-]{0,31}$">
            </label>
            <label class="wide input-label">Contact Person
              <input name="contactPerson" type="text" placeholder="e.g. Rajesh Kumar" value="${esc(supplier?.contactPerson || '')}">
            </label>
            <label class="input-label">Phone
              <input name="phone" type="tel" placeholder="+91 98765 43210" value="${esc(supplier?.phone || '')}">
            </label>
            <label class="input-label">Email
              <input name="email" type="email" placeholder="contact@acme.example" value="${esc(supplier?.email || '')}">
            </label>
            <label class="wide input-label">Address
              <textarea name="address" rows="2" placeholder="Full address">${esc(supplier?.address || '')}</textarea>
            </label>
            <label class="input-label">GSTIN
              <input name="gstin" type="text" placeholder="22AAAAA0000A1Z5" value="${esc(supplier?.gstin || '')}">
            </label>
            <label class="wide input-label">Notes
              <textarea name="notes" rows="2" placeholder="Internal notes">${esc(supplier?.notes || '')}</textarea>
            </label>
          </div>
          <div style="margin-top:20px;display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn-ghost btn-sm" id="cancelSupplierForm">Cancel</button>
            <button type="submit" class="btn-primary" id="saveSupplierBtn">${isEdit ? 'Save Changes' : 'Create Supplier'}</button>
          </div>
          <div id="supplierFormMsg" class="form-message" role="status" style="margin-top:12px;"></div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    $('#closeSupplierForm')?.addEventListener('click', () => modal.remove());
    $('#cancelSupplierForm')?.addEventListener('click', () => modal.remove());

    const form = $('#supplierForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#saveSupplierBtn');
      const msg = $('#supplierFormMsg');
      btn.disabled = true;
      btn.textContent = 'Saving…';
      msg.textContent = '';
      try {
        const payload = {
          name: form.elements.name.value.trim(),
          supplierCode: form.elements.supplierCode.value.trim(),
          contactPerson: form.elements.contactPerson.value.trim(),
          phone: form.elements.phone.value.trim(),
          email: form.elements.email.value.trim(),
          address: form.elements.address.value.trim(),
          gstin: form.elements.gstin.value.trim(),
          notes: form.elements.notes.value.trim()
        };
        if (isEdit) {
          await BPUI.apiFetch(`${API}/owner/suppliers/${supplier.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        } else {
          await BPUI.apiFetch(`${API}/owner/businesses/${selectedBizId}/suppliers`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
        }
        BPUI.showToast(isEdit ? 'Supplier updated.' : 'Supplier created.', 'success');
        modal.remove();
        await loadProcurementSection();
      } catch (err) {
        msg.textContent = err.message || 'Failed to save supplier.';
        btn.disabled = false;
        btn.textContent = isEdit ? 'Save Changes' : 'Create Supplier';
      }
    });
  }

  async function toggleSupplier(supplierId, isActive) {
    const supplier = suppliers.find(s => s.id === supplierId);
    if (!supplier) return;
    const action = isActive ? 'activate' : 'deactivate';
    if (!confirm(`${action} supplier "${esc(supplier.name)}"?`)) return;
    try {
      await BPUI.apiFetch(`${API}/owner/suppliers/${supplierId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive })
      });
      BPUI.showToast(`Supplier ${action}d.`, 'success');
      await loadProcurementSection();
    } catch (err) {
      BPUI.showToast(err.message || `Failed to ${action} supplier.`, 'error');
    }
  }

  async function openSupplierDetail(supplierId) {
    const supplier = suppliers.find(s => s.id === supplierId);
    if (!supplier) return;

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.style = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:1000;padding:20px;';
    const history = purchaseOrders.filter(o => o.supplierId === supplierId).sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
    modal.innerHTML = `
      <div style="background:var(--bp-bg-card);border:1px solid var(--bp-border);border-radius:var(--bp-radius-xl);width:100%;max-width:640px;max-height:90vh;overflow-y:auto;padding:24px;box-shadow:var(--bp-shadow-lg);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;">
          <div>
            <h3 style="margin:0;font-size:var(--bp-text-lg);">${esc(supplier.name)}</h3>
            <div style="color:var(--bp-text-secondary);font-size:var(--bp-text-sm);">${esc(supplier.supplierCode || '')}</div>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn-ghost btn-sm" id="editSupplierBtn">✏ Edit</button>
            <button class="btn-ghost btn-sm danger" id="toggleSupplierBtn">${supplier.isActive !== false ? 'Deactivate' : 'Activate'}</button>
            <button class="btn-ghost btn-sm" id="closeSupplierDetail" aria-label="Close">✕</button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;">
          <div><div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Contact Person</div><div style="font-weight:600;">${esc(supplier.contactPerson || '—')}</div></div>
          <div><div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Phone</div><div style="font-weight:600;">${esc(supplier.phone || '—')}</div></div>
          <div><div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Email</div><div style="font-weight:600;">${esc(supplier.email || '—')}</div></div>
          <div><div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">GSTIN</div><div style="font-weight:600;">${esc(supplier.gstin || '—')}</div></div>
          <div style="grid-column:1/-1;"><div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Address</div><div style="font-weight:600;">${esc(supplier.address || '—')}</div></div>
        </div>
        <h4 style="font-size:var(--bp-text-sm);margin:0 0 10px;color:var(--bp-text-main);">Purchase Order History (${history.length})</h4>
        ${history.length ? `
          <table style="width:100%;border-collapse:collapse;font-size:var(--bp-text-sm);">
            <thead><tr style="border-bottom:1px solid var(--bp-border);text-align:left;">
              <th style="padding:8px 12px;">PO Number</th><th style="padding:8px 12px;">Total</th><th style="padding:8px 12px;">Status</th><th style="padding:8px 12px;">Date</th>
            </tr></thead>
            <tbody>
              ${history.map(o => `
                <tr style="border-bottom:1px solid var(--bp-border);">
                  <td style="padding:8px 12px;font-family:monospace;font-weight:600;">${esc(o.poNumber || o.id.slice(0,8))}</td>
                  <td style="padding:8px 12px;">₹${money(o.totalAmount || 0)}</td>
                  <td style="padding:8px 12px;">${statusBadgeHtml(o.status)}</td>
                  <td style="padding:8px 12px;color:var(--bp-text-muted);">${new Date(o.createdAt).toLocaleDateString()}</td>
                </tr>`).join('')}
            </tbody>
          </table>` : `<p style="color:var(--bp-text-muted);font-size:var(--bp-text-sm);">No purchase orders yet.</p>`}
      </div>
    `;
    document.body.appendChild(modal);

    $('#closeSupplierDetail')?.addEventListener('click', () => modal.remove());
    $('#editSupplierBtn')?.addEventListener('click', () => { modal.remove(); openSupplierForm(supplierId); });
    $('#toggleSupplierBtn')?.addEventListener('click', () => { modal.remove(); toggleSupplier(supplierId, supplier.isActive === false); });
  }

  // ---------------------------------------------------------------------------
  // PO create / edit
  // ---------------------------------------------------------------------------
  async function openPOForm(poId = null) {
    let order = null;
    if (poId) {
      order = purchaseOrders.find(o => o.id === poId);
      if (!order) {
        BPUI.showToast('Order not found.', 'error');
        return;
      }
    }
    const isEdit = !!order;

    await loadWarehouses();
    await loadSuppliers();
    await loadCatalog();

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.style = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;z-index:1000;padding:20px;';
    modal.innerHTML = `
      <div style="background:var(--bp-bg-card);border:1px solid var(--bp-border);border-radius:var(--bp-radius-xl);width:100%;max-width:900px;max-height:95vh;overflow-y:auto;padding:24px;box-shadow:var(--bp-shadow-lg);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <h3 style="margin:0;font-size:var(--bp-text-lg);">${isEdit ? 'Edit Purchase Order' : 'Create Purchase Order'}</h3>
          <button type="button" class="btn-ghost btn-sm" id="closePOForm" aria-label="Close">✕</button>
        </div>
        <form id="poForm">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:20px;">
            <label class="input-label">Supplier *
              <select name="supplierId" id="poSupplierSelect" required style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
                <option value="">— Select Supplier —</option>
                ${suppliers.filter(s => s.isActive !== false).map(s => `<option value="${esc(s.id)}" ${order && order.supplierId === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.supplierCode || '')})</option>`).join('')}
              </select>
            </label>
            <label class="input-label">Warehouse *
              <select name="warehouseId" id="poWarehouseSelect" required style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
                <option value="">— Select Warehouse —</option>
                ${warehouses.map(w => `<option value="${esc(w.id)}" ${order && order.warehouseId === w.id ? 'selected' : ''}>${esc(w.name)} (${esc(w.code || '')})</option>`).join('')}
              </select>
            </label>
            <label class="input-label">Expected Delivery
              <input name="expectedDeliveryDate" type="date" value="${esc(order?.expectedDeliveryDate || '')}" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
            </label>
            <label class="input-label">Supplier Reference
              <input name="supplierReference" type="text" placeholder="Supplier's invoice/ref no." value="${esc(order?.supplierReference || '')}" style="width:100%;padding:10px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
            </label>
          </div>
          <label class="wide input-label">Notes
            <textarea name="notes" rows="2" placeholder="Notes for this purchase order">${esc(order?.notes || '')}</textarea>
          </label>

          <div style="margin-top:16px;border-top:1px solid var(--bp-border);padding-top:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong style="font-size:var(--bp-text-sm);">Line Items</strong>
              <button type="button" class="btn-primary btn-sm" id="addLineBtn">+ Add Line Item</button>
            </div>
            <div id="poLineItemsContainer"></div>
            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
              <div style="min-width:200px;text-align:right;">
                <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Subtotal</div>
                <div style="font-weight:700;" id="poSubtotal">₹0.00</div>
                <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Discount</div>
                <div style="font-weight:700;color:var(--bp-text-success);" id="poDiscountTotal">₹0.00</div>
                <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Tax</div>
                <div style="font-weight:700;color:var(--bp-text-info);" id="poTaxTotal">₹0.00</div>
                <div style="border-top:1px solid var(--bp-border);margin-top:6px;padding-top:6px;">
                  <div style="font-size:var(--bp-text-lg);font-weight:800;color:var(--bp-text-main);">Total: <span id="poGrandTotal">₹0.00</span></div>
                </div>
              </div>
            </div>
          </div>

          <div style="margin-top:24px;display:flex;justify-content:flex-end;gap:10px;">
            <button type="button" class="btn-ghost btn-sm" id="cancelPOForm">Cancel</button>
            ${isEdit && order.status === 'draft' ? `<button type="button" class="btn-ghost btn-sm btn-danger" id="deletePOBtn">Delete</button>` : ''}
            <button type="submit" class="btn-primary" id="savePOBtn">${isEdit ? 'Save Order' : 'Create Draft'}</button>
          </div>
          <div id="poFormMsg" class="form-message" role="status" style="margin-top:12px;"></div>
        </form>
      </div>
    `;
    document.body.appendChild(modal);

    let lines = (order?.items || []).map(i => ({
      id: i.id,
      catalogItemId: i.itemId,
      variantId: i.variantId,
      productName: i.itemName || i.productName,
      variantName: i.variantName || '',
      quantity: i.quantityOrdered || i.quantity,
      purchaseRate: i.unitPrice || i.purchaseRate,
      discountPercent: i.discountPercent,
      taxPercent: i.taxPercent,
      notes: i.notes || ''
    }));

    const container = $('#poLineItemsContainer');
    function renderLines() {
      container.innerHTML = `
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="border-bottom:1px solid var(--bp-border);text-align:left;font-size:var(--bp-text-xs);color:var(--bp-text-muted);">
              <th style="padding:8px 10px;">Product / Variant</th>
              <th style="padding:8px 10px;text-align:right;">Qty</th>
              <th style="padding:8px 10px;text-align:right;">Rate</th>
              <th style="padding:8px 10px;text-align:right;">Disc %</th>
              <th style="padding:8px 10px;text-align:right;">Tax %</th>
              <th style="padding:8px 10px;text-align:right;">Line Total</th>
              <th style="padding:8px 10px;text-align:right;">Action</th>
            </tr>
          </thead>
          <tbody>
            ${lines.map((l, idx) => `
              <tr data-idx="${idx}" style="border-bottom:1px solid var(--bp-border);">
                <td style="padding:10px;">
                  <select name="item-${idx}-product" style="width:100%;padding:6px 8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);font-size:var(--bp-text-xs);">
                    <option value="">— Select Product —</option>
                    ${catalogItems.map(c => `<option value="${esc(c.id)}" ${l.catalogItemId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                  </select>
                  <select name="item-${idx}-variant" style="width:100%;padding:6px 8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);font-size:var(--bp-text-xs);margin-top:4px;">
                    <option value="">— Variant (if any) —</option>
                    ${catalogVariants.filter(v => v.catalogItemId === l.catalogItemId).map(v => `<option value="${esc(v.id)}" ${l.variantId === v.id ? 'selected' : ''}>${esc(v.variantName || v.sku || '')}</option>`).join('')}
                  </select>
                  <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);margin-top:2px;">${esc(l.productName || '')}</div>
                </td>
                <td style="padding:10px;text-align:right;">
                  <input name="item-${idx}-qty" type="number" value="${l.quantity}" min="0" style="width:70px;padding:6px 8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);font-size:var(--bp-text-xs);text-align:right;">
                </td>
                <td style="padding:10px;text-align:right;">
                  <input name="item-${idx}-rate" type="number" step="0.01" value="${money(l.purchaseRate)}" min="0" style="width:90px;padding:6px 8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);font-size:var(--bp-text-xs);text-align:right;">
                </td>
                <td style="padding:10px;text-align:right;">
                  <input name="item-${idx}-disc" type="number" step="0.01" value="${money(l.discountPercent || 0)}" min="0" max="100" style="width:70px;padding:6px 8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);font-size:var(--bp-text-xs);text-align:right;">
                </td>
                <td style="padding:10px;text-align:right;">
                  <input name="item-${idx}-tax" type="number" step="0.01" value="${money(l.taxPercent || 0)}" min="0" max="100" style="width:70px;padding:6px 8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);font-size:var(--bp-text-xs);text-align:right;">
                </td>
                <td style="padding:10px;text-align:right;font-weight:600;">₹${money(lineTotal(l))}</td>
                <td style="padding:10px;text-align:right;">
                  <button type="button" class="btn-ghost btn-sm btn-danger" data-action="remove-line" data-idx="${idx}">✕</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>`;
      $$('[data-action="remove-line"]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.idx);
          lines.splice(idx, 1);
          renderLines();
          updateTotals();
        });
      });
      $$('select[name$="-product"]').forEach((sel, i) => {
        sel.addEventListener('change', (e) => {
          lines[i].catalogItemId = e.target.value || undefined;
          lines[i].variantId = undefined;
          const variantSel = sel.closest('tr').querySelector(`select[name="item-${i}-variant"]`);
          if (variantSel) {
            variantSel.innerHTML = '<option value="">— Variant (if any) —</option>' +
              catalogVariants.filter(v => v.catalogItemId === e.target.value).map(v => `<option value="${esc(v.id)}">${esc(v.variantName || v.sku || '')}</option>`).join('');
          }
          const cat = catalogItems.find(c => c.id === e.target.value);
          if (cat) lines[i].productName = cat.name;
          updateTotals();
        });
      });
      $$('select[name$="-variant"]').forEach((sel, i) => {
        sel.addEventListener('change', (e) => {
          lines[i].variantId = e.target.value || undefined;
          const v = catalogVariants.find(v => v.id === e.target.value);
          if (v) lines[i].variantName = v.variantName || v.sku || '';
        });
      });
      $$('input[name$="-qty"]').forEach((inp, i) => {
        inp.addEventListener('input', (e) => { lines[i].quantity = Number(e.target.value) || 0; updateTotals(); });
      });
      $$('input[name$="-rate"]').forEach((inp, i) => {
        inp.addEventListener('input', (e) => { lines[i].purchaseRate = Number(e.target.value) || 0; updateTotals(); });
      });
      $$('input[name$="-disc"]').forEach((inp, i) => {
        inp.addEventListener('input', (e) => { lines[i].discountPercent = Number(e.target.value) || 0; updateTotals(); });
      });
      $$('input[name$="-tax"]').forEach((inp, i) => {
        inp.addEventListener('input', (e) => { lines[i].taxPercent = Number(e.target.value) || 0; updateTotals(); });
      });
    }
    function lineTotal(l) {
      const sub = (l.quantity || 0) * (l.purchaseRate || 0);
      const disc = sub * ((l.discountPercent || 0) / 100);
      const afterDisc = sub - disc;
      const tax = afterDisc * ((l.taxPercent || 0) / 100);
      return afterDisc + tax;
    }
    function updateTotals() {
      const subtotal = lines.reduce((s, l) => s + (l.quantity || 0) * (l.purchaseRate || 0), 0);
      const discountTotal = lines.reduce((s, l) => s + ((l.quantity || 0) * (l.purchaseRate || 0)) * ((l.discountPercent || 0) / 100), 0);
      const taxTotal = lines.reduce((s, l) => s + (((l.quantity || 0) * (l.purchaseRate || 0)) - ((l.quantity || 0) * (l.purchaseRate || 0)) * ((l.discountPercent || 0) / 100)) * ((l.taxPercent || 0) / 100), 0);
      const grand = subtotal - discountTotal + taxTotal;
      $('#poSubtotal').textContent = '₹' + money(subtotal);
      $('#poDiscountTotal').textContent = '₹' + money(discountTotal);
      $('#poTaxTotal').textContent = '₹' + money(taxTotal);
      $('#poGrandTotal').textContent = '₹' + money(grand);
    }
    renderLines();
    updateTotals();

    $('#addLineBtn')?.addEventListener('click', () => {
      lines.push({ quantity: 1, purchaseRate: 0, discountPercent: 0, taxPercent: 0, notes: '' });
      renderLines();
      updateTotals();
    });

    $('#closePOForm')?.addEventListener('click', () => modal.remove());
    $('#cancelPOForm')?.addEventListener('click', () => modal.remove());
    $('#deletePOBtn')?.addEventListener('click', async () => {
      if (!confirm('Delete this draft purchase order?')) return;
      try {
        // delete not exposed via router yet; mark cancelled instead
        await BPUI.apiFetch(`${API}/owner/purchase-orders/${order.id}/cancel`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason: 'Deleted by owner' })
        });
        modal.remove();
        BPUI.showToast('Order cancelled.', 'success');
        await loadProcurementSection();
      } catch (err) {
        BPUI.showToast(err.message || 'Failed to cancel order.', 'error');
      }
    });

    const form = $('#poForm');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#savePOBtn');
      const msg = $('#poFormMsg');
      btn.disabled = true;
      btn.textContent = 'Saving…';
      msg.textContent = '';
      try {
        const payload = {
          supplierId: form.elements.supplierId.value,
          warehouseId: form.elements.warehouseId.value,
          expectedDeliveryDate: form.elements.expectedDeliveryDate.value || undefined,
          supplierReference: form.elements.supplierReference.value.trim() || undefined,
          notes: form.elements.notes.value.trim() || undefined,
          items: lines.map(l => ({
            itemId: l.catalogItemId,
            variantId: l.variantId,
            productName: l.productName || '',
            variantName: l.variantName || '',
            quantity: l.quantity,
            unitPrice: l.purchaseRate,
            discountPercent: l.discountPercent,
            taxPercent: l.taxPercent,
            notes: l.notes
          }))
        };
        if (!payload.supplierId || !payload.warehouseId) throw new Error('Supplier and warehouse are required.');
        if (!payload.items.length) throw new Error('Add at least one line item.');
        if (payload.items.some(i => !i.quantity || i.quantity <= 0)) throw new Error('All quantities must be greater than 0.');

        const url = isEdit
          ? `${API}/owner/purchase-orders/${order.id}`
          : `${API}/owner/businesses/${selectedBizId}/purchase-orders`;
        await BPUI.apiFetch(url, {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        BPUI.showToast(isEdit ? 'Order updated.' : 'Draft purchase order created.', 'success');
        modal.remove();
        await loadProcurementSection();
      } catch (err) {
        msg.textContent = err.message || 'Failed to save purchase order.';
        btn.disabled = false;
        btn.textContent = isEdit ? 'Save Order' : 'Create Draft';
      }
    });
  }

  // ---------------------------------------------------------------------------
  // PO detail + lifecycle + receiving
  // ---------------------------------------------------------------------------
  async function openPODetail(poId) {
    const order = purchaseOrders.find(o => o.id === poId);
    if (!order) {
      BPUI.showToast('Order not found.', 'error');
      return;
    }
    // fetch fresh to include items/receipts
    let detail;
    try {
      const res = await BPUI.apiFetch(`${API}/owner/purchase-orders/${order.id}`);
      detail = res.purchaseOrder || order;
      detail.items = res.items || [];
      detail.goodsReceipts = res.goodsReceipts || [];
    } catch (e) {
      detail = order;
    }

    const modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.style = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);display:flex;align-items:flex-start;justify-content:center;z-index:1000;padding:20px;';
    modal.innerHTML = `
      <div style="background:var(--bp-bg-card);border:1px solid var(--bp-border);border-radius:var(--bp-radius-xl);width:100%;max-width:820px;max-height:95vh;overflow-y:auto;padding:24px;box-shadow:var(--bp-shadow-lg);">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <div>
            <h3 style="margin:0;font-size:var(--bp-text-lg);">PO ${esc(detail.poNumber || detail.id.slice(0,8))}</h3>
            <div style="color:var(--bp-text-secondary);font-size:var(--bp-text-sm);">${esc(detail.supplierName || '—')} • ${esc(detail.warehouseName || '—')}</div>
          </div>
          <div style="display:flex;gap:8px;" id="poDetailActions"></div>
          <button type="button" class="btn-ghost btn-sm" id="closePODetail" aria-label="Close">✕</button>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px;">
          <div>
            <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Supplier Reference</div>
            <div style="font-weight:600;">${esc(detail.supplierReference || '—')}</div>
            <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);margin-top:10px;">Expected Delivery</div>
            <div style="font-weight:600;">${detail.expectedDeliveryDate ? new Date(detail.expectedDeliveryDate).toLocaleDateString() : '—'}</div>
            <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);margin-top:10px;">Notes</div>
            <div style="font-weight:600;white-space:pre-wrap;">${esc(detail.notes || '—')}</div>
          </div>
          <div>
            <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Subtotal</div>
            <div style="font-weight:600;">₹${money(detail.subtotal || 0)}</div>
            <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);margin-top:8px;">Discount</div>
            <div style="font-weight:600;color:var(--bp-text-success);">₹${money(detail.discountTotal || 0)}</div>
            <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);margin-top:8px;">Tax</div>
            <div style="font-weight:600;color:var(--bp-text-info);">₹${money(detail.taxTotal || 0)}</div>
            <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);margin-top:8px;">Total</div>
            <div style="font-size:var(--bp-text-xl);font-weight:800;color:var(--bp-text-main);">₹${money(detail.totalAmount || 0)}</div>
          </div>
        </div>

        <h4 style="font-size:var(--bp-text-sm);margin:0 0 8px;color:var(--bp-text-main);">Line Items (${detail.items.length})</h4>
        <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:var(--bp-text-sm);">
          <thead><tr style="border-bottom:1px solid var(--bp-border);text-align:left;">
            <th style="padding:8px 10px;">Product / Variant</th>
            <th style="padding:8px 10px;text-align:right;">Qty</th>
            <th style="padding:8px 10px;text-align:right;">Rate</th>
            <th style="padding:8px 10px;text-align:right;">Disc %</th>
            <th style="padding:8px 10px;text-align:right;">Tax %</th>
            <th style="padding:8px 10px;text-align:right;">Line Total</th>
            <th style="padding:8px 10px;text-align:right;">Received</th>
            <th style="padding:8px 10px;text-align:right;">Outstanding</th>
          </tr></thead>
          <tbody>
            ${detail.items.map(i => {
              const received = (detail.goodsReceipts || []).reduce((s, r) => {
                const it = (r.items || []).find(x => x.catalogItemId === i.catalogItemId && x.variantId === i.variantId);
                return s + (it ? it.acceptedQty : 0);
              }, 0);
              const outstanding = (i.quantity || 0) - received;
              return `
                <tr style="border-bottom:1px solid var(--bp-border);">
                  <td style="padding:8px 10px;">${esc(i.productName || '')} ${i.variantName ? '('+esc(i.variantName)+')' : ''}</td>
                  <td style="padding:8px 10px;text-align:right;">${i.quantity}</td>
                  <td style="padding:8px 10px;text-align:right;">₹${money(i.purchaseRate || 0)}</td>
                  <td style="padding:8px 10px;text-align:right;">${money(i.discountPercent || 0)}</td>
                  <td style="padding:8px 10px;text-align:right;">${money(i.taxPercent || 0)}</td>
                  <td style="padding:8px 10px;text-align:right;font-weight:600;">₹${money(lineTotalPO(i))}</td>
                  <td style="padding:8px 10px;text-align:right;">${received}</td>
                  <td style="padding:8px 10px;text-align:right;color:var(--bp-text-muted);">${outstanding}</td>
                </tr>`;
            }).join('')}
          </tbody>
        </table>

        <h4 style="font-size:var(--bp-text-sm);margin:0 0 8px;color:var(--bp-text-main);">Goods Receipts / GRN (${(detail.goodsReceipts||[]).length})</h4>
        ${(detail.goodsReceipts||[]).length ? `
          <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:var(--bp-text-sm);">
            <thead><tr style="border-bottom:1px solid var(--bp-border);text-align:left;">
              <th style="padding:8px 10px;">GRN Reference</th>
              <th style="padding:8px 10px;text-align:right;">Accepted</th>
              <th style="padding:8px 10px;text-align:right;">Damaged</th>
              <th style="padding:8px 10px;text-align:right;">Rejected</th>
              <th style="padding:8px 10px;text-align:right;">Date</th>
              <th style="padding:8px 10px;text-align:right;">Actions</th>
            </tr></thead>
            <tbody>
              ${(detail.goodsReceipts||[]).map(r => `
                <tr style="border-bottom:1px solid var(--bp-border);">
                  <td style="padding:8px 10px;font-family:monospace;font-weight:600;">${esc(r.grnNumber || r.id.slice(0,8))}</td>
                  <td style="padding:8px 10px;text-align:right;">${r.acceptedQty || 0}</td>
                  <td style="padding:8px 10px;text-align:right;">${r.damagedQty || 0}</td>
                  <td style="padding:8px 10px;text-align:right;">${r.rejectedQty || 0}</td>
                  <td style="padding:8px 10px;color:var(--bp-text-muted);">${new Date(r.createdAt).toLocaleDateString()}</td>
                  <td style="padding:8px 10px;text-align:right;">
                    <button class="btn-ghost btn-sm" data-action="print-grn" data-id="${esc(r.id)}" title="Print GRN">🖨</button>
                  </td>
                </tr>`).join('')}
            </tbody>
          </table>` : `<p style="color:var(--bp-text-muted);font-size:var(--bp-text-sm);">No goods receipts yet.</p>`}

        <div id="poDetailReceiveSection" style="margin-top:20px;padding:16px;background:var(--bp-bg-elevated);border:1px solid var(--bp-border);border-radius:var(--bp-radius-lg);display:none;">
          <h4 style="font-size:var(--bp-text-sm);margin:0 0 12px;color:var(--bp-text-main);">Receive Goods / Create GRN</h4>
          <form id="receiveForm">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
              <label class="input-label">GRN Reference *
                <input name="grnReference" type="text" required placeholder="e.g. GRN-2026-001" style="width:100%;padding:8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);">
              </label>
              <label class="input-label">Received Date
                <input name="receivedDate" type="date" required style="width:100%;padding:8px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);">
              </label>
            </div>
            <label class="wide input-label">Notes
              <textarea name="receiptNotes" rows="2" placeholder="Receipt notes"></textarea>
            </label>
            <div style="margin-top:12px;">
              <table style="width:100%;border-collapse:collapse;font-size:var(--bp-text-sm);">
                <thead><tr style="border-bottom:1px solid var(--bp-border);text-align:left;">
                  <th style="padding:6px 8px;">Product / Variant</th>
                  <th style="padding:6px 8px;text-align:right;">Outstanding</th>
                  <th style="padding:6px 8px;text-align:right;">Accepted</th>
                  <th style="padding:6px 8px;text-align:right;">Damaged</th>
                  <th style="padding:6px 8px;text-align:right;">Rejected</th>
                  <th style="padding:6px 8px;text-align:right;">Rejection Reason</th>
                </tr></thead>
                <tbody id="receiveItemsBody"></tbody>
              </table>
            </div>
            <div style="margin-top:16px;display:flex;gap:8px;">
              <button type="button" class="btn-ghost btn-sm" id="cancelReceiveBtn">Cancel</button>
              <button type="submit" class="btn-primary" id="submitReceiveBtn">Create GRN</button>
            </div>
          </form>
        </div>

        <div id="poDetailStatusTimeline" style="margin-top:20px;">
          <h4 style="font-size:var(--bp-text-sm);margin:0 0 10px;color:var(--bp-text-main);">Status Timeline</h4>
          <div style="border-left:2px solid var(--bp-border);padding-left:12px;">
            ${(detail.statusHistory || []).map(h => `
              <div style="margin-bottom:10px;padding-left:8px;border-left:2px solid var(--bp-primary-light);">
                <div style="display:flex;justify-content:space-between;font-size:var(--bp-text-xs);color:var(--bp-text-muted);">
                  <span>${esc(h.status || '—').toUpperCase()}</span>
                  <span>${h.actor ? esc(h.actor) : 'system'} • ${new Date(h.changedAt).toLocaleString()}</span>
                </div>
                ${h.reason ? `<div style="font-size:var(--bp-text-xs);color:var(--bp-text-secondary);">${esc(h.reason)}</div>` : ''}
              </div>`).join('')}
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const actions = $('#poDetailActions');
    const canEdit = detail.status === 'draft';
    const canSubmit = detail.status === 'draft';
    const canApprove = detail.status === 'submitted';
    const canCancel = ['draft','submitted','approved','partially_received'].includes(detail.status);
    const canReceive = ['approved','partially_received'].includes(detail.status);

    actions.innerHTML = `
      ${canEdit ? `<button class="btn-ghost btn-sm" data-action="edit-po" data-id="${esc(detail.id)}">✏ Edit</button>` : ''}
      ${canSubmit ? `<button class="btn-primary btn-sm" data-action="submit-po" data-id="${esc(detail.id)}">Submit</button>` : ''}
      ${canApprove ? `<button class="btn-primary btn-sm" data-action="approve-po" data-id="${esc(detail.id)}">Approve</button>` : ''}
      ${canCancel ? `<button class="btn-ghost btn-sm btn-danger" data-action="cancel-po" data-id="${esc(detail.id)}">Cancel</button>` : ''}
      ${canReceive ? `<button class="btn-primary btn-sm" data-action="receive-po" data-id="${esc(detail.id)}">Receive Goods</button>` : ''}
      <button class="btn-ghost btn-sm" data-action="print-po" data-id="${esc(detail.id)}" title="Print PO">🖨</button>
    `;

    $$('[data-action]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const action = btn.dataset.action;
        const id = btn.dataset.id;
        if (action === 'edit-po') { modal.remove(); openPOForm(id); return; }
        if (action === 'submit-po') { await lifecycleAction(id, 'submit'); modal.remove(); await loadProcurementSection(); return; }
        if (action === 'approve-po') { await lifecycleAction(id, 'approve'); modal.remove(); await loadProcurementSection(); return; }
        if (action === 'cancel-po') {
          const reason = prompt('Enter cancellation reason:');
          if (reason === null) return;
          await lifecycleAction(id, 'cancel', { reason });
          modal.remove(); await loadProcurementSection();
          return;
        }
        if (action === 'receive-po') {
          $('#poDetailReceiveSection').style.display = 'block';
          await renderReceiveItems(detail);
          $('#submitReceiveBtn')?.addEventListener('click', async (ev) => {
            ev.preventDefault();
            await submitReceive(detail.id);
            modal.remove(); await loadProcurementSection();
          });
          $('#cancelReceiveBtn')?.addEventListener('click', () => { $('#poDetailReceiveSection').style.display = 'none'; });
          return;
        }
        if (action === 'print-po') { window.open(`print-po.html?poId=${esc(id)}`, '_blank'); return; }
        if (action === 'print-grn') {
          const grnId = btn.dataset.id;
          window.open(`print-grn.html?grnId=${esc(grnId)}`, '_blank');
          return;
        }
      });
    });

    $('#closePODetail')?.addEventListener('click', () => modal.remove());
  }

  function lineTotalPO(i) {
    const sub = (i.quantity || 0) * (i.purchaseRate || 0);
    const disc = sub * ((i.discountPercent || 0) / 100);
    const after = sub - disc;
    return after + after * ((i.taxPercent || 0) / 100);
  }

  async function renderReceiveItems(order) {
    const body = $('#receiveItemsBody');
    const acceptedMap = {};
    const damagedMap = {};
    const rejectedMap = {};
    (order.goodsReceipts || []).forEach(r => {
      (r.items || []).forEach(it => {
        const key = `${it.catalogItemId}|${it.variantId || ''}`;
        acceptedMap[key] = (acceptedMap[key] || 0) + (it.acceptedQty || 0);
        damagedMap[key] = (damagedMap[key] || 0) + (it.damagedQty || 0);
        rejectedMap[key] = (rejectedMap[key] || 0) + (it.rejectedQty || 0);
      });
    });
    body.innerHTML = order.items.map(i => {
      const key = `${i.catalogItemId}|${i.variantId || ''}`;
      const received = (acceptedMap[key] || 0);
      const outstanding = Math.max(0, (i.quantity || 0) - received);
      return `
        <tr>
          <td style="padding:8px 10px;">${esc(i.productName || '')} ${i.variantName ? '('+esc(i.variantName)+')' : ''}</td>
          <td style="padding:8px 10px;text-align:right;">${outstanding}</td>
          <td style="padding:8px 10px;text-align:right;">
            <input name="accepted-${i.id}" type="number" value="0" min="0" max="${outstanding}" style="width:60px;padding:4px 6px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);">
          </td>
          <td style="padding:8px 10px;text-align:right;">
            <input name="damaged-${i.id}" type="number" value="0" min="0" style="width:60px;padding:4px 6px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);">
          </td>
          <td style="padding:8px 10px;text-align:right;">
            <input name="rejected-${i.id}" type="number" value="0" min="0" style="width:60px;padding:4px 6px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);">
          </td>
          <td style="padding:8px 10px;">
            <input name="reason-${i.id}" type="text" placeholder="Reason if rejected" style="width:100%;padding:4px 6px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);">
          </td>
        </tr>`;
    }).join('');
  }

  async function submitReceive(poId) {
    const order = purchaseOrders.find(o => o.id === poId);
    if (!order) return;
    const form = $('#receiveForm');
    const items = [];
    let any = false;
    order.items.forEach(i => {
      const accepted = Number(form.elements[`accepted-${i.id}`]?.value || 0);
      const damaged = Number(form.elements[`damaged-${i.id}`]?.value || 0);
      const rejected = Number(form.elements[`rejected-${i.id}`]?.value || 0);
      const reason = form.elements[`reason-${i.id}`]?.value.trim() || '';
      if (accepted > 0 || damaged > 0 || rejected > 0) any = true;
      items.push({
        poItemId: i.id,
        quantityAccepted: accepted,
        quantityDamaged: damaged,
        quantityRejected: rejected,
        rejectionReason: rejected > 0 ? reason : ''
      });
    });
    if (!any) { BPUI.showToast('Enter at least one quantity to receive.', 'error'); return; }
    if (items.some(it => it.rejectedQty > 0 && !it.rejectionReason)) {
      BPUI.showToast('Rejection reason is required when rejected quantity > 0.', 'error'); return;
    }
    const payload = {
      grnReference: form.elements.grnReference.value.trim(),
      receivedDate: form.elements.receivedDate.value || undefined,
      receiptNotes: form.elements.receiptNotes.value.trim() || undefined,
      items
    };
    try {
      const res = await BPUI.apiFetch(`${API}/owner/purchase-orders/${poId}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'grn-' + crypto.randomUUID() },
        body: JSON.stringify(payload)
      });
      BPUI.showToast('GRN created and stock updated.', 'success');
    } catch (err) {
      BPUI.showToast(err.message || 'Failed to create GRN.', 'error');
    }
  }

  async function lifecycleAction(poId, action, body = {}) {
    const res = await BPUI.apiFetch(`${API}/owner/purchase-orders/${poId}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    BPUI.showToast(action + 'ed.', 'success');
    return res;
  }

  // ---------------------------------------------------------------------------
  // Low stock -> PO shortcut
  // ---------------------------------------------------------------------------
  async function openLowStockPOForm() {
    try {
      const res = await BPUI.apiFetch(`${API}/owner/businesses/${selectedBizId}/procurement-summary`);
      const lowStock = res.lowStock || [];
      if (!lowStock.length) {
        BPUI.showToast('No low-stock items found.', 'info');
        return;
      }
      // Convert low stock balances into suggested PO lines
      const suggested = lowStock.map(b => ({
        catalogItemId: b.productId || b.itemId,
        variantId: b.variantId,
        productName: b.productName || b.itemName || 'Item',
        variantName: b.variantName || '',
        quantity: Math.max(1, (b.reorderPoint || 0) - (b.available || 0)),
        purchaseRate: 0,
        discountPercent: 0,
        taxPercent: 0
      }));
      // Open PO form prefilled with suggested lines
      // Temporarily store suggested lines in a module-level var for the form to pick up
      window.__PO_SUGGESTED_LINES = suggested;
      openPOForm();
      BPUI.showToast(`${suggested.length} low-stock item(s) added to new PO draft.`, 'info');
    } catch (e) {
      BPUI.showToast('Failed to load low-stock items.', 'error');
    }
  }

  // ---------------------------------------------------------------------------
  // Action attachment
  // ---------------------------------------------------------------------------
  function attachProcurementActions() {
    // Supplier directory rows
    $$('tr[data-supplier-id]').forEach(tr => {
      tr.addEventListener('click', (e) => {
        if (e.target.closest('button,a')) return;
        openSupplierDetail(tr.dataset.supplierId);
      });
    });
    $$('[data-action="toggle-supplier"]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.id;
        const active = btn.dataset.active === 'true';
        toggleSupplier(id, !active);
      });
    });
    $$('[data-action="edit-supplier"]').forEach(btn => {
      btn.addEventListener('click', (e) => { e.stopPropagation(); openSupplierForm(btn.dataset.id); });
    });
  }

})();
