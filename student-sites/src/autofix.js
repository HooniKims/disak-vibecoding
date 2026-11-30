import path from 'node:path';
import { HttpError, MAX_BYTES, MAX_FILES, MIME, normalizeName, safePath, isJunk, classifyFiles } from './validation.js';
import { extractZip } from './zip.js';

const ext = name => path.posix.extname(name).slice(1).toLowerCase();
const htmlFile = name => /\.html?$/i.test(name);
export const textFile = name => /\.(html?|css|m?js|json|txt|svg|md|csv|xml|jsx|tsx?|vue|svelte|py|rb|java|c|cpp|cs|go|rs|sh)$/i.test(name) || !ext(name);
const escape = text => String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const urlPath = name => name.split('/').map(part => encodeURIComponent(part).replace(/[!'()*]/g, c => '%'+c.charCodeAt(0).toString(16).toUpperCase())).join('/');
export const BUILD_MESSAGE = "이 파일들은 바로 열 수 없어요. ChatGPT에게 'HTML 파일 하나로 만들어 줘'라고 부탁한 뒤 다시 올려요.";
export class NeedsSiteFix extends HttpError {
  constructor(files, message = 'HTML 파일이 없어요. ChatGPT가 만든 .html 파일을 함께 골라요. 코드만 있다면 업로드 화면에서 [코드만 있어요]를 눌러요.') { super(400,message); this.files=files; }
}
export const looksHTML = text => /<!doctype\s+html|<html\b|<body\b/i.test(text) || /<(?:h[1-6]|div|p|main|button|section|form|ul|table|span)\b[^>]*>[\s\S]*<\//i.test(text);
function textKind(text) {
  if (looksHTML(text)) return 'html';
  if (/^\s*(?:[.#][\w-]+|body|html|:root|\*)[^{}]*\{[^{}]*[\w-]+\s*:[^{}]+\}/.test(text)) return 'css';
  if (/^\s*(?:['"]use strict['"];?\s*)?(?:(?:const|let|var)\s+[\w$]+\s*=|(?:async\s+)?function\s+[\w$]+\s*\(|(?:document|window|console)\.)/.test(text)) return 'js';
  return null;
}
const limit = files => {
  if (files.length > MAX_FILES || files.reduce((sum, f) => sum + f.data.length, 0) > MAX_BYTES)
    throw new HttpError(413, '파일은 합계 20MB, 300개까지 올릴 수 있어요. 파일을 줄여요.');
};

/** Decode only when the bytes prove an encoding repair is needed. */
export function decodeText(data) {
  try {
    if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le', {fatal:true}).decode(data);
    if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be', {fatal:true}).decode(data);
    return new TextDecoder('utf-8', {fatal:true}).decode(data);
  } catch {
    try { return new TextDecoder('euc-kr', {fatal:true}).decode(data); } catch { return null; }
  }
}

/** Only an outer Markdown answer is eligible; never strip fences embedded in a real document/script. */
export function unwrapAnswer(text, extension = 'html') {
  if (/^\s*</.test(text) || !/```/.test(text)) return null;
  const matches = [...text.matchAll(/^\s*```([\w-]*)[^\r\n]*\r?\n([\s\S]*?)^\s*```\s*$/gm)];
  if (!matches.length) return null;
  const outside = text.slice(0,matches[0].index) + text.slice(matches.at(-1).index + matches.at(-1)[0].length);
  if (/[{};=<>`]/.test(outside)) return null;
  const blocks = matches.map(m => ({lang:m[1].toLowerCase(), body:m[2]}));
  const langs = htmlFile(`x.${extension}`) || ['txt','md',''].includes(extension) ? ['html','htm','css','js','javascript'] : extension === 'js' ? ['js','javascript'] : [extension];
  const eligible = blocks.filter(b => langs.includes(b.lang) || !b.lang && /<html\b|<!doctype\b|<body\b|<div\b/i.test(b.body));
  if (!eligible.length) return null;
  const html = eligible.filter(b=>['html','htm'].includes(b.lang)||looksHTML(b.body));
  const page = (html.length?html:eligible).sort((a,b) => b.body.length-a.body.length)[0];
  return { text:page.body, blocks };
}

// Tokenize tags while shielding comments and raw script contents. This is deliberately
// a patcher, not an HTML serializer: untouched text is returned exactly as received.
const tokens = /<!--[\s\S]*?(?:-->|$)|<script\b(?:"[^"]*"|'[^']*'|[^'">])*?>[\s\S]*?<\/script\s*>|<style\b(?:"[^"]*"|'[^']*'|[^'">])*?>[\s\S]*?<\/style\s*>|<(?:"[^"]*"|'[^']*'|[^'">])*?>/gi;
function visibleMarkup(text) { return text.replace(/<!--[\s\S]*?(?:-->|$)|<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ''); }
function structure(text) {
  const visible = visibleMarkup(text);
  if (!/<html\b/i.test(visible) && !/<body\b/i.test(visible)) {
    text = `<!doctype html><html lang="ko"><head></head><body>${text.replace(/^\s*<!doctype[^>]*>/i,'')}</body></html>`;
  }
  if (!/<head\b/i.test(visibleMarkup(text))) {
    text = /<html\b[^>]*>/i.test(text) ? text.replace(/<html\b[^>]*>/i, '$&<head></head>') : '<head></head>' + text;
  }
  let head = '';
  text = text.replace(tokens, tag => /^<meta\b/i.test(tag) ? tag.replace(/(\bcharset\s*=\s*["']?)([\w-]+)/i, (all,prefix,value) => /^utf-?8$/i.test(value) ? all : prefix+'utf-8') : tag);
  const markup = visibleMarkup(text);
  if (!/<meta\b[^>]*\bcharset\s*=/i.test(markup)) head += '<meta charset="utf-8">';
  if (!/<meta\b[^>]*\bname\s*=\s*(?:"viewport"|'viewport'|viewport(?=\s|>))/i.test(markup)) head += '<meta name="viewport" content="width=device-width, initial-scale=1">';
  if (head) text = text.replace(/<head\b[^>]*>/i, '$&' + head);
  if (!/<!doctype\b/i.test(markup)) text = '<!doctype html>' + text;
  return text;
}

function rewriteLinks(files, fixed, missing) {
  const names = files.map(f => f.name), namesSet = new Set(names);
  function resolve(value, owner) {
    const original = value;
    if(value==='/_db.js'||value==='https://alluser.kr/_db.js'||value.startsWith('/_api/db/'))return value;
    value = value.replace(/&amp;/gi,'&');
    if (!value || /^(?:\/\/|#|(?:https?|data|mailto|javascript|blob|tel):)/i.test(value) || /^[a-z][\w+.-]*:/i.test(value) && !/^(?:file:|[a-z]:[\\/])/i.test(value)) return original;
    const [, raw, suffix = ''] = /^([^?#]*)([?#][\s\S]*)?$/.exec(value);
    if (!raw) return original;
    let decoded; try { decoded = decodeURIComponent(raw); } catch { decoded = raw; }
    const local = /^(?:file:|[a-z]:[\\/])/i.test(decoded);
    const clean = decoded.replace(/\\/g,'/');
    const root = clean.startsWith('/');
    const dir = path.posix.dirname(owner);
    let target = path.posix.normalize(root ? clean.slice(1) : path.posix.join(dir, clean));
    // Directory links are valid when their index is present; preserve their spelling.
    if (!local && !root && !decoded.includes('\\') && (namesSet.has(target) || namesSet.has(target.replace(/\/$/,'') + '/index.html'))) return original;
    // Links to a page or folder ("/", "/about") are navigation, not a file the student forgot.
    const lost = () => { if (/\.[a-z0-9]{1,11}$/i.test(clean)) missing(`${original} 파일을 찾지 못했어요.`); };
    let match;
    const unique = candidates => candidates.length === 1 ? candidates[0] : null;
    if (!local) {
      if (namesSet.has(target)) match = target;
      else {
        let candidates = names.filter(n => n.toLowerCase() === target.toLowerCase());
        if (!candidates.length) candidates = names.filter(n => n.normalize('NFC').toLowerCase() === target.normalize('NFC').toLowerCase());
        if (candidates.length > 1) { lost(); return original; }
        match = unique(candidates);
      }
    }
    if (!match) match = unique(names.filter(n => path.posix.basename(n).normalize('NFC').toLowerCase() === path.posix.basename(clean).normalize('NFC').toLowerCase()));
    if (!match) { lost(); return original; }
    const replacement = urlPath(path.posix.relative(dir, match)) + suffix;
    if (replacement !== original) fixed(`${path.posix.basename(match)} 파일을 찾아서 연결했어요.`);
    return replacement.replace(/&/g,'&amp;');
  }
  const css = (text, owner) => text.replace(/\/\*[\s\S]*?\*\/|url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]*))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/gi, (all,a,b,c,d,e) => {
    if (all.startsWith('/*')) return all;
    const value = a ?? b ?? c ?? d ?? e;
    if (value === undefined) return all;
    return all.replace(value, resolve(value,owner).replace(/&amp;/g,'&'));
  });
  function srcset(value, owner) {
    let out = '', cursor = 0;
    while (cursor < value.length) {
      const lead = /^[\s,]*/.exec(value.slice(cursor))[0]; out += lead; cursor += lead.length;
      if (cursor >= value.length) break;
      const start = cursor;
      while (cursor < value.length && !/\s/.test(value[cursor])) cursor++;
      const token = value.slice(start,cursor);
      // Normal URLs may have no whitespace between candidates. Data commas are opaque.
      if (!/^data:/i.test(token)) {
        out += token.split(',').map(url => url ? resolve(url,owner) : '').join(',');
      } else out += token;
      if (token.endsWith(',')) continue;
      const desc = cursor;
      while (cursor < value.length && value[cursor] !== ',') cursor++;
      out += value.slice(desc,cursor);
    }
    return out;
  }
  function tag(text, owner) {
    return text.replace(/(\s)(src|href|poster|srcset|style)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi, (all,space,key,equal,a,b,c) => {
      const value = a ?? b ?? c;
      const next = key.toLowerCase() === 'style' ? css(value,owner) : key.toLowerCase() === 'srcset' ? srcset(value,owner) : resolve(value,owner);
      if (next === value) return all;
      // Quoting repaired unquoted attributes prevents filenames becoming markup.
      return space + key + equal + '"' + next.replace(/"/g,'&quot;') + '"';
    });
  }
  return files.map(file => {
    if (!htmlFile(file.name) && ext(file.name) !== 'css') return file;
    const before = decodeText(file.data); if (before === null) return file;
    const after = ext(file.name) === 'css' ? css(before,file.name) : before.replace(tokens, token => {
      if (token.startsWith('<!--')) return token;
      if (/^<script\b/i.test(token)) return token.replace(/^<script\b(?:"[^"]*"|'[^']*'|[^'">])*?>/i, t => tag(t,file.name));
      if (/^<style\b/i.test(token)) return token.replace(/(>)([\s\S]*)(<\/style\s*>)$/i, (_,a,b,c) => a+css(b,file.name)+c);
      return tag(token,file.name);
    });
    return after === before ? file : {...file,data:Buffer.from(after)};
  });
}

/** Pure upload preparation. Never reads/writes deployed sites or calls a network. */
export function autofix(input, slug = '', {generated=false} = {}) {
  const fixed = [], missing = [];
  const note = text => { if (!fixed.includes(text) && fixed.length < 12) fixed.push(text); };
  const absent = text => { if (!missing.includes(text) && missing.length < 8) missing.push(text); };
  function expand(batch, level = 0) {
    const out = [];
    for (const f of batch) {
      if (/[\x00-\x1f\x7f]/.test(f.name || '')) throw new HttpError(400, '파일 경로에 쓸 수 없는 특수 문자가 있어요. 파일과 폴더 이름을 확인해요.');
      const name = normalizeName(f.name).split('/').map(p => p.trim()).join('/');
      if (!name || isJunk(name)) continue;
      safePath(name);
      if (name !== normalizeName(f.name)) note('파일 이름 앞뒤의 빈칸을 지웠어요.');
      if (/\.(7z|rar|alz|egg)$/i.test(name)) throw new HttpError(400,'압축 파일은 zip으로 다시 묶어 올려요.');
      if (/\.zip$/i.test(name)) {
        if (level >= 2) throw new HttpError(400,'압축 파일 안에 압축 파일이 여러 겹 있어요. 한 폴더에 풀어 zip으로 다시 묶어 올려요.');
        const prefix = path.posix.dirname(name);
        const children = extractZip(f.data).map(child => ({...child,name:prefix === '.' ? child.name : prefix+'/'+child.name}));
        out.push(...expand(children,level+1));
        if (level) note('안쪽 zip 파일을 풀어서 모았어요.');
      } else out.push({name,data:f.data});
      limit(out);
    }
    return out;
  }
  let files = expand(input);
  const unique = new Map();
  for (const file of files) {
    if (unique.has(file.name)) note('이름이 같은 파일 중 나중에 올린 파일을 골랐어요.');
    unique.set(file.name,file);
  }
  files = [...unique.values()];
  const names = new Set(files.map(f=>f.name));
  for (const file of files) {
    let parent = path.posix.dirname(file.name);
    while (parent !== '.') { if (names.has(parent)) throw new HttpError(400,'파일과 폴더의 이름이 겹쳐요. 이름을 바꿔요.'); parent = path.posix.dirname(parent); }
  }
  let sourceSkipped = [];
  const source = !generated && files.some(f=>/(^|\/)package\.json$/i.test(f.name)) && files.some(f=>/\.(jsx|tsx?|vue|svelte)$/i.test(f.name));
  if (source) {
    const built = files.filter(f=>/(^|\/)(dist|build|out)\/index\.html$/i.test(f.name) && f.data.length);
    if (!built.length) throw new NeedsSiteFix(files,BUILD_MESSAGE);
    const root = built.sort((a,b)=>a.name.split('/').length-b.name.split('/').length || a.name.localeCompare(b.name))[0].name.replace(/index\.html$/i,'');
    sourceSkipped = files.filter(f=>!f.name.startsWith(root)).map(f=>f.name);
    note('첫 화면은 바로 열 수 있는 웹페이지 파일이 든 폴더에서 골랐어요.');
    files = files.filter(f=>f.name.startsWith(root)).map(f=>({...f,name:f.name.slice(root.length)}));
  }
  const originals=files.map(f=>({...f}));
  const extras=[];
  files = files.map(file => {
    if (generated && file.name!=='index.html') return file;
    if (!textFile(file.name)) return file;
    let text = decodeText(file.data); if (text === null) return file;
    if (!Buffer.from(text).equals(file.data)) {
      note('글자가 깨지지 않게 저장 방식을 바꿨어요.');
    }
    const answer = unwrapAnswer(text,ext(file.name));
    if (answer) {
      text = answer.text;
      if(!looksHTML(text)){
        const css=answer.blocks.filter(b=>b.lang==='css').map(b=>b.body).join('\n');
        const js=answer.blocks.filter(b=>['js','javascript'].includes(b.lang)).map(b=>b.body).join('\n');
        if(css||js){
          text=css||js;
          if(htmlFile(file.name))file={...file,name:file.name+'.txt'};
          if(css&&js){let name=path.posix.join(path.posix.dirname(file.name),'script.js');for(let n=2;names.has(name);n++)name=path.posix.join(path.posix.dirname(file.name),`script-${n}.js`);names.add(name);extras.push({name,data:Buffer.from(js)});}
        }
      }
      note('코드 앞뒤의 설명 글과 ``` 표시를 지웠어요.');
      if (looksHTML(text)) {
        const styles=answer.blocks.filter(b=>b.lang==='css').map(b=>b.body).join('\n');
        const scripts=answer.blocks.filter(b=>['js','javascript'].includes(b.lang)).map(b=>b.body).join('\n');
        if(styles||scripts){
          text=structure(text).replace(/<\/head\s*>/i,()=>`${styles?'<style>'+styles+'</style>':''}</head>`).replace(/<\/body\s*>/i,()=>`${scripts?'<script>'+scripts+'</script>':''}</body>`);
          note('코드 블록 안의 CSS와 JS를 HTML에 함께 넣었어요.');
        }
      }
    }
    if (['txt','md',''].includes(ext(file.name))) {
      const kind=textKind(text);
      if(kind){
        const stem=file.name.replace(/\.(txt|md)$/i,'');let name=stem+'.'+kind;
        for(let i=2;names.has(name);i++)name=stem+'-'+i+'.'+kind;
        names.add(name);file={...file,name};note('파일 내용을 확인해 HTML·CSS·JS 파일로 바꿨어요.');
      }
    }
    return Buffer.from(text).equals(file.data) ? file : {...file,data:Buffer.from(text)};
  });
  files.push(...extras);
  if (!files.some(f=>htmlFile(f.name))) {
    const assets = files.filter(f=>/\.(css|m?js)$/i.test(f.name));
    const images = files.filter(f=>/\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i.test(f.name));
    const sourceOnly=files.some(f=>/\.(jsx|tsx?|vue|svelte|py|rb|java|c|cpp|cs|go|rs|sh)$/i.test(f.name));
    const documents=files.some(f=>/\.(md|txt)$/i.test(f.name)||!ext(f.name));
    if (!sourceOnly && (assets.length || images.length&&!documents)) {
      const css = assets.filter(f=>ext(f.name)==='css').map(f=>`<link rel="stylesheet" href="${urlPath(f.name)}">`).join('');
      const js = assets.filter(f=>ext(f.name)!=='css').map(f=>`<script${ext(f.name)==='mjs'?' type="module"':''} src="${urlPath(f.name)}"></script>`).join('');
      const pictures=images.map(f=>`<img src="${urlPath(f.name)}" alt="${escape(path.posix.basename(f.name))}" style="max-width:100%;height:auto">`).join('');
      files.push({name:'index.html',data:Buffer.from(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(slug)}</title>${css}</head><body>${pictures}${js}</body></html>`)});
      note(images.length?'그림을 볼 수 있는 첫 화면(index.html)을 만들었어요.':'첫 화면 파일(index.html)을 만들었어요.');
    } else if(files.some(f=>textFile(f.name))) throw new NeedsSiteFix(originals,sourceOnly?BUILD_MESSAGE:undefined);
  }
  const classified = classifyFiles(files);
  classified.skipped = [...new Set([...sourceSkipped,...classified.skipped])].slice(0,20);
  files = classified.files.map(file => {
    if (!htmlFile(file.name)) return file;
    const before = decodeText(file.data); if (before === null) return file;
    let after = structure(before);
    if (after !== before) note('화면에 필요한 기본 틀과 글자·화면 크기 설정을 추가했어요.');
    if (!generated && file.name === 'index.html') {
      const css = classified.files.filter(f=>ext(f.name)==='css'), js = classified.files.filter(f=>/^(m?js)$/.test(ext(f.name)));
      const markup = after.replace(/<!--[\s\S]*?-->/g,'');
      if (!/<link\b[^>]*\b(?:rel\s*=\s*["']?stylesheet|href\s*=\s*["'][^"']*\.css)|<script\b[^>]*\bsrc\s*=/i.test(markup) && css.length===1 && js.length===1 && /^(style|styles|main)\.css$/i.test(path.posix.basename(css[0].name)) && /^(script|main|app|index)\.js$/i.test(path.posix.basename(js[0].name))) {
        after = after.replace(/<\/head\s*>/i, `<link rel="stylesheet" href="${urlPath(css[0].name)}"></head>`).replace(/<\/body\s*>/i, `<script src="${urlPath(js[0].name)}"></script></body>`);
        note('CSS와 JS 파일을 첫 화면에 연결했어요.');
      }
    }
    return after === before ? file : {...file,data:Buffer.from(after)};
  });
  files = rewriteLinks(files,note,absent);
  limit(files);
  return {...classified,files,fixed,missing};
}
