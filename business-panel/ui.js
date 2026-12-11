/**
 * ZAROORAT Business Panel — Shared SaaS UI Components & API Helper
 * Reusable loading, empty, error/retry, toast, and 401-safe fetch helpers.
 */
(function () {
  const escHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (ch) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[ch])
    );

  function showToast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const icons = {
      success: '✓',
      error: '!',
      warning: '⚠',
      info: 'i'
    };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
    toast.innerHTML = `
      <span class="toast-icon" aria-hidden="true">${icons[type] || icons.info}</span>
      <span class="toast-message">${escHtml(message)}</span>
      <button type="button" class="toast-close" aria-label="Dismiss notification">×</button>
    `;

    const dismiss = () => {
      if (!toast.parentNode) return;
      toast.classList.add('toast-leaving');
      setTimeout(() => toast.remove(), 180);
    };

    toast.querySelector('.toast-close').addEventListener('click', dismiss);
    container.appendChild(toast);

    if (duration > 0) {
      setTimeout(dismiss, duration);
    }
  }

  function renderLoading(container, message = 'Loading data…') {
    if (!container) return;
    container.innerHTML = `
      <div class="loading-state" role="status" aria-live="polite">
        <div class="loading-spinner" aria-hidden="true"></div>
        <p class="loading-text">${escHtml(message)}</p>
        <div class="skeleton-rows" aria-hidden="true">
          <div class="skeleton-bar wide"></div>
          <div class="skeleton-bar medium"></div>
          <div class="skeleton-bar short"></div>
        </div>
      </div>
    `;
  }

  function renderEmptyState(container, { icon = '📭', title = 'Nothing here yet', description = '', actionText = '', onAction = null } = {}) {
    if (!container) return;
    const actionId = actionText && onAction ? `empty-action-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` : '';
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon" aria-hidden="true">${escHtml(icon)}</div>
        <h3>${escHtml(title)}</h3>
        ${description ? `<p>${escHtml(description)}</p>` : ''}
        ${actionText && onAction ? `<button type="button" class="btn-primary btn-sm" id="${actionId}" style="margin-top:var(--bp-space-4);">${escHtml(actionText)}</button>` : ''}
      </div>
    `;
    if (actionId && typeof onAction === 'function') {
      const btn = document.getElementById(actionId);
      if (btn) btn.addEventListener('click', onAction);
    }
  }

  function renderErrorState(container, message = 'Something went wrong.', onRetry = null) {
    if (!container) return;
    const retryId = onRetry ? `retry-btn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` : '';
    container.innerHTML = `
      <div class="error-state" role="alert">
        <div class="error-state-icon" aria-hidden="true">⚠</div>
        <div class="error-state-body">
          <h3>Unable to load data</h3>
          <p>${escHtml(message)}</p>
        </div>
        ${onRetry ? `<button type="button" class="btn-ghost btn-sm" id="${retryId}">↻ Retry</button>` : ''}
      </div>
    `;
    if (retryId && typeof onRetry === 'function') {
      const btn = document.getElementById(retryId);
      if (btn) btn.addEventListener('click', onRetry);
    }
  }

  async function apiFetch(url, options = {}) {
    const token = localStorage.getItem('zaroorat_owner_token') || '';
    const headers = Object.assign({}, options.headers || {});
    if (token && !headers.Authorization) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, Object.assign({ credentials: 'include' }, options, { headers }));

    if (res.status === 401) {
      if (typeof window.handleSessionExpired === 'function') {
        window.handleSessionExpired();
      }
      const err = new Error('Session expired. Please log in again.');
      err.status = 401;
      throw err;
    }

    let data = {};
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json().catch(() => ({}));
    }

    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  window.BPUI = {
    showToast,
    renderLoading,
    renderEmptyState,
    renderErrorState,
    apiFetch
  };
})();
