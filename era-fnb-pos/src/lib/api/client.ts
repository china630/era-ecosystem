/** Cookie name only — keep client free of the Node kit barrel. */
function authCookieName(): string {
  return process.env.AUTH_COOKIE_NAME ?? "era_session";
}

export type ApiErrorBody = { error?: string; code?: string };

export class FnbApiError extends Error {
  readonly status: number;
  readonly body: ApiErrorBody;

  constructor(status: number, body: ApiErrorBody) {
    super(body.error ?? `HTTP ${status}`);
    this.name = "FnbApiError";
    this.status = status;
    this.body = body;
  }
}

/** Bearer from session cookie for non-browser clients; browser relies on credentials. */
export function bearerFromAuthCookie(): string | undefined {
  if (typeof document === "undefined") return undefined;
  const name = authCookieName();
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

export type ApiRequestInit = Omit<RequestInit, "body"> & {
  body?: unknown;
  bearerToken?: string;
};

export async function apiFetch<T>(path: string, init: ApiRequestInit = {}): Promise<{ res: Response; data: T }> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const bearer = init.bearerToken ?? bearerFromAuthCookie();
  if (bearer && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${bearer}`);
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: init.credentials ?? "include",
    body:
      init.body === undefined
        ? undefined
        : typeof init.body === "string"
          ? init.body
          : JSON.stringify(init.body),
  });

  const text = await res.text();
  let data: T;
  try {
    data = (text ? JSON.parse(text) : {}) as T;
  } catch {
    data = { error: text } as T;
  }

  if (!res.ok) {
    throw new FnbApiError(res.status, data as ApiErrorBody);
  }
  return { res, data };
}