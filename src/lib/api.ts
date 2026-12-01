export class ApiError extends Error {
  status: number;
  code?: string;
  field?: string | null;
  matches?: string[];

  constructor(
    message: string,
    status: number,
    options: { code?: string; field?: string | null; matches?: string[] } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = options.code;
    this.field = options.field ?? null;
    this.matches = options.matches;
  }
}

function cookie(name: string): string | null {
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) return decodeURIComponent(trimmed.slice(prefix.length));
  }
  return null;
}

async function ensureCsrfToken(): Promise<string | null> {
  let token = cookie('lantern_csrf');
  if (token) return token;
  try {
    await fetch('/api/auth/session', { credentials: 'include', headers: { Accept: 'application/json' } });
    token = cookie('lantern_csrf');
  } catch {
    /* the request that follows will report the network error */
  }
  return token;
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const token = await ensureCsrfToken();
    if (token) headers['X-CSRF-Token'] = token;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'include',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError('The server could not be reached. Check your connection and try again.', 0, {
      code: 'NETWORK',
    });
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const payload = (data ?? {}) as {
      error?: string;
      code?: string;
      field?: string | null;
      matches?: string[];
    };
    if (response.status === 401 && payload.code === 'AUTH_REQUIRED') {
      window.dispatchEvent(new CustomEvent('lantern:unauthorized'));
    }
    throw new ApiError(payload.error ?? 'The request could not be completed.', response.status, {
      code: payload.code,
      field: payload.field,
      matches: payload.matches,
    });
  }

  return data as T;
}

export interface ServerUser {
  id: string;
  email: string;
  name: string;
  bio: string;
  role: 'student' | 'faculty' | 'admin';
  requestedRole: 'student' | 'faculty' | 'admin' | null;
  status: 'pending_verification' | 'pending_approval' | 'active' | 'suspended';
  emailVerified: boolean;
  mustChangePassword: boolean;
  program: string | null;
  department: string;
  yearLevel: string | null;
  adviserId: string | null;
  createdAt: string;
}

export interface PendingProfile {
  id: string;
  name: string;
  bio: string;
  submittedAt: string;
}

export interface SessionResponse {
  user: ServerUser | null;
  pendingProfile: PendingProfile | null;
  csrfToken: string;
  sessionExpiresInDays: number;
}

export const sessionApi = {
  get: () => api<SessionResponse>('/api/auth/session'),
  login: (email: string, password: string, remember: boolean) =>
    api<SessionResponse & { user: ServerUser }>('/api/auth/login', {
      method: 'POST',
      body: { email, password, remember },
    }),
  signup: (body: {
    name: string;
    email: string;
    password: string;
    confirmPassword: string;
    roleRequest: 'student' | 'faculty';
    yearLevel?: string;
    program?: string;
    department?: string;
    terms: boolean;
  }) => api<{ message: string }>('/api/auth/signup', { method: 'POST', body }),
  verify: (token: string) =>
    api<SessionResponse & { user: ServerUser; message: string }>('/api/auth/verify-email', {
      method: 'POST',
      body: { token },
    }),
  resend: (email: string) =>
    api<{ message: string }>('/api/auth/resend-verification', { method: 'POST', body: { email } }),
  forgot: (email: string) =>
    api<{ message: string }>('/api/auth/forgot-password', { method: 'POST', body: { email } }),
  reset: (token: string, password: string, confirmPassword: string) =>
    api<SessionResponse & { user: ServerUser; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: { token, password, confirmPassword },
    }),
  logout: () => api<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  logoutAll: () => api<{ ok: true }>('/api/auth/logout-all', { method: 'POST' }),
};
