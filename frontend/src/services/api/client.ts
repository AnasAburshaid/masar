import { env } from '@/config/env';
import type { RequestOptions } from '@/types/api';
import { ApiError } from './errors';

const MAX_CACHE_ENTRIES = 250;

function getInvalidationPrefixes(cleanPath: string): string[] | 'all' {
  if (cleanPath.startsWith('/auth') || cleanPath.includes('/proposals/')) {
    return 'all';
  }
  if (
    cleanPath.startsWith('/journeys') ||
    cleanPath.startsWith('/sections') ||
    cleanPath.startsWith('/topics') ||
    cleanPath.startsWith('/objectives') ||
    cleanPath.startsWith('/requirements') ||
    cleanPath.startsWith('/notes')
  ) {
    return [
      '/journeys',
      '/sections',
      '/topics',
      '/objectives',
      '/requirements',
      '/notes',
      '/recommendations',
      '/revision',
      '/assessments',
    ];
  }
  if (cleanPath.startsWith('/profile') || cleanPath.startsWith('/documents')) {
    return ['/profile', '/documents', '/recommendations'];
  }
  if (cleanPath.startsWith('/notifications')) {
    return ['/notifications'];
  }
  if (cleanPath.startsWith('/revision')) {
    return ['/revision', '/notifications', '/assessments'];
  }
  if (cleanPath.startsWith('/assessments')) {
    return ['/assessments', '/revision', '/notifications'];
  }
  if (cleanPath.startsWith('/conversations')) {
    return ['/conversations'];
  }
  const firstSegment = cleanPath.split('/').filter(Boolean)[0];
  return firstSegment ? [`/${firstSegment}`] : 'all';
}

/**
 * Reusable HTTP client for communicating with the Masar FastAPI backend.
 */
