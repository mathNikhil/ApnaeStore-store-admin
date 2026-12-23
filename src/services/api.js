const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5002';

const getToken = () => localStorage.getItem('storeAdminToken');

const apiRequest = async (endpoint, method = 'GET', data = null) => {
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
        },
    };

    const token = getToken();
    if (token) {
        options.headers['Authorization'] = `Bearer ${token}`;
    }

    if (data) {
        options.body = JSON.stringify(data);
    }

    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, options);
        const result = await response.json();

        // ✅ A 401 here means this session has been invalidated server-side
        // (kicked out by a newer login, or expired from being idle too
        // long) — not just "this one request failed." Clear local session
        // state and bounce back to login (preserving ?store= so the login
        // screen still knows which store this is) rather than leaving the
        // app sitting in a half-authenticated state.
        const isLoginCall = endpoint === '/api/store-admin/login' || endpoint.startsWith('/api/store-admin/staff-email-login') || endpoint.startsWith('/api/store-admin/staff-login') || endpoint.startsWith('/api/store-admin/staff-google-login');
        if (response.status === 401 && !isLoginCall) {
            localStorage.removeItem('storeAdminToken');
            localStorage.removeItem('storeAdminUser');
            localStorage.removeItem('currentStoreId');
            localStorage.removeItem('currentStoreName');
            const subdomain = localStorage.getItem('currentStoreSubdomain');
            localStorage.removeItem('currentStoreSubdomain');
            window.location.href = subdomain ? `/login?store=${subdomain}` : '/login';
            throw new Error(result.error || result.message || 'Session expired');
        }

        if (!response.ok) {
            const err = new Error(result.error || result.message || 'Something went wrong');
            err.status = response.status;
            err.code = result.code;      // e.g. RISK_REVIEW_REQUIRED
            err.flags = result.flags;
            throw err;
        }
        return result;
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
};

