import { readFileSync, writeFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const manifest = new URL('../manifest.json', import.meta.url);
const text = readFileSync(manifest, 'utf8');
writeFileSync(manifest, text.replace(/("version"\s*:\s*")[^"]+/, `$1${version}`));
