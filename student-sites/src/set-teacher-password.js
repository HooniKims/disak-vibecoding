// Operator-only: set or reset the teacher (/admin) password. Not reachable over HTTP.
//   In the container:  node src/set-teacher-password.js            → writes data/.admin-auth.json
//   Elsewhere:         node src/set-teacher-password.js --print     → prints the hash JSON to upload as data/.admin-auth.json
// The password is read from the terminal without echo (or from stdin when piped). It is never printed.
import { fileURLToPath } from 'node:url';
import { hashPassword, writeRecord, MIN_PASSWORD } from './admin-auth.js';

async function readSecret(prompt) {
  const input = process.stdin;
  if (!input.isTTY) { let text = ''; for await (const chunk of input) text += chunk; return text.replace(/\r?\n$/, ''); }
  process.stderr.write(prompt);
  input.setRawMode(true); input.resume(); input.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let text = '';
    const onData = chunk => {
      for (const char of chunk) {
        if (char === '\u0003') { input.setRawMode(false); reject(new Error('취소했어요.')); return; }
        if (char === '\r' || char === '\n') { input.setRawMode(false); input.pause(); input.off('data', onData); process.stderr.write('\n'); resolve(text); return; }
        if (char === '\u007f') text = text.slice(0, -1); else text += char;
      }
    };
    input.on('data', onData);
  });
}

try {
  const password = await readSecret(`새 선생님 비밀번호(${MIN_PASSWORD}글자 이상): `);
  if (process.stdin.isTTY && password !== await readSecret('한 번 더: ')) throw new Error('두 번 적은 비밀번호가 달라요.');
  const record = await hashPassword(password);
  if (process.argv.includes('--print')) process.stdout.write(JSON.stringify(record) + '\n');
  else {
    const file = fileURLToPath(new URL('../data/.admin-auth.json', import.meta.url));
    await writeRecord(file, record);
    process.stderr.write('저장했어요. 이미 로그인한 관리 화면은 모두 로그아웃돼요.\n');
  }
} catch (error) {
  process.stderr.write(`${error.message || '설정하지 못했어요.'}\n`);
  process.exitCode = 1;
}
