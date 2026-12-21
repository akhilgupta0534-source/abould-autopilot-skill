export interface ApiError {
  error: string;
  code?: string;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({ error: res.statusText }))) as ApiError;
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}
