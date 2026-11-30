import { createApp, loadConfig } from './server.js';
import { fileURLToPath } from 'node:url';

try {
  const config = loadConfig();
  const { server } = await createApp({ dataDir: fileURLToPath(new URL('../data/', import.meta.url)), config });
  server.on('error', () => { console.error('서버를 시작하지 못했어요. 포트와 데이터 폴더 권한을 확인해요.'); process.exitCode = 1; });
  server.listen(8090, '0.0.0.0', () => console.log('학생 웹페이지 서버가 8090 포트에서 실행 중이에요.'));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(() => { process.exitCode = 0; });
      setTimeout(() => process.exit(1), 245_000).unref();
    });
  }
} catch {
  console.error('서버를 시작하지 못했어요. 필수 환경 변수와 데이터 폴더를 확인해요.');
  process.exitCode = 1;
}
