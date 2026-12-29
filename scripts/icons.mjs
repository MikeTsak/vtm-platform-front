// Icon font (Material Symbols), saved on our own site with only the icons we use.
//   npm run icons -- new_icon other_icon   adds icons and downloads the font again
//   npm run icons                          downloads it again with the same list
// The list lives in the first line of src/styles/fonts/icons.css.
import { readFileSync, writeFileSync } from 'node:fs';

const css = new URL('../src/styles/fonts/icons.css', import.meta.url);
const font = new URL('../src/assets/fonts/MaterialSymbols.woff2', import.meta.url);
const text = readFileSync(css, 'utf8');
const old = text.match(/icon_names=([a-z0-9_,]+)/)[1];
const names = [...new Set([...old.split(','), ...process.argv.slice(2)])].sort().join(','); // Google wants them sorted

const get = async (url) => {
  // A Windows Chrome gets the version that is also sharp on Windows; the shapes are the same everywhere.
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' } });
  if (!res.ok) throw new Error(`Google answered ${res.status}.`);
  return res;
};
const download = async (list) => {
  const sheet = await (await get(`https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:FILL,wght@0..1,400&icon_names=${list}&display=block`)).text();
  return Buffer.from(await (await get(sheet.match(/url\(([^)]+)\)/)[1])).arrayBuffer());
};
// Google sends every icon (454 KB) when it cannot use the list: a name it does not know, asked for
// alone, or a list past about 4000 characters.
const FULL = 200_000;
for (const name of process.argv.slice(2)) {
  if (!/^[a-z0-9_]+$/.test(name) || (await download(name)).length > FULL) throw new Error(`There is no icon called "${name}". Names: https://fonts.google.com/icons`);
}
const data = await download(names);
if (data.length > FULL) throw new Error('The list is too long. Take unused icons out of icons.css first.');

writeFileSync(font, data);
writeFileSync(css, text.replace(old, names));
console.log(`${names.split(',').length} icons, ${Math.round(data.length / 1024)} KB`);
