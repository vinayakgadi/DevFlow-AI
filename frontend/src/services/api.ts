import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1']);

export function resolveApiBaseUrl(
  configuredUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'
): string {
  const trimmed = configuredUrl.trim().replace(/\/+$/, '');
  if (typeof window === 'undefined') return trimmed;

  try {
    const parsed = new URL(trimmed);
    const pageHost = window.location.hostname;
    if (
      LOOPBACK_HOSTS.has(parsed.hostname) &&
      LOOPBACK_HOSTS.has(pageHost) &&
      parsed.hostname !== pageHost
    ) {
      parsed.hostname = pageHost;
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // Preserve relative or non-URL paths untouched
  }

  return trimmed;
}

export function createNormalizedApiError(
  error: AxiosError<any>,
  fallback = 'An unexpected error occurred'
): Error & { response?: AxiosError['response']; status?: number } {
  const data = error.response?.data;
  const status = error.response?.status;
  const baseMsg =
    data?.error?.message ||
    data?.message ||
    error.message ||
    fallback;

  let finalMsg = baseMsg;
  if (status && status < 500 && Array.isArray(data?.error?.details) && data.error.details.length > 0) {
    const firstDetail = data.error.details[0]?.message;
    if (firstDetail && !baseMsg.includes(firstDetail)) {
      finalMsg = `${baseMsg}: ${firstDetail}`;
    }
  }

  const normalized = new Error(finalMsg) as Error & {
    response?: AxiosError['response'];
    status?: number;
  };
  normalized.response = error.response;
  normalized.status = status;
  return normalized;
}

const baseURL = resolveApiBaseUrl();

// In-memory token store (Never stored in localStorage to prevent XSS exfiltration)
let memoryAccessToken: string | null = null;

export function getAccessToken(): string | null {
  return memoryAccessToken;
}

export function setAccessToken(token: string | null): void {
  memoryAccessToken = token;
}

export const apiClient = axios.create({
  baseURL,
  timeout: 10000,
  withCredentials: true, // Required for HttpOnly refresh token cookie
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to attach Bearer token
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (memoryAccessToken && config.headers) {
      config.headers.Authorization = `Bearer ${memoryAccessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Concurrency queue for token refreshing
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: any) => void;
  reject: (reason?: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Response interceptor with automatic 401 refresh rotation
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<any>) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // If request failed with 401 and wasn't already retried
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      // Don't intercept 401 from login, register, or refresh endpoints
      if (
        originalRequest.url?.includes('/auth/login') ||
        originalRequest.url?.includes('/auth/register') ||
        originalRequest.url?.includes('/auth/refresh')
      ) {
        return Promise.reject(createNormalizedApiError(error, 'Authentication error'));
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${token}`;
            }
            return apiClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Attempt token rotation via HttpOnly cookie
        const { data } = await axios.post(
          `${baseURL}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        const newAccessToken = data.data.accessToken;
        setAccessToken(newAccessToken);
        processQueue(null, newAccessToken);

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        }
        return apiClient(originalRequest);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        setAccessToken(null);
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(createNormalizedApiError(error));
  }
);