// Store Admin APIs
export const storeAdminAPI = {
    getLoginSettings: (storeId) => apiRequest(`/api/store/${storeId}/admin/staff/login-settings`),
    setLoginSettings: (storeId, companyLogin) =>
        apiRequest(`/api/store/${storeId}/admin/staff/login-settings`, 'PATCH', { companyLogin }),
    getStaffOutlets: (storeId) => apiRequest(`/api/store/${storeId}/admin/staff/outlets`),
    saveStaffAccess: (storeId, staffId, body) =>
        apiRequest(`/api/store/${storeId}/admin/staff/${staffId}/access`, 'PATCH', body),
    changeMyPassword: (storeId, currentPassword, newPassword) =>
        apiRequest(`/api/store/${storeId}/admin/staff/me/password`, 'POST', { currentPassword, newPassword }),
    // Orders
    getOrders: (storeId, params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/api/store/${storeId}/admin/orders?${query}`);
    },
    getOrder: (storeId, orderId) => 
        apiRequest(`/api/store/${storeId}/admin/orders/${orderId}`),
    updateOrderStatus: (storeId, orderId, status, note, overrideRisk = false) => 
        apiRequest(`/api/store/${storeId}/admin/orders/${orderId}/status`, 'PUT', { status, note, ...(overrideRisk ? { overrideRisk: true } : {}) }),
    // Reports page: one call returns everything (product or service version)
    getAnalytics: (storeId, params = {}) =>
        apiRequest(`/api/store/${storeId}/admin/analytics?${new URLSearchParams(params).toString()}`),
    getRepeatCustomers: (storeId, params = {}) =>
        apiRequest(`/api/store/${storeId}/admin/analytics/repeat-customers?${new URLSearchParams(params).toString()}`),
    getOrderStats: (storeId) =>
        apiRequest(`/api/store/${storeId}/admin/orders/stats`),

    getVisitors: (storeId, params = {}) =>
        apiRequest(`/api/store/${storeId}/admin/analytics/visitors?${new URLSearchParams(params).toString()}`),
    createTaggedLink: (storeId, input) =>
        apiRequest(`/api/store/${storeId}/admin/analytics/visitors/tagged-links`, 'POST', input),
    getStoreInfo: (storeId) => apiRequest(`/api/store/${storeId}/admin/store-info`),
    connectClarity: (storeId, input) =>
        apiRequest(`/api/store/${storeId}/admin/store-info/clarity`, 'PUT', { input }),
    disconnectClarity: (storeId) =>
        apiRequest(`/api/store/${storeId}/admin/store-info/clarity`, 'DELETE'),

    // Rentals
    getRentalMeta: (storeId) => apiRequest(`/api/store/${storeId}/admin/rentals/meta`),
    getRentals: (storeId, params = {}) => apiRequest(`/api/store/${storeId}/admin/rentals?${new URLSearchParams(params).toString()}`),
    getRental: (storeId, id) => apiRequest(`/api/store/${storeId}/admin/rentals/${id}`),
    confirmRental: (storeId, id) => apiRequest(`/api/store/${storeId}/admin/rentals/${id}/confirm`, 'POST', {}),
    declineRental: (storeId, id, reason) => apiRequest(`/api/store/${storeId}/admin/rentals/${id}/decline`, 'POST', { reason }),
    receiveRentalLedger: (storeId, id, ledgerId, body) => apiRequest(`/api/store/${storeId}/admin/rentals/${id}/ledger/${ledgerId}/received`, 'POST', body),
    rentalAction: (storeId, id, action, body = {}) => apiRequest(`/api/store/${storeId}/admin/rentals/${id}/${action}`, 'POST', body),
    getRentalStock: (storeId, q = {}) => apiRequest(`/api/store/${storeId}/admin/rentals/stock?${new URLSearchParams(Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v != null)))}`),
    setRentalThresholds: (storeId, body) => apiRequest(`/api/store/${storeId}/admin/rentals/thresholds`, 'PUT', body),
    getRentalCalendar: (storeId, q) => apiRequest(`/api/store/${storeId}/admin/rentals/calendar?${new URLSearchParams(q).toString()}`),
    addRentalBlock: (storeId, body) => apiRequest(`/api/store/${storeId}/admin/rentals/blocks`, 'POST', body),
    removeRentalBlock: (storeId, id) => apiRequest(`/api/store/${storeId}/admin/rentals/blocks/${id}`, 'DELETE'),
    getRentalUnits: (storeId) => apiRequest(`/api/store/${storeId}/admin/rentals/units`),
    addRentalUnits: (storeId, body) => apiRequest(`/api/store/${storeId}/admin/rentals/units`, 'POST', body),
    setRentalUnitActive: (storeId, unitId, active) => apiRequest(`/api/store/${storeId}/admin/rentals/units/${unitId}`, 'PATCH', { active }),

    // Appointments
    getAppointments: (storeId, date) =>
        apiRequest(`/api/store/${storeId}/admin/appointments?date=${date}`),
    updateAppointmentStatus: (storeId, bookingId, status) =>
        apiRequest(`/api/store/${storeId}/admin/appointments/${bookingId}/status`, 'PATCH', { status }),

    // Returns
    getReturns: (storeId) =>
        apiRequest(`/api/store/${storeId}/admin/returns`),
    getReturnStats: (storeId) =>
        apiRequest(`/api/store/${storeId}/admin/returns/stats`),
    getReturnById: (storeId, returnId) =>
        apiRequest(`/api/store/${storeId}/admin/returns/${returnId}`),
    approveReturn: (storeId, returnId, data) =>
        apiRequest(`/api/store/${storeId}/admin/returns/${returnId}/approve`, 'PUT', data),
    rejectReturn: (storeId, returnId, rejectReason) =>
        apiRequest(`/api/store/${storeId}/admin/returns/${returnId}/reject`, 'PUT', { rejectReason }),
    updateReturnStatus: (storeId, returnId, status) =>
        apiRequest(`/api/store/${storeId}/admin/returns/${returnId}/status`, 'PUT', { status }),

    // Courier tracking
    addTracking: (storeId, orderId, courierName, trackingNumber, courierNotes) =>
        apiRequest(`/api/store/${storeId}/admin/orders/${orderId}/tracking`, 'POST', { courierName, trackingNumber, courierNotes }),
    getTracking: (storeId, orderId) =>
        apiRequest(`/api/store/${storeId}/admin/orders/${orderId}/tracking`),
    refreshTracking: (storeId, orderId) =>
        apiRequest(`/api/store/${storeId}/admin/orders/${orderId}/tracking/refresh`, 'POST'),

    // Courier list (tenant's own, self-service)
    getCouriers: (storeId) =>
        apiRequest(`/api/store/${storeId}/admin/couriers`),
    addCourier: (storeId, courierName, trackingUrlTemplate) =>
        apiRequest(`/api/store/${storeId}/admin/couriers`, 'POST', { courierName, trackingUrlTemplate }),
    deleteCourier: (storeId, courierId) =>
        apiRequest(`/api/store/${storeId}/admin/couriers/${courierId}`, 'DELETE'),
    
    // Customers
    getCustomers: (storeId, params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/api/store/${storeId}/admin/customers?${query}`);
    },

    // Coupons & Promos
    getCoupons: (storeId, params = {}) => {
        const query = new URLSearchParams(params).toString();
        return apiRequest(`/api/store/${storeId}/admin/coupons?${query}`);
    },
    getCoupon: (storeId, id) =>
        apiRequest(`/api/store/${storeId}/admin/coupons/${id}`),
    createCoupon: (storeId, data) =>
        apiRequest(`/api/store/${storeId}/admin/coupons`, 'POST', data),
    updateCoupon: (storeId, id, data) =>
        apiRequest(`/api/store/${storeId}/admin/coupons/${id}`, 'PUT', data),
    deleteCoupon: (storeId, id) =>
        apiRequest(`/api/store/${storeId}/admin/coupons/${id}`, 'DELETE'),
    disableCoupon: (storeId, id) =>
        apiRequest(`/api/store/${storeId}/admin/coupons/${id}/disable`, 'POST'),
};

// ✅ Store Admin auth — password-only, no OTP, no separate username. The
// store itself is already the identity (resolved by subdomain, from the
// URL this app was opened with). Replaces the earlier OTP-based approach:
// sharing OTPs with outsourced staff would have needed a third-party
// SMS/WhatsApp integration and isn't worth the cost for this use case.
export const storeAdminAuthAPI = {
    login: (subdomain, password) =>
        apiRequest('/api/store-admin/login', 'POST', { subdomain, password }),
    staffGoogleLogin: (subdomain, credential) =>
        apiRequest('/api/store-admin/staff-google-login', 'POST', { subdomain, credential }),
    staffLoginOptions: (subdomain) =>
        apiRequest(`/api/store-admin/staff-login-options?subdomain=${encodeURIComponent(subdomain)}`),
    staffEmailLogin: (subdomain, email, password) =>
        apiRequest('/api/store-admin/staff-email-login', 'POST', { subdomain, email, password }),
    staffLogin: (subdomain, phone, pin) =>
        apiRequest('/api/store-admin/staff-login', 'POST', { subdomain, phone, pin }),
    logout: (storeId) =>
        apiRequest('/api/store-admin/logout', 'POST', { storeId }),
    staffLogout: (staffId, token) =>
        apiRequest('/api/store-admin/staff-logout', 'POST', { staffId, token }),
};