export class ApiClient {
  private readonly baseUrl: string;
  private readonly defaultGetTtlMs: number;
  private tokenProvider: (() => string | null) | null = null;
  private readonly inFlightGets = new Map<string, Promise<unknown>>();
  private readonly getCache = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(baseUrl: string = env.apiUrl, defaultGetTtlMs = 0) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.defaultGetTtlMs = defaultGetTtlMs;
  }

  /**
   * Set a dynamic token provider for authenticated requests.
   */
  public setTokenProvider(provider: () => string | null): void {
    this.tokenProvider = provider;
  }

  /**
   * Clear all cached GET responses and in-flight entries (called on auth state change).
   */
  public clearCache(): void {
    this.getCache.clear();
    this.inFlightGets.clear();
  }

  private invalidateCacheForMutation(path: string): void {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const prefixes = getInvalidationPrefixes(cleanPath);
    if (prefixes === 'all') {
      this.getCache.clear();
      return;
    }
    for (const key of this.getCache.keys()) {
      const separatorIdx = key.indexOf('::');
      const urlStr = separatorIdx >= 0 ? key.slice(separatorIdx + 2) : key;
      try {
        const pathname = new URL(urlStr).pathname;
        if (prefixes.some((prefix) => pathname.startsWith(prefix))) {
          this.getCache.delete(key);
        }
      } catch {
        this.getCache.delete(key);
      }
    }
  }

  /**
   * Resolve an absolute or relative path to a full URL with query parameters.
   */
  private buildUrl(path: string, params?: Record<string, string | number | boolean | undefined>): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.baseUrl}${cleanPath}`);

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          url.searchParams.append(key, String(value));
        }
      });
    }

    return url.toString();
  }

  /**
   * Perform fetch with auth header injection, timeout handling, and structured ApiError mapping.
   */
  private async fetchRaw(
    path: string,
    options: RequestOptions = {},
    defaultAccept = 'application/json'
  ): Promise<Response> {
    const {
      params,
      token,
      headers,
      timeoutMs = 120_000,
      signal,
      cacheTtlMs: _ignoredTtl,
      forceRefresh: _ignoredForce,
      dedupe: _ignoredDedupe,
      ...restOptions
    } = options;
    void _ignoredTtl;
    void _ignoredForce;
    void _ignoredDedupe;

    const url = this.buildUrl(path, params);
    const authToken = token !== undefined ? token : this.tokenProvider?.();

    const requestHeaders = new Headers(headers);
    if (
      restOptions.body !== undefined &&
      !requestHeaders.has('Content-Type') &&
      !(restOptions.body instanceof FormData)
    ) {
      requestHeaders.set('Content-Type', 'application/json');
    }

    if (!requestHeaders.has('Accept')) {
      requestHeaders.set('Accept', defaultAccept);
    }

    if (authToken && !requestHeaders.has('Authorization')) {
      requestHeaders.set('Authorization', `Bearer ${authToken}`);
    }

    const controller = !signal && timeoutMs > 0 ? new AbortController() : null;
    let didTimeout = false;
    const timerId = controller
      ? setTimeout(() => {
          didTimeout = true;
          controller.abort();
        }, timeoutMs)
      : null;

    let response: Response;
    try {
      response = await fetch(url, {
        ...restOptions,
        signal: signal ?? controller?.signal,
        headers: requestHeaders,
      });
    } catch (networkErr) {
      if (didTimeout) {
        const timeoutErr = new Error('Request timed out');
        timeoutErr.name = 'TimeoutError';
        throw ApiError.networkError(timeoutErr);
      }
      throw ApiError.networkError(networkErr);
    } finally {
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    }

    if (!response.ok) {
      throw await ApiError.fromResponse(response);
    }

    return response;
  }

  /**
   * Execute an HTTP request with centralized authentication, dedupe, caching, and error mapping.
   */
  public async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const {
      params,
      token,
      signal,
      cacheTtlMs,
      forceRefresh = false,
      dedupe = true,
      ...restOptions
    } = options;
    const url = this.buildUrl(path, params);
    const method = (restOptions.method || 'GET').toUpperCase();
    const authToken = token !== undefined ? token : this.tokenProvider?.();

    const effectiveTtl =
      method === 'GET' ? (cacheTtlMs !== undefined ? cacheTtlMs : this.defaultGetTtlMs) : 0;
    const cacheKey = `${authToken ?? 'anon'}::${url}`;

    if (method === 'GET' && !forceRefresh && effectiveTtl > 0) {
      const cached = this.getCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value as T;
      }
      if (cached) {
        this.getCache.delete(cacheKey);
      }
    }

    if (method === 'GET' && dedupe && !signal) {
      const pending = this.inFlightGets.get(cacheKey);
      if (pending) {
        return pending as Promise<T>;
      }
    }

    const executeFetch = async (): Promise<T> => {
      const response = await this.fetchRaw(path, options, 'application/json');

      if (method !== 'GET') {
        this.invalidateCacheForMutation(path);
      }

      if (response.status === 204) {
        return undefined as unknown as T;
      }

      let parsed: T;
      try {
        parsed = (await response.json()) as T;
      } catch {
        parsed = undefined as unknown as T;
      }

      if (method === 'GET' && effectiveTtl > 0) {
        if (this.getCache.size >= MAX_CACHE_ENTRIES) {
          const firstKey = this.getCache.keys().next().value;
          if (firstKey !== undefined) this.getCache.delete(firstKey);
        }
        this.getCache.set(cacheKey, {
          value: parsed,
          expiresAt: Date.now() + effectiveTtl,
        });
      }

      return parsed;
    };

    if (method === 'GET' && dedupe && !signal) {
      const promise = executeFetch().finally(() => {
        this.inFlightGets.delete(cacheKey);
      });
      this.inFlightGets.set(cacheKey, promise);
      return promise;
    }

    return executeFetch();
  }

  /**
   * Fetch a binary file response (such as PDF) while preserving error mapping and headers.
   */
  public async getBlob(
    path: string,
    options: RequestOptions = {}
  ): Promise<{ blob: Blob; contentDisposition: string | null }> {
    const response = await this.fetchRaw(
      path,
      { ...options, method: 'GET' },
      'application/pdf, */*'
    );
    return {
      blob: await response.blob(),
      contentDisposition: response.headers.get('Content-Disposition'),
    };
  }

  public get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  public post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    return this.request<T>(path, {
      ...options,
      method: 'POST',
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    return this.request<T>(path, {
      ...options,
      method: 'PUT',
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    return this.request<T>(path, {
      ...options,
      method: 'PATCH',
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  public delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

/**
 * Default singleton instance configured with environment settings.
 */
/**
 * Default singleton API client configured from centralized environment variables.
 * Uses in-flight request deduplication and short-lived mutation-invalidated GET caching.
 */
export const apiClient = new ApiClient(env.apiUrl, 20_000);
