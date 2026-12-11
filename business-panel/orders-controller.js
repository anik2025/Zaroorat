/**
 * ZAROORAT Business Panel — Orders & Fulfilment Module (Milestone 5)
 */

async function loadOrdersSection() {
  const bizId = selectedBusinessId;
  const biz = ownerBusinesses.find(b => b.id === bizId);
  const bizOrders = bizId ? ownerOrders.filter(o => o.businessId === bizId) : ownerOrders;

  ordersContent.innerHTML = `
    <div style="margin-bottom:var(--bp-space-6);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:var(--bp-space-4);">
      <div>
        ${biz ? `<p style="font-weight:600;margin:0 0 4px;color:var(--bp-text-main);">Viewing Orders for: ${esc(biz.name)} — ${esc(biz.area)}, ${esc(biz.city)}</p>` : '<p style="margin:0 0 4px;color:var(--bp-text-muted);">Showing all orders across your businesses. Select a specific business from the top switcher to filter.</p>'}
        <span style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Manage incoming customer orders, update order status, assign fulfilment warehouses, and record tracking details.</span>
      </div>
      <div style="display:flex;gap:var(--bp-space-2);">
        <select id="orderStatusFilter" style="padding:var(--bp-space-2) var(--bp-space-4);background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);">
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="ready">Ready for Dispatch</option>
          <option value="dispatched">Dispatched</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button class="btn-secondary btn-sm" id="refreshOrdersBtn">↻ Refresh</button>
      </div>
    </div>

    <div class="sheet">
      <div class="sheet-body" style="padding:0;">
        ${bizOrders.length === 0 ? `
          <div class="empty-state" style="padding:60px 20px;">
            <div class="empty-icon">📦</div>
            <h3>No orders found</h3>
            <p>Customer orders placed on ZAROORAT will appear here for processing and fulfilment.</p>
          </div>
        ` : `
          <div class="table-wrap">
            <table style="width:100%;border-collapse:collapse;">
              <thead>
                <tr style="border-bottom:1px solid var(--bp-border);text-align:left;font-size:var(--bp-text-xs);color:var(--bp-text-muted);">
                  <th style="padding:12px 16px;">Order &amp; Date</th>
                  <th style="padding:12px 16px;">Customer &amp; Delivery</th>
                  <th style="padding:12px 16px;">Items</th>
                  <th style="padding:12px 16px;">Total</th>
                  <th style="padding:12px 16px;">Status</th>
                  <th style="padding:12px 16px;text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody id="ordersTableBody">
                ${renderOrderRows(bizOrders)}
              </tbody>
            </table>
          </div>
        `}
      </div>
    </div>
  `;

  document.getElementById('refreshOrdersBtn')?.addEventListener('click', () => loadDashboardData().then(() => loadOrdersSection()));
  document.getElementById('orderStatusFilter')?.addEventListener('change', e => {
    const status = e.target.value;
    const filtered = status === 'all' ? bizOrders : bizOrders.filter(o => o.status === status);
    const tbody = document.getElementById('ordersTableBody');
    if (tbody) tbody.innerHTML = renderOrderRows(filtered);
  });
}

