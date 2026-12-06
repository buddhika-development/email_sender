/**
 * One voice recording: the microphone goes straight to OpenAI, which sends back the words
 * while the user speaks. Our server only hands out a key for it, and never hears the audio.
 */

import { AppState } from 'react-native';

import { ApiError, finishVoice, startVoice, type VoiceSession } from '@/lib/api';
import { SAMPLE_RATE, type Microphone } from '@/lib/microphone';

export type VoicePhase = 'connecting' | 'listening' | 'finishing';

export type VoiceProblem = {
  message: string;
  /** whether trying again could help */
  retry: boolean;
  /** the day's voice time is used up */
  limit?: boolean;
  /** the app may not use the microphone */
  blocked?: boolean;
};

/** `text` is what was heard, also when something went wrong half way. */
export type VoiceResult = { text: string; problem: VoiceProblem | null };

export type VoiceEvents = {
  onPhase: (phase: VoicePhase, maxSeconds: number) => void;
  /** everything heard so far; `latest` is the newest part of it, which may still change */
  onText: (text: string, latest: string) => void;
  /** how loud the microphone is, from 0 to 1, about ten times a second */
  onLevel: (level: number) => void;
};

export type Recording = {
  result: Promise<VoiceResult>;
  /** stops listening and waits for the last words */
  stop: () => void;
  /** stops and throws the words away */
  cancel: () => void;
  /** the app left the screen: what was heard so far is kept */
  leave: () => void;
};

/** a tenth of a second; OpenAI refuses to finish less than that */
const CHUNK = SAMPLE_RATE / 10;
const CONNECT_TIMEOUT = 10_000;
const FINISH_TIMEOUT = 8_000;

const LOST: VoiceProblem = { message: 'Voice stopped: the connection was lost.', retry: true };

