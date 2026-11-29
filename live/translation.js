(() => {
  'use strict';

  const clientUrl = new URL(document.currentScript.src);
  const workerUrl = new URL('./radio-transcriber.js', clientUrl);
  workerUrl.search = clientUrl.search;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const chinese = value => typeof value === 'string' && /\p{Script=Han}/u.test(value);
  const encoder = new TextEncoder();
  let memoryCooldown = 0;
  let worker;
  let transcriptionQueue = Promise.resolve();

  async function myMemory(text) {
    const url = new URL('https://api.mymemory.translated.net/get');
    url.search = new URLSearchParams({ q: text, langpair: 'en|zh-CN' });
    const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(4500) });
    if (response.status === 429) memoryCooldown = Date.now() + 30 * 60_000;
    const result = await response.json();
    if (/^(true|1)$/i.test(String(result.quotaFinished)) || Number(result.responseStatus) === 429) {
      memoryCooldown = Date.now() + 30 * 60_000;
      return;
    }
    if (response.ok && Number(result.responseStatus) === 200) return result.responseData?.translatedText;
  }

  async function webTranslate(text) {
    const url = new URL('https://translate.googleapis.com/translate_a/single');
    url.search = new URLSearchParams({ client: 'gtx', sl: 'en', tl: 'zh-CN', dt: 't', q: text });
    const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(4500) });
    if (!response.ok) return;
    const [sentences] = await response.json();
    if (Array.isArray(sentences)) return sentences.map(sentence => sentence?.[0] ?? '').join('');
  }

  async function translatePart(text) {
    // MyMemory has a per-day quota. When it reports a limit, try the other endpoint immediately.
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt !== 0) await sleep(attempt * 450);
      const translate = (attempt % 2 === 0 && Date.now() >= memoryCooldown) ? myMemory : webTranslate;
      try {
        const result = await translate(text);
        if (chinese(result)) return result.trim();
      } catch {
        // Retry a transient network or malformed-response failure.
      }
    }
    throw new Error('translation');
  }

  async function translate(text) {
    const parts = [];
    let buffer = '';
    for (const character of text.trim()) {
      buffer += character;
      if (buffer.length < 145 || encoder.encode(buffer).length < 450) continue;
      const breakAt = buffer.lastIndexOf(' ') + 1;
      const end = breakAt > buffer.length / 2 ? breakAt : buffer.length;
      parts.push(buffer.slice(0, end).trim());
      buffer = buffer.slice(end);
    }
    if (buffer.trim()) parts.push(buffer.trim());
    const translation = [];
    for (const part of parts) translation.push(await translatePart(part));
    if (!translation.length) throw new Error('translation');
    return translation.join(' ');
  }

  function mirroredAudio(original, driverCode) {
    const host = 'https://livetiming.formula1.com';
    const path = original?.startsWith(host + '/static/') ? original.slice(host.length) : '';
    const match = /^\/static\/(20\d{2})\/\d{4}-\d{2}-\d{2}_([^/?#]+)\/\d{4}-\d{2}-\d{2}_([^/?#]+)\/TeamRadio\/([\w.-]+\.mp3)$/i.exec(path);
    if (!match || !/^[A-Z]{3}$/.test(driverCode ?? '')) return;
    const [, year, event, session, filename] = match;
    const folder = value => encodeURIComponent(decodeURIComponent(value).replaceAll('_', ' '));
    return `https://raw.githubusercontent.com/TracingInsights/${year}/main/${folder(event)}/${folder(session)}/${driverCode}/radio/${filename}`;
  }

  async function readSamples(sources, AudioContext) {
    const unavailable = new Set();
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await sleep(450);
      for (const source of sources) {
        if (unavailable.has(source)) continue;
        try {
          const response = await fetch(source, { credentials: 'omit', signal: AbortSignal.timeout(4500) });
          if (!response.ok) {
            if ([401, 403, 404, 410].includes(response.status)) unavailable.add(source);
            continue;
          }
          if (Number(response.headers.get('Content-Length')) > 3_000_000) continue;
          const bytes = await response.arrayBuffer();
          if (!bytes.byteLength || bytes.byteLength > 3_000_000) continue;
          const context = new AudioContext(1, 1, 16_000);
          const audio = await context.decodeAudioData(bytes);
          if (audio.duration > 120) continue;
          const mono = audio.getChannelData(0).slice();
          for (let track = 1; track < audio.numberOfChannels; track++) {
            const channel = audio.getChannelData(track);
            for (let i = 0; i < mono.length; i++) mono[i] += channel[i];
          }
          if (audio.numberOfChannels > 1) {
            for (let i = 0; i < mono.length; i++) mono[i] /= audio.numberOfChannels;
          }
          return mono;
        } catch {
          // Playback permissions and cross-origin read permissions can differ.
        }
      }
    }
    throw new Error('audio');
  }

  function boostSpeech(samples) {
    let level = 0;
    for (const value of samples) level = Math.max(level, Math.abs(value));
    const gain = Math.min(8, .85 / level);
    if (gain <= 1 || level < .0005) return samples;
    return samples.map(value => value * gain);
  }

  function runWorker(samples, onModelLoading) {
    return new Promise((resolve, reject) => {
      worker ??= new Worker(workerUrl, { type: 'module' });
      const active = worker;
      const timer = setTimeout(() => fail(), 100_000);
      function detach() {
        clearTimeout(timer);
        active.onmessage = active.onerror = null;
      }
      function fail() {
        detach();
        active.terminate();
        worker = undefined;
        reject(new Error('transcription'));
      }
      active.onerror = fail;
      active.onmessage = ({ data }) => {
        if (typeof data?.loadingModel === 'boolean') return onModelLoading?.(data.loadingModel);
        const text = data?.text?.trim();
        if (!text && data?.error) return fail();
        detach();
        if (text) resolve(text);
        else reject(new Error('speech'));
      };
      active.postMessage(samples);
    });
  }

  function transcribe(clip, sources, onModelLoading) {
    const AudioContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!AudioContext || typeof Worker !== 'function') return Promise.reject(new Error('unsupported'));
    const original = clip.originalUrl || clip.url;
    let alternate;
    try { alternate = mirroredAudio(original, clip.driver?.code); } catch { /* invalid archive path */ }
    const urls = [...new Set([alternate, ...sources].filter(Boolean))];
    const task = transcriptionQueue.then(async () => {
      const samples = await readSamples(urls, AudioContext);
      for (let attempt = 0; attempt < 2; attempt++) {
        try { return await runWorker(attempt ? boostSpeech(samples) : samples, onModelLoading); }
        catch (error) {
          if (attempt === 1) throw new Error(error.message === 'speech' ? 'speech' : 'transcription');
        }
      }
    });
    transcriptionQueue = task.catch(() => {});
    return task;
  }

  window.F1_TRANSLATION = { translate, transcribe };
})();
