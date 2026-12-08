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

export interface HttpRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

async function requestJson<T>(
  method: "GET" | "POST" | "DELETE",
  url: string,
  body?: unknown,
  options?: HttpRequestOptions,
): Promise<{ data: T }> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | null = null;

  const externalSignal = options?.signal;
  const onExternalAbort = () => controller.abort(externalSignal?.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  if (options?.timeoutMs !== undefined && options.timeoutMs > 0) {
    timer = setTimeout(() => {
      controller.abort(new DOMException("Request timed out", "TimeoutError"));
    }, options.timeoutMs);
  }

  const init: RequestInit = { method, signal: controller.signal };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }

  try {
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
  } finally {
    if (timer !== null) clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export const http = {
  get<T = Record<string, unknown>>(
    url: string,
    options?: HttpRequestOptions,
  ): Promise<{ data: T }> {
    return requestJson<T>("GET", url, undefined, options);
  },
  post<T = Record<string, unknown>>(
    url: string,
    body?: unknown,
    options?: HttpRequestOptions,
  ): Promise<{ data: T }> {
    return requestJson<T>("POST", url, body, options);
  },
  delete<T = Record<string, unknown>>(
    url: string,
    options?: HttpRequestOptions,
  ): Promise<{ data: T }> {
    return requestJson<T>("DELETE", url, undefined, options);
  },
};
