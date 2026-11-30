import { readFileSync } from 'node:fs';

// The upload, home and admin screens live in src/upload/ as plain files so they can be edited and read like normal pages.
const read = name => readFileSync(new URL(`./upload/${name}`, import.meta.url), 'utf8');
export const uploadPage = read('index.html');
export const uploadStyle = read('style.css');
export const uploadScript = read('app.js');
export const homePage = read('home.html');
export const adminPage = read('admin.html');
export const adminScript = read('admin.js');
