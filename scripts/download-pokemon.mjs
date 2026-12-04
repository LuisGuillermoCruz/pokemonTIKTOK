// Re-download the first two generations from Pokémon Database. No npm packages needed.
import { spawn } from 'node:child_process';
import { readFile, writeFile, mkdir, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const directory = path.join(root, 'assets/pokemon');
const catalogFile = path.join(directory, 'catalog.json');
const catalog = JSON.parse(await readFile(catalogFile, 'utf8'));
await mkdir(directory, { recursive: true });
if (catalog.length !== 251 || catalog.some((pokemon, i) => pokemon.id !== i + 1)) {
  throw new Error('El catálogo debe contener los Pokémon 1–251 en orden.');
}

function gifInfo(bytes) {
  if (!['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return null;
  const width = bytes.readUInt16LE(6), height = bytes.readUInt16LE(8);
  let offset = 13 + (bytes[10] & 128 ? 3 * 2 ** ((bytes[10] & 7) + 1) : 0);
  let frames = 0;
  function skipBlocks() {
    while (offset < bytes.length) {
      const size = bytes[offset++];
      if (!size) return;
      offset += size;
    }
    throw new Error('GIF truncado.');
  }
  while (offset < bytes.length) {
    const kind = bytes[offset++];
    if (kind === 0x3b) return { width, height, frames };
    if (kind === 0x21) { offset++; skipBlocks(); continue; }
    if (kind !== 0x2c) throw new Error('Bloque GIF inválido.');
    const packed = bytes[offset + 8];
    offset += 9;
    if (packed & 128) offset += 3 * 2 ** ((packed & 7) + 1);
    offset++;
    skipBlocks();
    frames++;
  }
  throw new Error('GIF sin terminador.');
}

function imageInfo(bytes, extension) {
  if (extension === 'gif') {
    const info = gifInfo(bytes);
    if (!info || info.width < 1 || info.height < 1 || info.frames < 1) throw new Error('GIF inválido.');
    return info;
  }
  if (bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('PNG inválido.');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), frames: 1 };
}

function curl(url, destination) {
  return new Promise((resolve, reject) => {
    const process = spawn('curl', ['--fail', '--location', '--silent', '--show-error', '--retry', '2', '--connect-timeout', '10', '--max-time', '45', url, '--output', destination], { stdio: ['ignore', 'ignore', 'pipe'] });
    let error = '';
    process.stderr.on('data', (chunk) => { error += chunk; });
    process.on('error', reject);
    process.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`curl ${code}: ${error.trim()}`)));
  });
}

const sources = [];
let completed = 0;
async function getPokemon(pokemon) {
  const variants = [
    { extension: 'gif', game: 'Black / White', url: `https://img.pokemondb.net/sprites/black-white/anim/normal/${pokemon.slug}.gif` },
    { extension: 'png', game: 'Black / White', url: `https://img.pokemondb.net/sprites/black-white/normal/${pokemon.slug}.png` },
  ];
  let lastError;
  for (const variant of variants) {
    const file = `${pokemon.slug}.${variant.extension}`;
    const destination = path.join(directory, file);
    const temporary = `${destination}.part`;
    try {
      let bytes;
      try { bytes = await readFile(destination); imageInfo(bytes, variant.extension); }
      catch {
        await curl(variant.url, temporary);
        bytes = await readFile(temporary);
        imageInfo(bytes, variant.extension);
        await rename(temporary, destination);
      }
      const info = imageInfo(bytes, variant.extension);
      pokemon.sprite = `assets/pokemon/${file}`;
      pokemon.animated = info.frames > 1;
      sources.push({ id: pokemon.id, name: pokemon.name, file: pokemon.sprite, url: variant.url, gallery: `https://pokemondb.net/sprites/${pokemon.slug}`, game: variant.game, bytes: bytes.length, ...info });
      completed++;
      if (completed % 25 === 0 || completed === catalog.length) console.log(`Sprites verificados: ${completed}/${catalog.length}`);
      return;
    } catch (error) {
      lastError = error;
      await unlink(temporary).catch(() => {});
    }
  }
  throw new Error(`${pokemon.name}: no se pudo descargar (${lastError?.message}).`);
}

let cursor = 0;
await Promise.all(Array.from({ length: 5 }, async () => {
  while (cursor < catalog.length) await getPokemon(catalog[cursor++]);
}));
sources.sort((a, b) => a.id - b.id);
await writeFile(catalogFile, `${JSON.stringify(catalog, null, 2)}\n`);
await writeFile(path.join(directory, 'sources.json'), `${JSON.stringify({
  provider: 'Pokémon Database',
  catalog: 'https://pokemondb.net/sprites',
  retrieved: new Date().toISOString().slice(0, 10),
  attribution: 'Pokémon images & names © Nintendo / Game Freak. Sprite hosting: Pokémon Database.',
  note: 'Pokémon 1–251 (generaciones 1 y 2). Los GIF animan el cuerpo en reposo; caminar y atacar se añaden por código. Todos los archivos se sirven desde el proyecto local.',
  count: sources.length,
  animated: catalog.filter((pokemon) => pokemon.animated).length,
  files: sources,
}, null, 2)}\n`);
console.log(`Listo: ${catalog.length} sprites locales, ${catalog.filter((pokemon) => pokemon.animated).length} animados.`);