function renderOrderRows(orders) {
  if (!orders.length) {
    return `<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--bp-text-muted);">No orders match the selected filter.</td></tr>`;
  }
  return orders.map(o => {
    const dateStr = new Date(o.createdAt).toLocaleString();
    let badgeClass = 'badge badge-info';
    let badgeText = (o.status || 'pending').toUpperCase();
    if (o.status === 'confirmed') badgeClass = 'badge badge-info';
    else if (o.status === 'processing') badgeClass = 'badge badge-warning';
    else if (o.status === 'ready') badgeClass = 'badge badge-warning';
    else if (o.status === 'dispatched') badgeClass = 'badge badge-info';
    else if (o.status === 'completed' || o.status === 'delivered') { badgeClass = 'badge badge-success'; badgeText = 'DELIVERED'; }
    else if (o.status === 'cancelled') badgeClass = 'badge badge-danger';

    return `
      <tr style="border-bottom:1px solid var(--bp-border);">
        <td style="padding:14px 16px;vertical-align:top;">
          <div style="font-weight:700;color:var(--bp-text-main);font-family:monospace;font-size:var(--bp-text-sm);">#${esc(o.id.slice(0, 8))}</div>
          <small style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);">${dateStr}</small>
          ${o.paymentStatus ? `<div style="margin-top:4px;"><span class="badge ${o.paymentStatus === 'paid' ? 'badge-success' : 'badge-neutral'}" style="font-size:10px;">PAY: ${o.paymentStatus.toUpperCase()}</span></div>` : ''}
        </td>
        <td style="padding:14px 16px;vertical-align:top;">
          <div style="font-weight:700;color:var(--bp-text-main);font-size:var(--bp-text-sm);">${esc(o.customerName)}</div>
          <a href="tel:${esc(o.customerPhone)}" style="color:var(--bp-primary);font-size:var(--bp-text-xs);text-decoration:none;">📞 +91 ${esc(o.customerPhone)}</a>
          <div style="color:var(--bp-text-muted);font-size:var(--bp-text-xs);margin-top:4px;max-width:220px;line-height:1.3;">📍 ${esc(o.deliveryAddress || '—')}</div>
        </td>
        <td style="padding:14px 16px;vertical-align:top;color:var(--bp-text-secondary);">
          ${(o.items || []).map(i => `<div style="font-size:var(--bp-text-xs);margin-bottom:2px;">${esc(i.name)} &times; <b>${i.quantity}</b> (₹${i.price})</div>`).join('')}
        </td>
        <td style="padding:14px 16px;vertical-align:top;font-weight:800;color:var(--bp-text-main);font-size:var(--bp-text-base);">
          ₹${o.totalAmount}
        </td>
        <td style="padding:14px 16px;vertical-align:top;">
          <span class="${badgeClass}">${badgeText}</span>
          ${o.trackingNumber ? `<div style="font-size:11px;color:var(--bp-text-muted);margin-top:4px;font-family:monospace;">TRK: ${esc(o.trackingNumber)}</div>` : ''}
        </td>
        <td style="padding:14px 16px;vertical-align:top;text-align:right;">
          <button class="btn-primary btn-sm" onclick="openOrderDetailModal('${esc(o.id)}')">Manage Fulfilment →</button>
        </td>
      </tr>
    `;
  }).join('');
}

