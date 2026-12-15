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

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  accessToken?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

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

  return (await response.json()) as T;
}
