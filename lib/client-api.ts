"use client";

/** Small fetch wrapper for client components. Throws Error(message) on non-2xx. */
export async function api<T = unknown>(
  url: string,
  opts: { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (res.status === 401) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new Error("Session expired");
  }
  const text = await res.text();
  let data: { error?: string } | null = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON body (e.g. proxy 413/502 HTML page)
    if (!res.ok) throw new Error(res.status === 413 ? "Upload too large" : `Request failed (${res.status})`);
    throw new Error("Unexpected response from server");
  }
  if (!res.ok) throw new Error((data && (data.error as string)) || `Request failed (${res.status})`);
  return data as T;
}

export function errorMessage(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong";
}
