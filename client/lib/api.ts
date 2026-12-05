export type User = {
  email: string;
  name: string | null;
  picture: string | null;
};

export type ThreadSummary = {
  id: string;
  subject: string;
  from: string;
  snippet: string;
  date: number;
  unread: boolean;
  message_count: number;
};

export type ThreadPage = {
  threads: ThreadSummary[];
  next_page_token: string | null;
};

export type Message = {
  id: string;
  from: string;
  to: string;
  /** who an answer to this message goes to */
  reply_to: string;
  date: number;
  html: string | null;
  text: string;
  attachments: string[];
};

export type Thread = {
  id: string;
  subject: string;
  messages: Message[];
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Calls Flask and returns the first item of its `data` list. */
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init });
  const body = await response.json().catch(() => null);

  if (!response.ok || !body) {
    throw new ApiError(body?.message ?? "Could not reach the server.", response.status);
  }
  return body.data[0];
}

/** Returns the signed-in user, or null when nobody is signed in. */
export async function getCurrentUser(): Promise<User | null> {
  try {
    return await request<User>("/api/auth/me");
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function logout(): Promise<void> {
  await request("/api/auth/logout", { method: "POST" });
}

const pending = new Map<string, Promise<unknown>>();

/**
 * Shares one request between identical calls made at the same time. React runs
 * effects twice in development, and every Gmail request costs quota.
 */
function requestOnce<T>(path: string): Promise<T> {
  let promise = pending.get(path) as Promise<T> | undefined;
  if (!promise) {
    promise = request<T>(path).finally(() => pending.delete(path));
    pending.set(path, promise);
  }
  return promise;
}

export function getThreads(query: string, pageToken?: string): Promise<ThreadPage> {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (pageToken) params.set("pageToken", pageToken);
  return requestOnce<ThreadPage>(`/api/gmail/threads?${params}`);
}

export function getThread(id: string): Promise<Thread> {
  return requestOnce<Thread>(`/api/gmail/threads/${encodeURIComponent(id)}`);
}

export type Tone = "professional" | "friendly" | "short";

function post(body: unknown, signal?: AbortSignal): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  };
}

export async function sendReply(threadId: string, messageId: string, body: string): Promise<void> {
  await request(
    `/api/gmail/threads/${encodeURIComponent(threadId)}/reply`,
    post({ message_id: messageId, body }),
  );
}

/** Asks the AI for a reply and calls `onText` with each new piece as it arrives. */
export async function streamDraft(
  threadId: string,
  // `provider` is the service the user was told about, so the draft goes to that one only
  params: { message_id: string; instructions: string; tone: Tone; draft: string; provider: string },
  onText: (piece: string) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(
    `/api/gmail/threads/${encodeURIComponent(threadId)}/draft`,
    post(params, signal),
  );
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? "Could not reach the server.", response.status);
  }

  // server-sent events: "data: {...}" blocks separated by a blank line
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const event of events) {
      const data = event.replace(/^data: /, "");
      if (data === "[DONE]") return;
      const message: { content?: string; error?: string } = JSON.parse(data);
      if (message.error) throw new ApiError(message.error, 502);
      if (message.content) onText(message.content);
    }
  }
  throw new ApiError("The reply was cut off. Try again.", 502);
}

export type AiProvider = { id: string; label: string };

export type AiSettings = {
  /** the services the server has set up */
  providers: AiProvider[];
  /** the one in use; not in the list above if it is no longer set up */
  selected: string;
};

export function getAiSettings(): Promise<AiSettings> {
  return requestOnce<AiSettings>("/api/ai/providers");
}

export function saveAiProvider(provider: string): Promise<AiSettings> {
  return request<AiSettings>("/api/ai/preference", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ provider }),
  });
}