export function record(microphone: Microphone, events: VoiceEvents): Recording {
  const items = new Map<string, string>();
  let socket: WebSocket | null = null;
  let session: VoiceSession | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resample: ((samples: number[]) => number[]) | null = null;
  let pending: number[] = [];
  let sent = 0;
  let listening = false;
  let finishing = false;
  let ended = false;
  let resolve: (result: VoiceResult) => void;
  const result = new Promise<VoiceResult>((done) => (resolve = done));

  const heard = () =>
    [...items.values()]
      .map((text) => text.trim())
      .filter(Boolean)
      .join(' ');

  function releaseMicrophone() {
    listening = false;
    microphone.stop();
  }

  function end(problem: VoiceProblem | null, discard = false) {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    releaseMicrophone();
    socket?.close();
    // gives back the voice time that was not used
    if (session) finishVoice(session.session_id).catch(() => {});
    resolve({ text: discard ? '' : heard(), problem });
  }

  function sendChunk(samples: number[]) {
    const pcm = Int16Array.from(samples);
    let loudness = 0;
    for (const sample of pcm) loudness += (sample / 0x8000) ** 2;
    socket?.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: toBase64(pcm.buffer) }));
    sent += samples.length;
    // speech is quiet as numbers go, so it is stretched to fill the level bars
    events.onLevel(Math.min(1, Math.sqrt(loudness / samples.length) * 6));
  }

  async function listen() {
    if (ended || !session) return;
    clearTimeout(timer);
    if (AppState.currentState === 'background') return end(null, true);
    const maxSeconds = session.max_seconds;
    try {
      await microphone.start(({ data, sampleRate, channels }) => {
        if (ended || finishing) return;
        let samples = Array.from(new Int16Array(data));
        if (channels > 1) samples = samples.filter((_, index) => index % channels === 0);
        if (sampleRate !== SAMPLE_RATE) {
          resample ??= createResampler(sampleRate, SAMPLE_RATE);
          samples = resample(samples);
        }
        pending = pending.concat(samples);
        while (pending.length >= CHUNK) {
          sendChunk(pending.slice(0, CHUNK));
          pending = pending.slice(CHUNK);
        }
      });
    } catch (error) {
      console.warn('The microphone could not start:', error);
      return end({ message: 'The microphone could not be used. Close other apps that use it.', retry: true });
    }
    // cancelled while the microphone was starting
    if (ended) return microphone.stop();
    listening = true;
    timer = setTimeout(stop, maxSeconds * 1000);
    events.onPhase('listening', maxSeconds);
  }

  function receive({ data }: { data: string }) {
    const event = JSON.parse(data);
    switch (event.type) {
      case 'conversation.item.input_audio_transcription.delta':
        items.set(event.item_id, (items.get(event.item_id) ?? '') + event.delta);
        events.onText(heard(), event.delta.trim());
        break;
      case 'conversation.item.input_audio_transcription.completed':
        items.set(event.item_id, event.transcript);
        events.onText(heard(), '');
        if (finishing) end(null);
        break;
      case 'conversation.item.input_audio_transcription.failed':
        console.warn('Transcription failed:', event.error?.message);
        end({ message: 'Voice could not turn that into text.', retry: true });
        break;
      case 'error':
        // there was nothing left to finish
        if (finishing && event.error?.code === 'input_audio_buffer_commit_empty') end(null);
        else {
          console.warn('Voice error from OpenAI:', event.error?.message);
          end(LOST);
        }
        break;
    }
  }

  function stop() {
    if (ended || finishing) return;
    // nothing was recorded yet
    if (!listening) return end(null, true);

    finishing = true;
    clearTimeout(timer);
    releaseMicrophone();
    events.onPhase('finishing', session!.max_seconds);
    if (pending.length) sendChunk(pending);
    pending = [];
    if (sent < CHUNK || socket?.readyState !== WebSocket.OPEN) return end(null);
    socket.send(JSON.stringify({ type: 'input_audio_buffer.commit' }));
    // keep what was heard if the final words never arrive
    timer = setTimeout(() => end(null), FINISH_TIMEOUT);
  }

  async function connect() {
    if (!(await microphone.allow())) {
      return end({
        message: 'Allow the microphone for this app in your phone settings to speak your email.',
        retry: false,
        blocked: true,
      });
    }
    if (ended) return;
    events.onPhase('connecting', 0);

    try {
      const started = await startVoice();
      // cancelled while the key was on its way
      if (ended) return void finishVoice(started.session_id).catch(() => {});
      session = started;
    } catch (error) {
      return end(serverProblem(error));
    }

    // the short-lived key goes in the protocol list, the only place a WebSocket has for it
    socket = new WebSocket(session.url, ['realtime', `openai-insecure-api-key.${session.client_secret}`]);
    socket.onopen = () => void listen();
    socket.onmessage = receive;
    socket.onclose = () => end(finishing ? null : LOST);
    timer = setTimeout(() => end(LOST), CONNECT_TIMEOUT);
  }

  void connect().catch((error) => {
    console.warn('Voice could not start:', error);
    end({ message: 'Voice could not start. Try again.', retry: true });
  });

  // Android counts its own microphone question as leaving, so only listening is stopped
  const leave = () => {
    if (listening) stop();
  };

  return { result, stop, leave, cancel: () => end(null, true) };
}

function serverProblem(error: unknown): VoiceProblem {
  if (!(error instanceof ApiError)) return { message: 'Voice could not start. Try again.', retry: true };
  // 403 means the day's voice time is used up
  return { message: error.message, retry: error.status !== 403, limit: error.status === 403 };
}

/** Changes the sample rate by averaging the input samples that fall into each output sample. */
function createResampler(from: number, to: number) {
  const step = from / to;
  let rest: number[] = [];
  let position = 0;

  return (input: number[]): number[] => {
    const samples = rest.concat(input);
    const output: number[] = [];
    while (position + step <= samples.length) {
      const end = position + step;
      let sum = 0;
      for (let index = Math.floor(position); index < end && index < samples.length; index++) {
        sum += samples[index] * (Math.min(index + 1, end) - Math.max(index, position));
      }
      output.push(Math.round(sum / step));
      position = end;
    }
    const used = Math.floor(position);
    rest = samples.slice(used);
    position -= used;
    return output;
  };
}

function toBase64(buffer: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}
