import Busboy from 'busboy';
import { HttpError, MAX_BYTES, MAX_RAW_FILES, MAX_REQUEST_BYTES } from './validation.js';

export function readMultipart(request) {
  return new Promise((resolve, reject) => {
    let parser;
    try {
      parser = Busboy({ headers: request.headers, preservePath: true, defParamCharset: 'utf8',
        limits: { fileSize: MAX_BYTES + 1, files: MAX_RAW_FILES, fields: 1, fieldSize: 512, parts: MAX_RAW_FILES + 2 } });
    } catch {
      request.resume();
      reject(new HttpError(400, '폴더나 zip 파일을 선택해서 다시 올려요. multipart/form-data 형식이 필요해요.'));
      return;
    }
    let slug;
    let bytes = 0;
    let fileBytes = 0;
    let failure;
    let settled = false;
    const files = [];
    const fail = error => { failure ??= error; };
    const bad = message => new HttpError(400, message);
    const tooLarge = () => new HttpError(413, '파일은 합계 20MB, 300개까지 올릴 수 있어요. 파일을 줄여요.');
    const finish = error => {
      if (settled) return;
      settled = true;
      request.off('data', onData);
      request.off('aborted', onAborted);
      request.off('error', onError);
      request.unpipe(parser);
      if (error) { request.resume(); reject(error); }
      else resolve({ slug, files });
    };
    const onData = chunk => {
      bytes += chunk.length;
      if (bytes > MAX_REQUEST_BYTES) {
        fail(tooLarge());
        finish(failure);
        parser.destroy();
      }
    };
    const onAborted = () => { finish(bad('업로드가 끊겼어요. 다시 올려요.')); parser.destroy(); };
    const onError = () => { finish(bad('업로드가 끊겼어요. 다시 올려요.')); parser.destroy(); };
    request.on('data', onData);
    request.on('aborted', onAborted);
    request.on('error', onError);
    parser.on('field', (name, value, info) => {
      if (name !== 'slug' || slug !== undefined || info.valueTruncated || info.nameTruncated) {
        fail(bad('주소 이름은 slug 필드에 한 번만 입력해요.'));
      } else slug = value;
    });
    parser.on('file', (_field, stream, info) => {
      const chunks = [];
      stream.on('limit', () => fail(tooLarge()));
      stream.on('error', () => fail(bad('파일을 읽지 못했어요. 다시 선택해요.')));
      stream.on('data', chunk => {
        fileBytes += chunk.length;
        if (fileBytes > MAX_BYTES) fail(tooLarge());
        if (!failure) chunks.push(chunk);
      });
      stream.on('end', () => {
        if (!failure) files.push({ name: info.filename, data: Buffer.concat(chunks) });
      });
    });
    for (const event of ['filesLimit', 'partsLimit', 'fieldsLimit']) parser.on(event, () => fail(tooLarge()));
    parser.on('error', () => finish(failure ?? bad('업로드 형식이 올바르지 않아요. 파일을 다시 선택해요.')));
    parser.on('close', () => finish(failure));
    request.pipe(parser);
  });
}
