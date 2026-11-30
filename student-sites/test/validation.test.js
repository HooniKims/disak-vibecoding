import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { validateSlug, validateFiles, classifyFiles, safePath, MAX_BYTES, MIME } from '../src/validation.js';
import { extractZip } from '../src/zip.js';

const file = (name, data = 'hello') => ({ name, data: Buffer.from(data) });
const zip = (entries, options) => Buffer.from(zipSync(Object.fromEntries(Object.entries(entries).map(([name, value]) => [name, typeof value === 'string' ? strToU8(value) : value])), options));
function central(archive) { return archive.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); }

test('slug syntax, boundaries and all reserved words', () => {
  for (const value of ['ab', 'abc', 'a-b', '123', 'a'.repeat(30)]) assert.equal(validateSlug(value), value);
  for (const value of ['', 'a', 'a'.repeat(31), '-abc', '../abc', 'a_b', '_api', '_upload', 'admin', 'api', 'assets', 'static', 'www', 'favicon.ico', 'robots.txt', null]) {
    assert.throws(() => validateSlug(value), { status: 400 });
  }
});
test('Korean slug uses NFC characters, trims and lowercases, and rejects jamo/emoji/internal whitespace', () => {
  for (const slug of ['민수의게임', '가나', '한글-my-game1', '가'.repeat(20), 'a'.repeat(29) + '1', 'game-']) assert.equal(validateSlug(slug), slug);
  assert.equal(validateSlug('  민수의GAME  '.normalize('NFD')), '민수의game');
  assert.equal(validateSlug(' MY-GAME '), 'my-game');
  assert.equal(validateSlug('각'.repeat(20).normalize('NFD')), '각'.repeat(20));
  for (const slug of ['가', '가'.repeat(21), '가' + 'a'.repeat(20), '민수 게임', '민수\t게임', 'ㄱㄴ', 'ㅏㅓ', 'ᄀᄂ', '민수😀', '민수!', '-민수', '민수-', 'a-', ' ADMIN ']) {
    assert.throws(() => validateSlug(slug), { status: 400 }, slug);
  }
});
test('every allowed extension, case insensitive extension, and forbidden executables', () => {
  assert.equal(validateFiles([file('index.html'), ...Object.keys(MIME).map(ext => file(`asset.${ext}`))]).length, Object.keys(MIME).length + 1);
  assert.equal(validateFiles([file('index.html'), file('photo.JPG')]).length, 2);
  for(const name of ['run.py','run.sh','App.jsx','Dockerfile']){const result=classifyFiles([file('index.html'),file(name)]);assert.ok(result.files.some(f=>f.name===name));assert.equal(MIME[name.includes('.')?name.split('.').at(-1):''],'text/plain; charset=utf-8');}
  // Unsupported and junk files are left out and reported instead of failing the whole upload.
  for (const name of ['run.php', 'run.exe', 'archive.zip', 'evil.html.php']) {
    const result = classifyFiles([file('index.html'), file(name)]);
    assert.deepEqual(result.files.map(f => f.name), ['index.html']);
    assert.deepEqual(result.skipped, [name]);
  }
  for (const name of ['.env', '.DS_Store', '__MACOSX/._index.html', 'node_modules/a/index.js', 'Thumbs.db', '.git/config']) {
    const result = classifyFiles([file('index.html'), file(name)]);
    assert.deepEqual(result.files.map(f => f.name), ['index.html']);
    assert.deepEqual(result.skipped, []);
  }
  assert.throws(() => validateFiles([file('run.php')]), { status: 400 });
});
test('inclusive 20 MiB and 300-file limits; sum rather than per-file only', () => {
  assert.equal(validateFiles([file('index.html', Buffer.alloc(MAX_BYTES))]).length, 1);
  assert.throws(() => validateFiles([file('index.html', Buffer.alloc(MAX_BYTES)), file('extra.txt')]), { status: 413 });
  const many = [file('index.html'), ...Array.from({ length: 299 }, (_, i) => file(`${i}.txt`))];
  assert.equal(validateFiles(many).length, 300);
  assert.throws(() => validateFiles([...many, file('more.txt')]), { status: 413 });
});
test('index required, one wrapper stripped, nested wrapper not stripped twice', () => {
  assert.throws(() => validateFiles([]), { status: 400 });
  assert.deepEqual(validateFiles([file('INDEX.HTML')]).map(f => f.name), ['index.html']);
  // A lone page keeps its name and is also served as the first page.
  assert.deepEqual(classifyFiles([file('hello.html'), file('a.css')]), { files: [file('hello.html'), file('a.css'), file('index.html')], entry: 'hello.html', skipped: [] });
  assert.equal(classifyFiles([file('zeta.html'), file('main.html'), file('about.html')]).entry, 'main.html');
  assert.equal(classifyFiles([file('zeta.html'), file('about.html')]).entry, 'about.html');
  assert.throws(() => validateFiles([file('a.css'), file('b.png')]), /HTML 파일이 없어요/);
  assert.deepEqual(validateFiles([file('my-site/index.html'), file('my-site/css/main.css')]).map(f => f.name), ['index.html', 'css/main.css']);
  // The folder that holds the first page becomes the site root, however deep it is.
  assert.deepEqual(validateFiles([file('outer/inner/index.html'), file('outer/inner/img/a.png')]).map(f => f.name), ['index.html', 'img/a.png']);
  assert.deepEqual(classifyFiles([file('a/index.html'), file('b/main.css')]), { files: [file('index.html')], entry: 'index.html', skipped: ['b/main.css'] });
  assert.deepEqual(validateFiles([file('app/src/index.html'), file('app/dist/index.html'), file('app/dist/app.js'), file('app/package.json')]).map(f => f.name), ['index.html', 'app.js']);
  assert.deepEqual(validateFiles([file('readme.html'), file('game/index.html')]).map(f => f.name), ['index.html']);
  assert.deepEqual(validateFiles([file('site\\css\\main.css'), file('site\\index.html'), file('./x/../y.css').name ? file('site\\a.js') : file('a.js')]).map(f => f.name), ['css/main.css', 'index.html', 'a.js']);
  assert.deepEqual(validateFiles([file('index.html','old'), file('index.html','new')]), [file('index.html','new')]);
  assert.throws(() => validateFiles([file('index.html'), file('foo.js'), file('foo.js/bar.css')]), /이름이 겹쳐요/);
});
test('all traversal forms and ambiguous filesystem paths rejected before wrapper removal', () => {
  for (const name of ['../index.html', '/index.html', 'C:/index.html', 'C:\\index.html', '\\\\server\\index.html', 'site/../index.html', './index.html', 'site//index.html', 'site/./index.html', 'site/\0index.html', 'site/\nindex.html', 'a'.repeat(256) + '.html']) {
    assert.throws(() => safePath(name), { status: 400 });
  }
  for (const name of ['../index.html', 'site/../index.html', 'site\\..\\index.html', 'site/./index.html', 'site/\0index.html', 'site/\nindex.html', 'a'.repeat(256) + '.html']) {
    assert.throws(() => validateFiles([file(name)]), { status: 400 });
  }
  // Windows separators, drive letters and leading slashes are only spelling differences.
  for (const name of ['/index.html', 'C:/index.html', 'C:\\index.html', './index.html', 'site//index.html']) {
    assert.deepEqual(validateFiles([file(name)]).map(f => f.name), ['index.html']);
  }
  assert.equal(safePath('그림/사진.png'), '그림/사진.png');
});
test('ZIP stored and deflated files, explicit directories, Unicode paths and wrapper removal', () => {
  for (const level of [0, 6]) {
    const files = validateFiles(extractZip(zip({ 'site/': '', 'site/index.html': '<h1>hi</h1>', 'site/그림/사진.png': 'png' }, { level })));
    assert.deepEqual(files.map(file => file.name), ['index.html', '그림/사진.png']);
    assert.equal(files[0].data.toString(), '<h1>hi</h1>');
  }
});
test('ZIP traversal, Unix symbolic links and special files rejected', () => {
  for (const name of ['../index.html', 'site/../index.html', 'foo\\..\\index.html', '../']) {
    assert.throws(() => extractZip(zip({ [name]: 'x' })), { status: 400 });
  }
  for (const mode of [0xa1ff, 0x21ff, 0x61ff]) {
    const archive = zip({ 'index.html': 'x' });
    archive.writeUInt32LE((mode * 65536) >>> 0, central(archive) + 38);
    assert.throws(() => extractZip(archive), /심볼릭 링크나 특수 파일/);
  }
});
test('ZIP limits inspect uncompressed sizes, file count and false size claims', () => {
  assert.throws(() => extractZip(zip({ 'index.html': new Uint8Array(MAX_BYTES + 1) })), { status: 413 });
  const many = Object.fromEntries(Array.from({ length: 301 }, (_, i) => [`${i}.txt`, '']));
  assert.throws(() => extractZip(zip(many)), { status: 413 });
  const forged = zip({ 'index.html': 'a'.repeat(100_000) });
  forged.writeUInt32LE(1, central(forged) + 24);
  assert.throws(() => extractZip(forged), { status: 400 });
});
test('ZIP corruption, local/central disagreement, encryption and unsupported methods', () => {
  for (const bytes of [Buffer.alloc(0), Buffer.from('not zip'), zip({ 'index.html': 'hi' }).subarray(0, -3)]) {
    assert.throws(() => extractZip(bytes), { status: 400 });
  }
  const corrupt = zip({ 'index.html': 'hi' }, { level: 0 });
  corrupt[30 + 'index.html'.length] ^= 1;
  assert.throws(() => extractZip(corrupt), { status: 400 });
  for (const change of [
    archive => { archive[30] ^= 1; },
    archive => { archive.writeUInt16LE(1, central(archive) + 8); },
    archive => { archive.writeUInt16LE(99, central(archive) + 10); },
    archive => { archive.writeUInt32LE(0xffffffff, central(archive) + 42); },
  ]) {
    const archive = zip({ 'index.html': 'hi' });
    change(archive);
    assert.throws(() => extractZip(archive), { status: 400 });
  }
});
