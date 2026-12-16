// Default to same-origin requests; the Vite dev/preview server proxies /api to FastAPI.
// Set VITE_API_BASE_URL only when the deployed API lives on a separate public origin.
const BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

let accessToken = null;
export function setAccessToken(token) {
  accessToken = token;
}
export function getAccessToken() {
  return accessToken;
}

async function parseBody(response) {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function toError(status, body) {
  const message =
    (body && body.error && body.error.message) ||
    (body && body.detail) ||
    `Request failed (${status})`;
  const error = new Error(message);
  error.status = status;
  error.code = body && body.error ? body.error.code : null;
  return error;
}

async function rawRequest(path, { method = "GET", body, headers = {}, retry = true } = {}) {
  const hasBody = body !== undefined && body !== null;
  const response = await fetch(`${BASE}${path}`, {
    method,
    credentials: "include",
    headers: {
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: hasBody ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401 && retry && !path.startsWith("/api/v1/auth/")) {
    const refreshed = await rawRequest("/api/v1/auth/refresh", { method: "POST", retry: false });
    if (refreshed.ok) {
      const data = await parseBody(refreshed);
      if (data && data.access_token) setAccessToken(data.access_token);
      return rawRequest(path, { method, body, headers, retry: false });
    }
  }
  return response;
}

export async function request(path, options = {}) {
  const response = await rawRequest(path, options);
  const body = await parseBody(response);
  if (!response.ok) throw toError(response.status, body);
  return body;
}

export async function download(path, filename) {
  const response = await rawRequest(path);
  if (!response.ok) throw toError(response.status, await parseBody(response));
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

// ---- resource services (the only place that knows URLs) ----

export const authApi = {
  register: (data) => request("/api/v1/auth/register", { method: "POST", body: data }),
  login: (data) => request("/api/v1/auth/login", { method: "POST", body: data }),
  refresh: () => request("/api/v1/auth/refresh", { method: "POST" }),
  logout: () => request("/api/v1/auth/logout", { method: "POST" }),
  verifyEmail: (token) => request("/api/v1/auth/email/verify", { method: "POST", body: { token } }),
  resendVerification: () => request("/api/v1/auth/email/resend-verification", { method: "POST" }),
  forgotPassword: (email) => request("/api/v1/auth/password/forgot", { method: "POST", body: { email } }),
  resetPassword: (data) => request("/api/v1/auth/password/reset", { method: "POST", body: data }),
  changePassword: (data) => request("/api/v1/auth/password/change", { method: "POST", body: data }),
  requestOtp: (email) => request("/api/v1/auth/otp/request", { method: "POST", body: { email } }),
  verifyOtp: (data) => request("/api/v1/auth/otp/verify", { method: "POST", body: data }),
  sessions: () => request("/api/v1/auth/sessions"),
  revokeSession: (id) => request(`/api/v1/auth/sessions/${id}`, { method: "DELETE" }),
  me: () => request("/api/v1/users/me"),
  updateMe: (data) => request("/api/v1/users/me", { method: "PATCH", body: data }),
  exportData: () => download("/api/v1/users/me/export", "paysplit-export.json"),
};

export const walletsApi = {
  list: () => request("/api/v1/wallets?limit=100"),
  summary: (id) => request(`/api/v1/wallets/${encodeURIComponent(id)}/summary`),
  create: (data) => request("/api/v1/wallets", { method: "POST", body: data }),
  update: (id, data) => request(`/api/v1/wallets/${id}`, { method: "PATCH", body: data }),
};

export const beneficiariesApi = {
  list: () => request("/api/v1/beneficiaries?limit=100"),
  get: (id) => request(`/api/v1/beneficiaries/${encodeURIComponent(id)}`),
  summary: (id, params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
    });
    const suffix = query.toString();
    return request(`/api/v1/beneficiaries/${encodeURIComponent(id)}/summary${suffix ? `?${suffix}` : ""}`);
  },
  create: (data) => request("/api/v1/beneficiaries", { method: "POST", body: data }),
  update: (id, data) => request(`/api/v1/beneficiaries/${id}`, { method: "PATCH", body: data }),
  deactivate: (id) => request(`/api/v1/beneficiaries/${id}`, { method: "DELETE" }),
};

export const incomeApi = {
  sources: () => request("/api/v1/income-sources?limit=100"),
  createSource: (data) => request("/api/v1/income-sources", { method: "POST", body: data }),
  simulate: (data) => request("/api/v1/income-events/simulate", { method: "POST", body: data }),
  hepaidAccount: () => request("/api/v1/income-sources/hepaid/virtual-account"),
  createHePaidAccount: (data) => request("/api/v1/income-sources/hepaid/virtual-account", { method: "POST", body: data }),
};

export const paymentsApi = {
  banks: () => request("/api/v1/payments/hepaid/banks"),
  resolveHePaidAccount: (data) => request("/api/v1/payments/hepaid/resolve-account", { method: "POST", body: data }),
};

export const rulesApi = {
  list: () => request("/api/v1/split-rules?limit=100"),
  create: (data) => request("/api/v1/split-rules", { method: "POST", body: data }),
  update: (id, data) => request(`/api/v1/split-rules/${id}`, { method: "PATCH", body: data }),
  deactivate: (id) => request(`/api/v1/split-rules/${id}`, { method: "DELETE" }),
  preview: (data) => request("/api/v1/split-rules/preview", { method: "POST", body: data }),
};

export const executionsApi = {
  create: (data, idempotencyKey) =>
    request("/api/v1/executions", {
      method: "POST",
      body: data,
      headers: { "Idempotency-Key": idempotencyKey },
    }),
  list: () => request("/api/v1/executions?limit=20"),
  get: (id) => request(`/api/v1/executions/${id}`),
  retry: (id) => request(`/api/v1/executions/${id}/retry`, { method: "POST" }),
};

export const adminApi = {
  me: () => request("/api/v1/admin/me"),
  overview: () => request("/api/v1/admin/overview"),
  transactions: ({ search = "", status = "", limit = 20, offset = 0 } = {}) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (search) params.set("search", search);
    if (status) params.set("status", status);
    return request(`/api/v1/admin/transactions?${params.toString()}`);
  },
  destinations: ({ search = "", kind = "all", status = "", limit = 20, offset = 0 } = {}) => {
    const params = new URLSearchParams({ kind, limit: String(limit), offset: String(offset) });
    if (search) params.set("search", search);
    if (status) params.set("status", status);
    return request(`/api/v1/admin/destinations?${params.toString()}`);
  },
  splitRules: ({ search = "", status = "all", limit = 20, offset = 0 } = {}) => {
    const params = new URLSearchParams({ status, limit: String(limit), offset: String(offset) });
    if (search) params.set("search", search);
    return request(`/api/v1/admin/split-rules?${params.toString()}`);
  },
  users: ({ search = "", verification = "", limit = 10, offset = 0 } = {}) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (search) params.set("search", search);
    if (verification) params.set("verification", verification);
    return request(`/api/v1/admin/users?${params.toString()}`);
  },
  userDetail: (id) => request(`/api/v1/admin/users/${encodeURIComponent(id)}`),
  userTransactions: (id, { search = "", limit = 10, offset = 0 } = {}) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (search) params.set("search", search);
    return request(`/api/v1/admin/users/${encodeURIComponent(id)}/transactions?${params.toString()}`);
  },
  userSplits: (id) => request(`/api/v1/admin/users/${encodeURIComponent(id)}/splits`),
  userWallets: (id) => request(`/api/v1/admin/users/${encodeURIComponent(id)}/wallets`),
  userBeneficiaries: (id) => request(`/api/v1/admin/users/${encodeURIComponent(id)}/beneficiaries`),
  salaryPreview: (id, incomeEventId) =>
    request(`/api/v1/admin/users/${encodeURIComponent(id)}/salary-preview?income_event_id=${encodeURIComponent(incomeEventId)}`),
  paySalary: (id, data, idempotencyKey) =>
    request(`/api/v1/admin/users/${encodeURIComponent(id)}/pay-salary`, {
      method: "POST",
      body: data,
      headers: { "Idempotency-Key": idempotencyKey },
    }),
};

export const opsApi = {
  dashboard: () => request("/api/v1/dashboard/summary"),
  transactionList: ({ status = "", search = "", limit = 100, offset = 0 } = {}) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (status) params.set("status", status);
    if (search) params.set("search", search);
    return request(`/api/v1/transactions?${params.toString()}`);
  },
  transactions: (query = "") => request(`/api/v1/transactions?limit=20${query}`),
  transaction: (id) => request(`/api/v1/transactions/${id}`),
  receipt: (id, format = "csv") => download(`/api/v1/transactions/${id}/receipt?format=${format}`, `receipt.${format}`),
  statement: (format = "csv") => download(`/api/v1/statements?format=${format}`, `statement.${format}`),
  notifications: () => request("/api/v1/notifications?limit=50"),
  markNotificationRead: (id) => request(`/api/v1/notifications/${id}`, { method: "PATCH" }),
  kycStatus: () => request("/api/v1/kyc/status"),
  startKyc: () => request("/api/v1/kyc/sessions", { method: "POST" }),
  markKycSubmitted: (id) => request(`/api/v1/kyc/sessions/${id}/submitted`, { method: "POST" }),
};
