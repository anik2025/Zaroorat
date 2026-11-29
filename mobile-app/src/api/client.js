/**
 * KotaMitra Mobile API Client
 * Connects the React Native mobile app to the zero-dependency Node.js REST backend.
 */

const API_BASE_URL = 'http://localhost:4100/api';

class ApiClient {
  constructor() {
    this.token = null;
  }

  setToken(token) {
    this.token = token;
  }

  async request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(this.token ? { 'Authorization': `Bearer ${this.token}` } : {}),
      ...(options.headers || {})
    };

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || `API error: status ${response.status}`);
    }

    return data;
  }

  // ── Businesses & Discovery ────────────────────────────────────────────────
  async getBusinesses(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.request(`/businesses${query ? `?${query}` : ''}`);
  }

  async getBusinessCatalog(businessId) {
    return this.request(`/businesses/${businessId}/catalog`);
  }

  // ── Authentication & OTP ──────────────────────────────────────────────────
  async requestOtp(phone) {
    return this.request('/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ phone })
    });
  }

  async verifyOtp(phone, otp) {
    const data = await this.request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ phone, otp })
    });
    if (data.accessToken) {
      this.setToken(data.accessToken);
    }
    return data;
  }

  // ── Orders & Enquiries ────────────────────────────────────────────────────
  async createOrder(orderPayload) {
    return this.request('/orders', {
      method: 'POST',
      body: JSON.stringify(orderPayload),
      headers: { 'Origin': API_BASE_URL }
    });
  }

  async getCustomerOrders() {
    return this.request('/customer/orders');
  }

  async createEnquiry(enquiryPayload) {
    return this.request('/enquiries', {
      method: 'POST',
      body: JSON.stringify(enquiryPayload)
    });
  }

  // ── Business Owner ────────────────────────────────────────────────────────
  async getOwnerBusinesses() {
    return this.request('/owner/businesses');
  }

  async claimBusiness(businessId) {
    return this.request('/owner/claim', {
      method: 'POST',
      body: JSON.stringify({ businessId })
    });
  }

  async getOwnerCatalog(businessId) {
    return this.request(`/owner/catalog?businessId=${businessId}`);
  }

  async createCatalogItem(itemPayload) {
    return this.request('/owner/catalog', {
      method: 'POST',
      body: JSON.stringify(itemPayload)
    });
  }
}

export const apiClient = new ApiClient();
export default apiClient;