async function openOrderDetailModal(orderId) {
  const modal = document.getElementById('orderDetailModal');
  const content = document.getElementById('orderDetailContent');
  if (!modal || !content) return;

  modal.style.display = 'flex';
  content.innerHTML = `<div style="text-align:center;padding:40px;color:var(--bp-text-muted);">Loading order details…</div>`;

  try {
    const res = await fetch(`${API}/owner/orders/${orderId}`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${currentSessionToken}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to load order details');
    const order = data.order;

    // Load business warehouses for assignment
    const whRes = await fetch(`${API}/owner/businesses/${order.businessId}/warehouses`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${currentSessionToken}` }
    });
    const whData = await whRes.json();
    const warehouses = whData.warehouses || [];

    const dateStr = new Date(order.createdAt).toLocaleString();

    content.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:var(--bp-space-5);border-bottom:1px solid var(--bp-border);padding-bottom:var(--bp-space-3);">
        <div>
          <span class="section-eyebrow">ORDER FULFILMENT WORKBENCH</span>
          <h2 style="margin:0;font-size:var(--bp-text-xl);font-family:var(--bp-font-display);">Order #${esc(order.id)}</h2>
          <span style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);">Placed on ${dateStr}</span>
        </div>
        <button type="button" onclick="document.getElementById('orderDetailModal').style.display='none'" style="background:transparent;border:0;color:var(--bp-text-main);font-size:22px;cursor:pointer;">✕</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--bp-space-4);margin-bottom:var(--bp-space-6);">
        <div style="background:var(--bp-bg-elevated);padding:var(--bp-space-4);border-radius:var(--bp-radius-md);border:1px solid var(--bp-border);">
          <h4 style="margin:0 0 8px;font-size:var(--bp-text-sm);color:var(--bp-primary);">Customer Information</h4>
          <div style="font-weight:600;color:var(--bp-text-main);">${esc(order.customerName)}</div>
          <div style="font-size:var(--bp-text-sm);margin-top:2px;"><a href="tel:${esc(order.customerPhone)}" style="color:var(--bp-primary);text-decoration:none;">📞 +91 ${esc(order.customerPhone)}</a></div>
          <div style="font-size:var(--bp-text-sm);color:var(--bp-text-secondary);margin-top:4px;">📍 ${esc(order.deliveryAddress || '—')}</div>
        </div>
        <div style="background:var(--bp-bg-elevated);padding:var(--bp-space-4);border-radius:var(--bp-radius-md);border:1px solid var(--bp-border);">
          <h4 style="margin:0 0 8px;font-size:var(--bp-text-sm);color:var(--bp-primary);">Payment &amp; Totals</h4>
          <div style="font-size:var(--bp-text-sm);">Payment Status: <b style="color:${order.paymentStatus === 'paid' ? 'var(--bp-success)' : 'var(--bp-warning)'}">${(order.paymentStatus || 'pending').toUpperCase()}</b></div>
          <div style="font-size:var(--bp-text-sm);margin-top:4px;">Payment Method: <b>${esc(order.paymentMethod || 'Online / COD')}</b></div>
          <div style="font-size:var(--bp-text-lg);font-weight:800;color:var(--bp-text-main);margin-top:6px;">Total: ₹${order.totalAmount}</div>
        </div>
      </div>

      <div style="margin-bottom:var(--bp-space-6);">
        <h4 style="margin:0 0 10px;font-size:var(--bp-text-sm);color:var(--bp-text-main);">Ordered Items</h4>
        <div style="background:var(--bp-bg-elevated);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);overflow:hidden;">
          <table style="width:100%;border-collapse:collapse;font-size:var(--bp-text-sm);">
            <thead>
              <tr style="background:var(--bp-bg-card);border-bottom:1px solid var(--bp-border);text-align:left;color:var(--bp-text-muted);">
                <th style="padding:10px 12px;">Item</th>
                <th style="padding:10px 12px;">Price</th>
                <th style="padding:10px 12px;">Quantity</th>
                <th style="padding:10px 12px;text-align:right;">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              ${(order.items || []).map(i => `
                <tr style="border-bottom:1px solid var(--bp-border);">
                  <td style="padding:10px 12px;color:var(--bp-text-main);font-weight:600;">${esc(i.name)}</td>
                  <td style="padding:10px 12px;color:var(--bp-text-secondary);">₹${i.price}</td>
                  <td style="padding:10px 12px;color:var(--bp-text-secondary);">${i.quantity}</td>
                  <td style="padding:10px 12px;text-align:right;font-weight:700;color:var(--bp-text-main);">₹${i.price * i.quantity}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <form id="orderFulfilmentForm" style="display:flex;flex-direction:column;gap:var(--bp-space-4);background:var(--bp-bg-elevated);padding:var(--bp-space-5);border-radius:var(--bp-radius-md);border:1px solid var(--bp-border);">
        <h4 style="margin:0;font-size:var(--bp-text-base);color:var(--bp-text-main);">Fulfilment &amp; Status Control</h4>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--bp-space-4);">
          <label class="input-label" style="font-size:var(--bp-text-xs);">Order Status
            <select name="status" id="modalOrderStatus" style="width:100%;padding:10px;margin-top:4px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);font-size:var(--bp-text-sm);">
              <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
              <option value="confirmed" ${order.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
              <option value="processing" ${order.status === 'processing' ? 'selected' : ''}>Processing</option>
              <option value="ready" ${order.status === 'ready' ? 'selected' : ''}>Ready for Dispatch</option>
              <option value="dispatched" ${order.status === 'dispatched' ? 'selected' : ''}>Dispatched</option>
              <option value="delivered" ${order.status === 'delivered' ? 'selected' : ''}>Delivered</option>
              <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
          </label>

          <label class="input-label" style="font-size:var(--bp-text-xs);">Fulfilment Warehouse
            <select name="warehouseId" id="modalWarehouseId" style="width:100%;padding:10px;margin-top:4px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);font-size:var(--bp-text-sm);">
              <option value="">— Select Warehouse —</option>
              ${warehouses.map(w => `<option value="${esc(w.id)}" ${order.fulfilmentWarehouseId === w.id ? 'selected' : ''}>${esc(w.name)} (${esc(w.code)})</option>`).join('')}
            </select>
          </label>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:var(--bp-space-4);">
          <label class="input-label" style="font-size:var(--bp-text-xs);">Courier / Carrier
            <input name="carrier" id="modalCarrier" value="${esc(order.carrier || '')}" placeholder="e.g. Delhivery / Bluedart" style="width:100%;padding:10px;margin-top:4px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);font-size:var(--bp-text-sm);">
          </label>
          <label class="input-label" style="font-size:var(--bp-text-xs);">Tracking Number
            <input name="trackingNumber" id="modalTrackingNumber" value="${esc(order.trackingNumber || '')}" placeholder="e.g. TRK9832145" style="width:100%;padding:10px;margin-top:4px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);font-size:var(--bp-text-sm);">
          </label>
        </div>

        <label class="input-label" style="font-size:var(--bp-text-xs);">Cancellation / Status Reason (Required if cancelled)
          <input name="reason" id="modalReason" value="${esc(order.cancellationReason || '')}" placeholder="Reason for status change or cancellation..." style="width:100%;padding:10px;margin-top:4px;background:var(--bp-bg-input);border:1px solid var(--bp-border);border-radius:var(--bp-radius-md);color:var(--bp-text-main);font-size:var(--bp-text-sm);">
        </label>

        ${Array.isArray(order.statusHistory) && order.statusHistory.length > 0 ? `
          <div style="font-size:var(--bp-text-xs);color:var(--bp-text-muted);margin-top:4px;">
            <strong>Status Timeline:</strong>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
              ${order.statusHistory.map(h => `<span class="badge badge-neutral" style="font-size:11px;">${esc(h.status)} (${new Date(h.timestamp).toLocaleTimeString()})</span>`).join('')}
            </div>
          </div>
        ` : ''}

        <div class="form-message" id="modalOrderMsg" role="status"></div>

        <div style="display:flex;justify-content:flex-end;gap:var(--bp-space-3);margin-top:var(--bp-space-2);">
          <button type="button" class="btn-ghost btn-sm" onclick="document.getElementById('orderDetailModal').style.display='none'">Close</button>
          <button type="submit" class="btn-primary btn-sm">Save Fulfilment &amp; Status</button>
        </div>
      </form>
    `;

    document.getElementById('orderFulfilmentForm').onsubmit = async (e) => {
      e.preventDefault();
      const msgEl = document.getElementById('modalOrderMsg');
      msgEl.textContent = '';
      const status = document.getElementById('modalOrderStatus').value;
      const warehouseId = document.getElementById('modalWarehouseId').value;
      const carrier = document.getElementById('modalCarrier').value;
      const trackingNumber = document.getElementById('modalTrackingNumber').value;
      const reason = document.getElementById('modalReason').value;

      try {
        // If warehouse changed, update warehouse first if needed
        if (warehouseId && warehouseId !== order.fulfilmentWarehouseId) {
          const whRes = await fetch(`${API}/owner/orders/${orderId}/fulfilment`, {
            method: 'PATCH',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
            body: JSON.stringify({ warehouseId })
          });
          const whResData = await whRes.json();
          if (!whRes.ok) throw new Error(whResData.error || 'Failed to update fulfillment warehouse');
        }

        // Update status & tracking
        const res = await fetch(`${API}/owner/orders/${orderId}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${currentSessionToken}` },
          body: JSON.stringify({ status, carrier, trackingNumber, reason })
        });
        const resData = await res.json();
        if (!res.ok) throw new Error(resData.error || 'Failed to update order status');

        msgEl.textContent = 'Order updated successfully!';
        msgEl.className = 'form-message success show';

        // Refresh orders data in background
        await loadDashboardData();
        setTimeout(() => {
          modal.style.display = 'none';
          loadOrdersSection();
        }, 1000);
      } catch (err) {
        msgEl.textContent = err.message;
        msgEl.className = 'form-message error show';
      }
    };

  } catch (err) {
    content.innerHTML = `<div style="color:var(--bp-danger);padding:20px;">Failed to load order details: ${esc(err.message)}</div>`;
  }
}
