export const apiBase = (
  import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1'
).replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : 'Could not complete your request. Please try again.';
}

export async function request<T>(
  path: string,
  options: { body?: object; token?: string; method?: 'PUT' | 'PATCH' },
): Promise<T> {
  const { body, token } = options;
  const headers = new Headers();
  if (token) headers.set('Authorization', 'Bearer ' + token);
  if (body)
    headers.set(
      'Content-Type',
      body instanceof Blob
        ? body.type || 'application/octet-stream'
        : 'application/json',
    );
  let response: Response;
  try {
    response = await fetch(apiBase + path, {
      method: options.method ?? (body ? 'POST' : 'GET'),
      headers,
      body: body instanceof Blob ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new ApiError(
      'Unable to reach Motorix. Check your connection and try again.',
      0,
    );
  }
  if (!response.ok) {
    const { detail } = (await response.json().catch(() => ({}))) ?? {};
    const message =
      typeof detail === 'string'
        ? detail
        : Array.isArray(detail)
          ? detail
              .map((issue) => [issue.loc?.at(-1), issue.msg].join(' — '))
              .join(' ')
          : '';
    throw new ApiError(
      message || 'Motorix could not process your request. Please try again.',
      response.status,
    );
  }
  return response.json();
}
