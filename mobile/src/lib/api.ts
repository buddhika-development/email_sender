import { fetch as streamingFetch } from 'expo/fetch';

import { API_URL } from '@/lib/config';

export type User = {
  email: string;
  name: string | null;
  picture: string | null;
};

export type Category = 'business' | 'marketing' | 'personal' | 'professional' | 'other';

/** What the AI said about a conversation. */
export type Label = { category: Category; is_important: boolean };

export type ThreadSummary = {
  id: string;
  subject: string;
  from: string;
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

export type Tone = 'professional' | 'friendly' | 'short';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const UNREACHABLE = 'Could not reach the server. Check your internet connection.';
const TIMEOUT = 30_000;

let token: string | null = null;
let onSignedOut: () => void = () => {};

export function setToken(value: string | null) {
  token = value;
}

/** Called when the server no longer accepts the token. */
export function setSignedOutHandler(handler: () => void) {
  onSignedOut = handler;
}

function headers(json: boolean): Record<string, string> {
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

function failure(body: { message?: string } | null, status: number): ApiError {
  if (status === 401 && token) onSignedOut();
  return new ApiError(body?.message ?? UNREACHABLE, status);
}

/** Calls Flask and returns the first item of its `data` list. */
async function request<T>(path: string, payload?: unknown, method?: 'PUT', timeout = TIMEOUT): Promise<T> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeout);
  let response: Response;
  let body: { message?: string; data?: unknown[] } | null;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: method ?? (payload === undefined ? 'GET' : 'POST'),
      headers: headers(payload !== undefined),
      body: payload === undefined ? undefined : JSON.stringify(payload),
      credentials: 'omit',
      signal: abort.signal,
    });
    body = await response.json().catch(() => null);
  } catch {
    throw new ApiError(UNREACHABLE, 0);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok || !body?.data) throw failure(body, response.status);
  return body.data[0] as T;
}

export const getCurrentUser = () => request<User>('/api/auth/me');

export const exchangeCode = (code: string, codeVerifier: string) =>
  request<{ token: string; user: User }>('/api/auth/mobile/token', { code, code_verifier: codeVerifier });

/** `refresh` makes the server skip its cached list and ask Gmail. */
export function getThreads(query: string, pageToken?: string, refresh?: boolean): Promise<ThreadPage> {
  const params = [
    query && `q=${encodeURIComponent(query)}`,
    pageToken && `pageToken=${encodeURIComponent(pageToken)}`,
    refresh && 'refresh=1',
  ].filter(Boolean);
  return request<ThreadPage>(`/api/gmail/threads?${params.join('&')}`);
}

export const getThread = (id: string) => request<Thread>(`/api/gmail/threads/${encodeURIComponent(id)}`);

export async function sendReply(threadId: string, messageId: string, body: string): Promise<void> {
  await request(`/api/gmail/threads/${encodeURIComponent(threadId)}/reply`, { message_id: messageId, body });
}

export type AiProvider = { id: string; label: string };

export type AiSettings = {
  /** the services the server has set up */
  providers: AiProvider[];
  /** the one in use; not in the list above if it is no longer set up */
  selected: string;
  /** whether the inbox may be sorted, which sends email text to the service */
  sorting_enabled: boolean;
};

export const getAiSettings = () => request<AiSettings>('/api/ai/providers');

export const saveAiProvider = (provider: string) =>
  request<AiSettings>('/api/ai/preference', { provider }, 'PUT');

export const saveSorting = (enabled: boolean) => request<AiSettings>('/api/ai/sorting', { enabled }, 'PUT');

/** Asks the AI for a reply and calls `onText` with each new piece as it arrives. */
export async function streamDraft(
  threadId: string,
  // `provider` is the service the user was told about, so the draft goes to that one only
  params: { message_id: string; instructions: string; tone: Tone; draft: string; provider: string },
  onText: (piece: string) => void,
  signal: AbortSignal,
): Promise<void> {
  await streamEvents<{ content?: string }>(
    `/api/gmail/threads/${encodeURIComponent(threadId)}/draft`,
    params,
    (message) => message.content && onText(message.content),
    'The reply was cut off. Try again.',
    signal,
  );
}

/** Sorts up to 20 conversations and calls `onLabel` as soon as each one is known. */
export async function streamLabels(
  threadIds: string[],
  onLabel: (label: Label & { thread_id: string }) => void,
  signal: AbortSignal,
): Promise<void> {
  await streamEvents<{ label?: Label & { thread_id: string } }>(
    '/api/gmail/threads/labels',
    { thread_ids: threadIds },
    (message) => message.label && onLabel(message.label),
    'The connection was cut off.',
    signal,
  );
}

export type KeyFact = { text: string; quote: string };

export type KeyInfoSection = 'warnings' | 'actions' | 'dates' | 'money' | 'questions' | 'changes' | 'statements';

export type KeyInfo =
  | { status: 'not_sorted' | 'not_needed' }
  | { status: 'ready'; key_info: { summary: string } & Record<KeyInfoSection, KeyFact[]>; attachments: string[] };

// the AI can take much longer than other requests
export const getKeyInfo = (threadId: string) =>
  request<KeyInfo>(`/api/gmail/threads/${encodeURIComponent(threadId)}/key-info`, {}, undefined, 120_000);

/** Posts `payload` and reads the server-sent events of the answer until "[DONE]". */
async function streamEvents<T>(
  path: string,
  payload: unknown,
  onEvent: (event: T) => void,
  cutOff: string,
  signal: AbortSignal,
): Promise<void> {
  // React Native's own fetch only gives the answer once it is complete; this one streams
  const response = await streamingFetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: headers(true),
    body: JSON.stringify(payload),
    credentials: 'omit',
    signal,
  });
  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null;
    throw failure(body, response.status);
  }

  // server-sent events: "data: {...}" blocks separated by a blank line
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    for (const event of events) {
      const data = event.replace(/^data: /, '');
      if (data === '[DONE]') return;
      const message: T & { error?: string } = JSON.parse(data);
      if (message.error) throw new ApiError(message.error, 502);
      onEvent(message);
    }
  }
  throw new ApiError(cutOff, 502);
}
