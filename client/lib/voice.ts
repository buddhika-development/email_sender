/**
 * One voice recording: the microphone goes straight to OpenAI, which sends back the words
 * while the user speaks. Our server only hands out a key for it, and never hears the audio.
 */

import { ApiError, finishVoice, startVoice, type VoiceSession } from "@/lib/api";

export type VoicePhase = "asking" | "connecting" | "listening" | "finishing";

export type VoiceProblem = {
  message: string;
  /** whether trying again could help */
  retry: boolean;
  /** the day's voice time is used up */
  limit?: boolean;
  /** the sign-in has ended */
  signedOut?: boolean;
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
};

/** What OpenAI expects: 16 bit samples, 24,000 a second, one channel. */
const RATE = 24000;
/** a tenth of a second; OpenAI refuses to finish less than that */
const CHUNK = RATE / 10;
const CONNECT_TIMEOUT = 10_000;
const FINISH_TIMEOUT = 8_000;

const LOST: VoiceProblem = { message: "Voice stopped: the connection was lost.", retry: true };

export function voiceSupported(): boolean {
  return Boolean(navigator.mediaDevices?.getUserMedia) && typeof AudioWorkletNode !== "undefined";
}

/** Must be called from a click, or the browser may not let the audio start. */
export function record(events: VoiceEvents): Recording {
  const context = new AudioContext();
  const items = new Map<string, string>();
  const resample = createResampler(context.sampleRate, RATE);
  let stream: MediaStream | null = null;
  let node: AudioWorkletNode | null = null;
  let socket: WebSocket | null = null;
  let session: VoiceSession | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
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
      .join(" ");

  function releaseMicrophone() {
    listening = false;
    if (node) node.port.onmessage = null;
    node?.disconnect();
    node = null;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    if (context.state !== "closed") void context.close();
  }

  function end(problem: VoiceProblem | null, discard = false) {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    releaseMicrophone();
    socket?.close();
    // gives back the voice time that was not used
    if (session) finishVoice(session.session_id).catch(() => {});
    resolve({ text: discard ? "" : heard(), problem });
  }

  function sendChunk(samples: number[]) {
    const pcm = new Int16Array(samples.length);
    let loudness = 0;
    samples.forEach((sample, index) => {
      const value = Math.max(-1, Math.min(1, sample));
      pcm[index] = value * 0x7fff;
      loudness += value * value;
    });
    socket?.send(JSON.stringify({ type: "input_audio_buffer.append", audio: toBase64(pcm.buffer) }));
    sent += samples.length;
    // speech is quiet as numbers go, so it is stretched to fill the level bars
    events.onLevel(Math.min(1, Math.sqrt(loudness / samples.length) * 6));
  }

  function listen() {
    if (ended || !stream || !session) return;
    clearTimeout(timer);
    const source = context.createMediaStreamSource(stream);
    node = new AudioWorkletNode(context, "pcm");
    node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      pending.push(...resample(data));
      while (pending.length >= CHUNK) {
        sendChunk(pending.slice(0, CHUNK));
        pending = pending.slice(CHUNK);
      }
    };
    source.connect(node);
    // the worklet makes no sound; this only keeps the browser running it
    node.connect(context.destination);
    listening = true;
    timer = setTimeout(stop, session.max_seconds * 1000);
    events.onPhase("listening", session.max_seconds);
  }

  function receive({ data }: MessageEvent<string>) {
    const event = JSON.parse(data);
    switch (event.type) {
      case "conversation.item.input_audio_transcription.delta":
        items.set(event.item_id, (items.get(event.item_id) ?? "") + event.delta);
        events.onText(heard(), event.delta.trim());
        break;
      case "conversation.item.input_audio_transcription.completed":
        items.set(event.item_id, event.transcript);
        events.onText(heard(), "");
        if (finishing) end(null);
        break;
      case "conversation.item.input_audio_transcription.failed":
        console.warn("Transcription failed:", event.error?.message);
        end({ message: "Voice could not turn that into text.", retry: true });
        break;
      case "error":
        // there was nothing left to finish
        if (finishing && event.error?.code === "input_audio_buffer_commit_empty") end(null);
        else {
          console.warn("Voice error from OpenAI:", event.error?.message);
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
    events.onPhase("finishing", session!.max_seconds);
    if (pending.length) sendChunk(pending);
    pending = [];
    releaseMicrophone();
    if (sent < CHUNK || socket?.readyState !== WebSocket.OPEN) return end(null);
    socket.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
    // keep what was heard if the final words never arrive
    timer = setTimeout(() => end(null), FINISH_TIMEOUT);
  }

  async function connect() {
    // the browser asks for the microphone before anything else happens
    const asking = setTimeout(() => !ended && events.onPhase("asking", 0), 400);
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      if (ended) return media.getTracks().forEach((track) => track.stop());
      stream = media;
    } catch (error) {
      return end(microphoneProblem(error));
    } finally {
      clearTimeout(asking);
    }

    events.onPhase("connecting", 0);
    try {
      await context.audioWorklet.addModule("/pcm-worklet.js");
      await context.resume();
      if (ended) return;
      const started = await startVoice();
      // cancelled while the key was on its way
      if (ended) return void finishVoice(started.session_id).catch(() => {});
      session = started;
    } catch (error) {
      return end(serverProblem(error));
    }

    // browsers cannot set headers on a WebSocket, so the short-lived key goes here
    socket = new WebSocket(session.url, ["realtime", `openai-insecure-api-key.${session.client_secret}`]);
    socket.onopen = listen;
    socket.onmessage = receive;
    socket.onclose = () => end(finishing ? null : LOST);
    timer = setTimeout(() => end(LOST), CONNECT_TIMEOUT);
  }

  void connect().catch((error) => {
    console.warn("Voice could not start:", error);
    end({ message: "Voice could not start. Try again.", retry: true });
  });

  return { result, stop, cancel: () => end(null, true) };
}

function microphoneProblem(error: unknown): VoiceProblem {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") {
    return {
      message: "The microphone is blocked. Allow it in your browser settings, or type instead.",
      retry: false,
    };
  }
  if (name === "NotFoundError") return { message: "No microphone was found. You can type instead.", retry: false };
  return { message: "The microphone could not be used. Close other apps that use it.", retry: true };
}

function serverProblem(error: unknown): VoiceProblem {
  if (!(error instanceof ApiError)) return { message: "Voice could not start. Try again.", retry: true };
  return {
    message: error.message,
    retry: error.status !== 403,
    limit: error.status === 403,
    signedOut: error.status === 401,
  };
}

/** Lowers the sample rate by averaging the input samples that fall into each output sample. */
function createResampler(from: number, to: number) {
  const step = from / to;
  let rest: number[] = [];
  let position = 0;

  return (input: Float32Array): number[] => {
    const samples = rest.concat(Array.from(input));
    const output: number[] = [];
    while (position + step <= samples.length) {
      const end = position + step;
      let sum = 0;
      for (let index = Math.floor(position); index < end && index < samples.length; index++) {
        sum += samples[index] * (Math.min(index + 1, end) - Math.max(index, position));
      }
      output.push(sum / step);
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
