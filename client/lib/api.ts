import type { Folder } from "@/lib/folders";

export type User = {
  email: string;
  name: string | null;
  picture: string | null;
};

/** The colours of a user's own categories. Built-in categories have none. */
export type CategoryColor = "teal" | "blue" | "violet";

/** What the AI said about a conversation. `category` is the slug of the category. */
export type Label = {
  category: string;
  category_name: string;
  category_color: CategoryColor | null;
  is_important: boolean;
};

export type ThreadSummary = {
  id: string;
  subject: string;
  from: string;
  /** who it was addressed to; the Sent list shows these */
  to: string[];
  snippet: string;
  date: number;
  unread: boolean;
  message_count: number;
  last_message_id: string;
  /** null until the conversation is sorted, or while sorting is off */
  label: Label | null;
};

export type ThreadPage = {
  threads: ThreadSummary[];
  next_page_token: string | null;
  sorting_enabled: boolean;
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
  return shared(path, () => request<T>(path));
}

function shared<T>(key: string, start: () => Promise<T>): Promise<T> {
  let promise = pending.get(key) as Promise<T> | undefined;
  if (!promise) {
    promise = start().finally(() => pending.delete(key));
    pending.set(key, promise);
  }
  return promise;
}

export function getThreads(folder: Folder, query: string, pageToken?: string): Promise<ThreadPage> {
  const params = new URLSearchParams({ folder });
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

  await readEvents<{ content?: string }>(
    response.body,
    (message) => message.content && onText(message.content),
    "The reply was cut off. Try again.",
  );
}

/** Reads server-sent events, "data: {...}" blocks separated by a blank line, until "[DONE]". */
async function readEvents<T>(
  body: NonNullable<Response["body"]>,
  onEvent: (event: T) => void,
  cutOff: string,
): Promise<void> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader();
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
      const message: T & { error?: string } = JSON.parse(data);
      if (message.error) throw new ApiError(message.error, 502);
      onEvent(message);
    }
  }
  throw new ApiError(cutOff, 502);
}

/** Sorts up to 20 conversations and calls `onLabel` as soon as each one is known. */
export async function streamLabels(
  threadIds: string[],
  onLabel: (label: Label & { thread_id: string }) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/gmail/threads/labels", post({ thread_ids: threadIds }, signal));
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? "Could not reach the server.", response.status);
  }
  await readEvents<{ label?: Label & { thread_id: string } }>(
    response.body,
    (message) => message.label && onLabel(message.label),
    "The connection was cut off.",
  );
}

export type KeyFact = { text: string; quote: string };

export type KeyInfoSection =
  | "warnings"
  | "actions"
  | "dates"
  | "money"
  | "questions"
  | "changes"
  | "statements";

export type KeyInfo =
  | { status: "not_sorted" | "not_needed" }
  | {
      status: "ready";
      key_info: { summary: string } & Record<KeyInfoSection, KeyFact[]>;
      attachments: string[];
    };

/** `version` names the state of the conversation, so a newer one is asked about again. */
export function getKeyInfo(threadId: string, version: string): Promise<KeyInfo> {
  const path = `/api/gmail/threads/${encodeURIComponent(threadId)}/key-info`;
  // shared, so React's second run in development does not ask the AI twice
  return shared(`${path} ${version}`, () => request<KeyInfo>(path, post({})));
}

export type AiProvider = { id: string; label: string };

export type AiSettings = {
  /** the services the server has set up */
  providers: AiProvider[];
  /** the one in use; not in the list above if it is no longer set up */
  selected: string;
  /** whether the inbox may be sorted, which sends email text to the service */
  sorting_enabled: boolean;
  /** what the inbox shows when it opens */
  inbox_view: InboxView;
  /** whether the server can turn speech into text */
  voice_available: boolean;
};

/**
 * The saved choice for the opening view of the inbox. `categories` holds the slugs still in use,
 * `unavailable` the names of the chosen ones that were switched off or removed since.
 */
