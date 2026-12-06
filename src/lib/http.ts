export class HttpError extends Error {
  response: { status: number; data: { error?: string } & Record<string, unknown> };

  constructor(
    status: number,
    data: { error?: string } & Record<string, unknown>,
    message?: string,
  ) {
    super(message ?? data.error ?? `Request failed with status ${status}`);
    this.name = "HttpError";
    this.response = { status, data };
  }
}

async function requestJson<T>(
  method: "GET" | "POST",
  url: string,
  body?: unknown,
): Promise<{ data: T }> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init);
  let parsed: unknown = {};
  try {
    parsed = await res.json();
  } catch {
    parsed = {};
  }
  const safeData =
    typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : {};
  if (!res.ok) {
    throw new HttpError(
      res.status,
      safeData as { error?: string } & Record<string, unknown>,
    );
  }
  return { data: parsed as T };
}

export const http = {
  get<T = Record<string, unknown>>(url: string): Promise<{ data: T }> {
    return requestJson<T>("GET", url);
  },
  post<T = Record<string, unknown>>(url: string, body?: unknown): Promise<{ data: T }> {
    return requestJson<T>("POST", url, body);
  },
};
