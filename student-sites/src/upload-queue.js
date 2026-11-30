import { HttpError } from './validation.js';

export const UPLOAD_CONCURRENCY = 3;
export const MAX_WAITING_UPLOADS = 40;
export const UPLOAD_WAIT_MS = 90_000;

// Waiting requests stay paused instead of buffering up to 40 × 20 MiB in RAM.
// The caller supplies a signal covering both request abort and response close.
export function createUploadQueue({ concurrency = UPLOAD_CONCURRENCY, maxWaiting = MAX_WAITING_UPLOADS, waitTimeoutMs = UPLOAD_WAIT_MS } = {}) {
  let active = 0;
  const waiting = [];
  const disconnected = () => new HttpError(400, '업로드 연결이 끊겼어요. 다시 올려요.');
  const busy = () => new HttpError(503, '친구들 파일을 차례로 올리고 있어요. 조금만 기다려요.');
  function start() {
    active++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active--;
      const next = waiting.shift();
      if (next) {
        next.cleanup();
        next.resolve(start());
      }
    };
  }
  return {
    get stats() { return { active, waiting: waiting.length }; },
    acquire(signal) {
      if (signal.aborted) return Promise.reject(disconnected());
      if (active < concurrency) return Promise.resolve(start());
      if (waiting.length >= maxWaiting) return Promise.reject(busy());
      return new Promise((resolve, reject) => {
        const cancel = error => {
          const index = waiting.indexOf(entry);
          if (index === -1) return;
          waiting.splice(index, 1);
          entry.cleanup();
          reject(error);
        };
        const onAbort = () => cancel(disconnected());
        const timer = setTimeout(() => cancel(busy()), waitTimeoutMs);
        const entry = { resolve, cleanup: () => {
          clearTimeout(timer);
          signal.removeEventListener('abort', onAbort);
        } };
        signal.addEventListener('abort', onAbort, { once: true });
        waiting.push(entry);
      });
    },
  };
}
