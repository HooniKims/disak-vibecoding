import entities from './html-entities.js';
import { decodeText } from './autofix.js';
export const SITE_PUBLISHED_URL = 'https://hy.alluser.kr/api/site-published';

export function siteTitle(files) {
  const file = files.find(file => file.name === 'index.html');
  const html = file ? decodeText(file.data) || '' : '';
  const title = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ''))?.[1] || '';
  const decoded = title.replace(/&(?:#(x[0-9a-f]+|[0-9]+);?|([a-z][a-z0-9]+;?))/gi, (match, number, name) => {
    if (!number) return entities[name] ?? match;
    const value = number[0].toLowerCase() === 'x' ? parseInt(number.slice(1), 16) : Number(number);
    return value > 0 && value <= 0x10ffff && !(value >= 0xd800 && value <= 0xdfff) ? String.fromCodePoint(value) : '\ufffd';
  });
  return [...decoded.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()].slice(0, 80).join('');
}

// Detached from the upload response; never log credentials, payloads or failures.
export async function notifySitePublished({slug,url,files,studentId=null}, {uploadCode,fetchImpl=globalThis.fetch,now=Date.now,timeoutMs=5000}={}) {
  if (!uploadCode) return;
  let timer;
  const controller = new AbortController();
  try {
    const deadline = new Promise(resolve => {
      timer = setTimeout(() => { controller.abort(); resolve(); }, timeoutMs);
      timer.unref?.();
    });
    await Promise.race([deadline, (async () => {
      const response = await fetchImpl(SITE_PUBLISHED_URL, {
        method:'POST', headers:{'Content-Type':'application/json','X-Upload-Code':uploadCode},
        body:JSON.stringify({slug,url,title:siteTitle(files),studentId,at:new Date(now()).toISOString()}),
        signal:controller.signal, redirect:'error',
      });
      await response.body?.cancel();
    })()]);
  } catch { /* Publishing must succeed even when the Worker is unavailable. */ }
  finally { clearTimeout(timer); }
}