export type InboxView = {
  mode: "all" | "chosen";
  categories: string[];
  important: boolean;
  unavailable: string[];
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

export function saveSorting(enabled: boolean): Promise<AiSettings> {
  return request<AiSettings>("/api/ai/sorting", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
}

export function saveInboxView(
  view: { mode: "all" } | { mode: "chosen"; categories: string[]; important: boolean },
): Promise<AiSettings> {
  return request<AiSettings>("/api/ai/inbox-view", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(view),
  });
}

/** A short-lived key for one recording. The audio goes from the browser straight to OpenAI. */
export type VoiceSession = {
  client_secret: string;
  url: string;
  session_id: string;
  max_seconds: number;
};

export function startVoice(): Promise<VoiceSession> {
  return request<VoiceSession>("/api/ai/voice/session", post({}));
}

/** Gives back the voice time a recording did not use. */
export async function finishVoice(sessionId: string): Promise<void> {
  // keepalive: it still arrives when the page is being closed
  await request("/api/ai/voice/finish", { ...post({ session_id: sessionId }), keepalive: true });
}

/** `check`: the address was worked out from spoken words, so it may be wrong. */
export type Recipient = { address: string; check: boolean };

/** An address from the user's own mail that matches a name. */
export type Contact = { name: string; address: string; date: number; written_to: boolean };

export type EmailDraftEvent = {
  subject?: string;
  recipients?: Recipient[];
  /** given with `suggestions` when the request only names a person */
  name?: string;
  suggestions?: Contact[];
  content?: string;
};

/** Asks the AI for a new email. The subject and recipients arrive before the text. */
export async function streamEmailDraft(
  params: {
    instructions: string;
    tone: Tone;
    subject: string;
    draft: string;
    has_recipient: boolean;
    spoken: boolean;
    provider: string;
  },
  onEvent: (event: EmailDraftEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/gmail/compose/draft", post(params, signal));
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? "Could not reach the server.", response.status);
  }
  await readEvents<EmailDraftEvent>(response.body, onEvent, "The email was cut off. Try again.");
}

export async function sendEmail(email: { to: string[]; subject: string; body: string }): Promise<void> {
  await request("/api/gmail/send", post(email));
}

export type BuiltInCategory = {
  slug: string;
  name: string;
  description: string;
  enabled: boolean;
  /** how many sorted emails have this label */
  emails: number;
};

export type OwnCategory = {
  slug: string;
  name: string;
  criteria: string;
  color: CategoryColor;
  enabled: boolean;
  emails: number;
};

export type Categories = {
  built_in: BuiltInCategory[];
  /** always on */
  other: { slug: string; name: string; description: string; emails: number };
  own: OwnCategory[];
  limits: { max_custom: number; max_name: number; max_slug: number; min_criteria: number; max_criteria: number };
};

export function getCategories(): Promise<Categories> {
  return requestOnce<Categories>("/api/ai/categories");
}

function send(method: "PUT" | "POST", body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

/** `cleared` is how many sorted emails lost their label and will be sorted again. */
export function switchBuiltIn(slug: string, enabled: boolean): Promise<Categories & { cleared: number }> {
  return request(`/api/ai/categories/defaults/${encodeURIComponent(slug)}`, send("PUT", { enabled }));
}

export function createCategory(category: { name: string; slug: string; criteria: string }): Promise<{ category: OwnCategory }> {
  return request("/api/ai/categories", send("POST", category));
}

export function updateCategory(
  slug: string,
  changes: Partial<{ name: string; criteria: string; enabled: boolean }>,
): Promise<{ category: OwnCategory; cleared: number }> {
  return request(`/api/ai/categories/${encodeURIComponent(slug)}`, send("PUT", changes));
}

export function removeCategory(slug: string): Promise<{ cleared: number }> {
  return request(`/api/ai/categories/${encodeURIComponent(slug)}`, { method: "DELETE" });
}
