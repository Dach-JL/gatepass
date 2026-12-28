import type { ApiErrorResponse } from '@gatepass/shared';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

type TokenRefreshHandler = () => Promise<string | null>;

let onUnauthorizedRefresh: TokenRefreshHandler | null = null;

export function registerTokenRefreshHandler(handler: TokenRefreshHandler | null): void {
  onUnauthorizedRefresh = handler;
}

const REQUEST_TIMEOUT_MS = 60_000;

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  accessToken?: string | null,
  retryOnUnauthorized = true,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiClientError(
        0,
        'NETWORK_ERROR',
        `Request timed out reaching GatePass API (${API_BASE_URL}). Please try again.`,
      );
    }
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      `Unable to reach GatePass API (${API_BASE_URL}). Check your network and EXPO_PUBLIC_API_URL.`,
    );
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 401 && retryOnUnauthorized && accessToken && onUnauthorizedRefresh) {
    const refreshedAccessToken = await onUnauthorizedRefresh();
    if (refreshedAccessToken) {
      return apiRequest<T>(path, options, refreshedAccessToken, false);
    }
  }

  if (!response.ok) {
    let errorBody: Partial<ApiErrorResponse> = {};
    try {
      errorBody = (await response.json()) as Partial<ApiErrorResponse>;
    } catch {
      // Non-JSON error response
    }
    throw new ApiClientError(
      errorBody.statusCode ?? response.status,
      errorBody.code ?? 'INTERNAL_ERROR',
      errorBody.message ?? `Request failed with status ${response.status}`,
      errorBody.requestId,
      errorBody.details,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
