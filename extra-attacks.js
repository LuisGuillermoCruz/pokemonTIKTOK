// Shared visual vocabulary for the full Kanto/Johto roster. No external assets.
export const EXTRA_STYLES = Object.freeze([
  'water-jet', 'bubble', 'surf', 'hydro-pump', 'whirlpool', 'water-tail',
  'lightning', 'thunderstorm', 'electric-orb', 'electric-charge',
  'ice-beam', 'snowstorm', 'icicle', 'psychic-wave', 'psybeam',
  'shadow-ball', 'night-bite', 'dark-pulse', 'rock-fall', 'mud-shot',
  'metal-claw', 'steel-beam', 'punch', 'kick', 'bug-swarm', 'web',
  'wing-gust', 'drill', 'hyper-beam', 'sound-wave', 'guard', 'transform',
]);
const clamp = n => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
const point = (n, scale) => clamp(n / 100) * scale;
const esc = text => String(text).slice(0, 50).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const PALETTE = ['#9aeaff','#b4f4ff','#6bd8ef','#defcff','#78daf4','#9bfff5','#fff290','#ffe28a','#fff7b6','#ffd760','#cafaff','#ecfcff','#a0e8ff','#ffc4ef','#e2b3ff','#b9a4f5','#ddc0ff','#b49bdc','#ead3a0','#c3b18e','#edfafb','#bcf9ff','#ffddad','#f6c6ad','#dbe99a','#edf3cd','#c4f4e5','#d4e4ef','#fff0bb','#ffe6c7','#c7f1bc','#e8c1fa'];
const rock = '<path d="M-19-10L-3-23 17-12 23 6 4 22-19 12Z" fill="#a68d65" stroke="#edd6aa" stroke-width="2"/><path d="M-3-23L-2 1 23 6M-2 1L-19 12" fill="none" stroke="#735f49" stroke-width="2"/>';
const shard = '<path d="M0-28L13-6 0 27-13-6Z" fill="#c4f5ff" stroke="#70caff" stroke-width="2"/><path d="M0-28V27M-13-6H13" stroke="#fff" stroke-width="2"/>';
const fist = '<path d="M-20 14L-20-7Q-20-15-12-13V-20Q-12-26-4-24L-4-27Q2-31 8-25L9-21Q17-25 21-16L25-3Q33-5 35 4L27 26-9 29Z" fill="#e9bb8f" stroke="#fff0c5" stroke-width="3"/><path d="M-12-13L-10 4M-4-24L-3-1M9-21L11-2M21-16L23 2" fill="none" stroke="#996c53" stroke-width="2"/>';
const foot = '<path d="M-28-11L-1-24 8-11 5 2 31 5Q45 10 38 22L-7 25-19 13Z" fill="#dbad8d" stroke="#ffe3bc" stroke-width="3"/><path d="M5 2L-8 11M25 7L26 17" fill="none" stroke="#8f6351" stroke-width="2"/>';
const beetle = '<ellipse rx="9" ry="15" fill="#8cb26c" stroke="#efffc4" stroke-width="2"/><path d="M0-13V14M-7-8L-17-14M7-8L17-14M-8 0L-19 0M8 0L19 0M-7 8L-17 15M7 8L17 15M-3-14L-7-22M3-14L7-22" fill="none" stroke="#e5f7b6" stroke-width="2"/>';
const tooth = '<path d="M-16-21L-5 5 0 26 9-3 19-20Z" fill="#f3e7ff" stroke="#b59ad5" stroke-width="2"/>';

function line(d, color, width = 3, opacity = 1) { return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`; }
function at(x, y, art, rotate = 0, scale = 1) { return `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})">${art}</g>`; }
function snowflake(radius) {
  let art = '';
  for (let i = 0; i < 6; i++) art += `<path d="M0 0V-${radius}M0-${radius * .6}L-5-${radius * .85}M0-${radius * .6}L5-${radius * .85}" fill="none" stroke="#e8fcff" stroke-width="2" transform="rotate(${i * 60})"/>`;
  return art;
}
function jagged(length, height, seed = 0) {
  let d = 'M0 0';
  for (let i = 1; i < 8; i++) d += `L${length * i / 8} ${((i + seed) % 2 ? -1 : 1) * height}`;
  return `${d}L${length} 0`;
}
function web(radius) {
  let art = '';
  for (let i = 0; i < 8; i++) art += line(`M0 0L${Math.cos(i * Math.PI / 4) * radius} ${Math.sin(i * Math.PI / 4) * radius}`, '#e9f8d8', 1.7);
  for (let ring = 1; ring <= 3; ring++) {
    const r = radius * ring / 3;
    let path = '';
    for (let i = 0; i <= 8; i++) path += `${i ? 'L' : 'M'}${Math.cos(i * Math.PI / 4) * r} ${Math.sin(i * Math.PI / 4) * r}`;
    art += line(path, '#d6e6cc', 1.7);
  }
  return art;
}

export function renderExtraAttack(e, progress, { reducedMotion = false } = {}) {
  if (!e || !EXTRA_STYLES.includes(e.style) || !['projectile', 'impact'].includes(e.type)) return '';
  const p = clamp(progress);
  if (p >= 1) return '';
  const style = e.style, color = PALETTE[EXTRA_STYLES.indexOf(style)];
  const x = point(e.x, 600), y = point(e.y, 900);
  const phase = reducedMotion ? 0 : p;
  if (e.type === 'impact') return impact(style, x, y, p, phase, color, reducedMotion);
  const tx = point(e.toX, 600), ty = point(e.toY, 900);
  const dx = tx - x, dy = ty - y, length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const t = clamp(p / .9), travel = length * t, count = reducedMotion ? 2 : 5;
  let art = '', world = false;
  if (style === 'water-jet') {
    art = line(`M0 0Q${travel * .5}-${8 + phase * 4} ${travel} 0`, '#63c4ef', 17)
      + line(`M0-3Q${travel * .5}-10 ${travel}-3`, '#e1ffff', 5)
      + at(travel, 0, '<path d="M-6-12L22 0-6 12Q4 0-6-12Z" fill="#b5f5ff"/>');
  } else if (style === 'bubble') {
    for (let i = 0; i < count + 2; i++) {
      const q = clamp(t - i * .055), r = 7 + i % 3 * 5;
      art += `<g transform="translate(${length * q} ${Math.sin(phase * 9 + i * 2) * 27})"><circle r="${r}" fill="#70c7df33" stroke="#c8f9ff" stroke-width="2"/><path d="M${-r * .6} 0Q${-r * .6}-${r * .7} 0-${r * .7}" fill="none" stroke="#fff" stroke-width="2"/></g>`;
    }
  } else if (style === 'surf') {
    art = at(travel, 0, '<path d="M-55 47Q-39 21-39-9C-40-66 22-72 42-27Q11-44 2-17C2 5 35 6 54 43Z" fill="#4bafda" stroke="#b9f7ff" stroke-width="3"/><path d="M-40 33Q-27 15-25-10C-25-44 11-55 29-33Q-5-46-9-14C-12 10 17 24 35 28" fill="none" stroke="#e9ffff" stroke-width="6"/><path d="M-51 49H61" stroke="#a2f2ff" stroke-width="4"/>');
  } else if (style === 'hydro-pump') {
    art = `<path d="M0-12L${travel}-25Q${travel + 18} 0 ${travel} 25L0 12Z" fill="#448fc9" stroke="#96e9ff" stroke-width="3"/>`;
    for (let i = 0; i < 3; i++) art += line(`M0 ${i * 7 - 7}Q${travel * .5} ${Math.sin(phase * 15 + i) * 13} ${travel} ${i * 12 - 12}`, i === 1 ? '#efffff' : '#acefff', 3);
    art += `<ellipse cx="${travel}" rx="8" ry="26" fill="none" stroke="#e6ffff" stroke-width="4"/>`;
  } else if (style === 'whirlpool') {
    art = at(travel, 0, '<path d="M-46 8C-34-35 55-30 45 10C30 49-46 40-30 0C-18-29 35-18 23 10C10 32-17 19-9 0C0-13 17-5 10 7" fill="none" stroke="#76ddf2" stroke-width="9"/><path d="M-46 8C-34-35 55-30 45 10C30 49-46 40-30 0" fill="none" stroke="#d9ffff" stroke-width="3"/>', phase * 300);
  } else if (style === 'water-tail') {
    art = at(travel, 0, '<path d="M-74 18Q-25 4-29-27Q-18-4 11-2L34-21 23 8 44 26 10 19Q-24 38-74 18Z" fill="#65c4dc" stroke="#c8ffff" stroke-width="3"/><path d="M-66 19Q-21 20 9 9" fill="none" stroke="#ecffff" stroke-width="4"/>', Math.sin(phase * 8) * 24);
  } else if (style === 'lightning') {
    const d = jagged(travel, reducedMotion ? 10 : 11 + Math.sin(p * 24) * 4);
    art = line(d, '#ffdd5e', 13, .25) + line(d, '#fff18e', 5) + line(d, '#fffde6', 2);
    art += at(travel * .6, 0, line('M0 0L16-26 10-36 28-58', '#ffe28a', 3));
  } else if (style === 'thunderstorm') {
    world = true;
    const px = x + dx * t, py = y + dy * t;
    art = at(px, py - 83, '<path d="M-44 13Q-59-5-37-15Q-33-38-10-25Q8-47 26-25Q53-25 47-4Q64 18 35 23H-27Z" fill="#6b6c70" stroke="#d4cfb1" stroke-width="2"/>');
    for (let i = 0; i < (reducedMotion ? 1 : 3); i++) art += at(px + (i - 1) * 27, py - 64, '<path d="M5 0L-12 35 1 31-6 73 23 24 9 27 18 0Z" fill="#ffeb82" stroke="#fff9d6" stroke-width="2"/>');
  } else if (style === 'electric-orb') {
    art = at(travel, 0, '<circle r="22" fill="#f8c658" stroke="#fff4a3" stroke-width="3"/><path d="M-12-10L-2-18 6-8-4-2 9 9-4 19M-30-23L-40-8-30-4M28-15L40-6 31 10M-14 29L-8 40 6 30" fill="none" stroke="#fff9bb" stroke-width="3"/>', phase * 190);
  } else if (style === 'electric-charge') {
    art = at(travel, 0, '<path d="M-65-18L-26-8-42-30 4-15 22-36 20-8 54 0 21 10 27 36 1 17-39 30-27 8-68 16-48 0Z" fill="#f3cf5155" stroke="#ffe785" stroke-width="3"/><path d="M-85 0H-38M-64-30L-34-21M-63 31L-34 21" stroke="#fff6bf" stroke-width="3"/><path d="M-10-27L4-5-10 0 10 24 5 3 19-3Z" fill="#fff4aa"/>');
  } else if (style === 'ice-beam') {
    art = line(`M0 0L${travel} 0`, '#71d5ff', 15, .6) + line(`M0 0L${travel} 0`, '#e6ffff', 5);
    for (let i = 1; i <= count; i++) art += at(travel * i / count, 0, shard, 90, .4 + i * .06);
  } else if (style === 'snowstorm') {
    art = line(`M${travel - 60}-36Q${travel + 42} 0 ${travel - 60} 36`, '#b0dbed', 3, .6);
    for (let i = 0; i < count + 3; i++) art += at(travel - i % 3 * 24, Math.sin(i * 2 + phase * 8) * 45, snowflake(8 + i % 3 * 3), phase * 130 + i * 40);
  } else if (style === 'icicle') {
    for (let i = 0; i < count; i++) art += at(Math.max(0, travel - i * 19), (i % 2 ? 1 : -1) * (i + 1) * 10 * Math.sin(t * Math.PI), shard, 90, .7 - i * .06);
  } else if (style === 'psychic-wave') {
    for (let i = 0; i < 4; i++) art += `<ellipse cx="${Math.max(0, travel - i * 28)}" rx="${10 + i * 2}" ry="${32 + i * 6}" fill="none" stroke="${i % 2 ? '#ff9cdf' : '#e5c1ff'}" stroke-width="${4 - i * .6}" opacity="${1 - i * .18}"/>`;
    art += at(travel, 0, '<path d="M0-24L6-6 24 0 6 6 0 24-6 6-24 0-6-6Z" fill="#ffc5f1"/>');
  } else if (style === 'psybeam') {
    art = line(`M0-9Q${travel * .25}-32 ${travel * .5} 0T${travel} 0`, '#bf85eb', 8) + line(`M0 9Q${travel * .25} 32 ${travel * .5} 0T${travel} 0`, '#f6b6df', 8) + line(`M0 0L${travel} 0`, '#fff0ff', 2);
    art += `<path d="M${travel}-23L${travel + 24} 0 ${travel} 23 ${travel - 12} 0Z" fill="#e3c7ff" stroke="#fff" stroke-width="2"/>`;
  } else if (style === 'shadow-ball') {
    art = at(travel, 0, '<circle r="29" fill="#37234f" stroke="#9671cf" stroke-width="5"/><path d="M-19-15Q5-34 21-9M-18 16Q5 33 22 7M-35 0L-48-10-44 10M8-36L19-47 16-32" fill="none" stroke="#d2abf3" stroke-width="3"/><ellipse rx="37" ry="11" fill="none" stroke="#755491" stroke-width="3" transform="rotate(-32)"/>', phase * 100);
  } else if (style === 'night-bite') {
    const open = 26 * (1 - t) + 6;
    art = at(travel, 0, '<ellipse rx="43" ry="42" fill="#291c3d77"/>' + at(0, -open, tooth + at(31, 0, tooth, 0, .7) + at(-31, 0, tooth, 0, .7)) + at(0, open, tooth + at(31, 0, tooth, 0, .7) + at(-31, 0, tooth, 0, .7), 180));
  } else if (style === 'dark-pulse') {
    for (let i = 0; i < 3; i++) art += `<path d="M${Math.max(0, travel - i * 33)}-43Q${travel + 27 - i * 33} 0 ${Math.max(0, travel - i * 33)} 43Q${travel - 27 - i * 33} 0 ${Math.max(0, travel - i * 33)}-43Z" fill="#472e5d44" stroke="${i % 2 ? '#b698d0' : '#7d5d9c'}" stroke-width="4" opacity="${1 - i * .2}"/>`;
  } else if (style === 'rock-fall') {
    const lift = reducedMotion ? 0 : Math.sin(t * Math.PI) * 90;
    for (let i = 0; i < count; i++) art += at(Math.max(0, travel - i * 17), -lift - i % 2 * 25, rock, phase * 160 + i * 45, .72 - i * .07);
  } else if (style === 'mud-shot') {
    const lift = reducedMotion ? 0 : Math.sin(t * Math.PI) * 32;
    art = at(travel, -lift, '<path d="M-28-6Q-25-29-5-19Q16-32 27-13Q43 3 20 17Q5 34-13 18Q-35 22-28-6Z" fill="#927e5b" stroke="#cbb692" stroke-width="3"/><path d="M-15-8Q-9-16 2-10M12 7L18 4" fill="none" stroke="#decdae" stroke-width="3"/>', phase * 100);
    for (let i = 0; i < count; i++) art += `<ellipse cx="${travel - 35 - i * 14}" cy="${-lift + i % 2 * 12}" rx="${6 - i * .5}" ry="4" fill="#b5a27c"/>`;
  } else if (style === 'metal-claw') {
    art = at(travel, 0, '<path d="M-30-42L-19-33-27 38-37 44ZM0-50L12-39 8 40-3 47ZM29-39L39-28 32 34 21 41Z" fill="#c7e2e5" stroke="#f6ffff" stroke-width="2"/><path d="M-20-25L-28 29M9-33L4 30M36-23L28 27" stroke="#7298a3" stroke-width="2"/><path d="M-42-24L-50-35M48 9L59 13M-3-58V-69" stroke="#edf9ff" stroke-width="2"/>', -24);
  } else if (style === 'steel-beam') {
    art = `<path d="M0-7H${travel}L${travel + 20} 0 ${travel} 7H0Z" fill="#c3e1e7" stroke="#f0ffff" stroke-width="2"/>`;
    for (let i = 0; i < count; i++) art += `<path d="M${travel * i / count}-17L${travel * i / count + 12}-12V12L${travel * i / count} 17 ${travel * i / count - 12} 12V-12Z" fill="none" stroke="#a3c6cf" stroke-width="2"/>`;
  } else if (style === 'punch') {
    art = line(`M${travel - 95}-20L${travel - 42}-12M${travel - 110} 0H${travel - 43}M${travel - 90} 24L${travel - 45} 14`, '#edc595', 3) + at(travel, 0, fist, 80, 1.08);
  } else if (style === 'kick') {
    art = at(travel, 0, '<path d="M-94-45Q-3-65 36 24" fill="none" stroke="#f8d8b5" stroke-width="4"/><path d="M-76-35Q-9-45 18 17" fill="none" stroke="#bd977c" stroke-width="2"/>' + at(0, 0, foot, -20));
  } else if (style === 'bug-swarm') {
    for (let i = 0; i < count + 1; i++) art += at(Math.max(0, travel - i * 14), Math.sin(phase * 14 + i * 2) * 35, beetle, 90 + Math.sin(i + phase) * 25, .7 - i % 3 * .12);
  } else if (style === 'web') {
    art = line(`M0 0L${travel} 0`, '#e1ebd4', 2) + at(travel, 0, web(10 + 39 * t), phase * 35);
  } else if (style === 'wing-gust') {
    art = at(travel, 0, '<path d="M-42 31C-71-12 19-27 49-6C74 18-17 36-31 13C-42-5 26-14 34 0C48 21-14 23-18 7M-56 44Q1 68 57 29M-49-29Q2-48 50-23" fill="none" stroke="#baedde" stroke-width="4"/>', phase * 70);
  } else if (style === 'drill') {
    art = at(travel, 0, '<path d="M-65-30L40 0-65 30Q-43 0-65-30Z" fill="#91a5b2" stroke="#e3f4f6" stroke-width="3"/><path d="M-54-26Q-13-3-54 25M-31-20Q0-3-31 18M-8-13Q12-3-8 11M14-6Q23-2 14 5" fill="none" stroke="#f4ffff" stroke-width="3"/><path d="M-79-20L-102-31M-82 0H-112M-79 20L-102 31" stroke="#a9bdc7" stroke-width="3"/>', reducedMotion ? 0 : Math.sin(p * 30) * 7);
  } else if (style === 'hyper-beam') {
    const reach = length * clamp((p - .18) / .72);
    art = `<circle r="${11 + Math.min(p, .2) * 75}" fill="#fff5c5" stroke="#e7b471" stroke-width="5"/>`;
    if (reach > 0) art += `<path d="M0-16L${reach}-26V26L0 16Z" fill="#d4a668" opacity=".35"/><path d="M0-7L${reach}-15V15L0 7Z" fill="#ffedb3"/><path d="M0 0H${reach}" stroke="#ffffef" stroke-width="6"/><ellipse cx="${reach}" rx="8" ry="26" fill="none" stroke="#fff7d7" stroke-width="3"/>`;
  } else if (style === 'sound-wave') {
    for (let i = 0; i < 4; i++) {
      const front = Math.max(0, travel - i * 30), size = 22 + t * 28 - i * 3;
      art += line(`M${front}-${size}Q${front + size * .7} 0 ${front} ${size}`, i % 2 ? '#efbd99' : '#ffe8c6', 4 - i * .6, 1 - i * .15);
    }
    art += at(travel * .4, -30, '<path d="M-7 12V-17L11-22V5M-7-10L11-15" fill="none" stroke="#ffe1c0" stroke-width="3"/><ellipse cx="-12" cy="13" rx="7" ry="4" fill="#ffe1c0"/><ellipse cx="6" cy="6" rx="7" ry="4" fill="#ffe1c0"/>');
  } else if (style === 'guard') {
    world = true;
    art = at(x, y - 10, '<path d="M0-61L43-43 36 10Q29 42 0 58Q-29 42-36 10L-43-43Z" fill="#95c98c33" stroke="#bfe9ac" stroke-width="4"/><path d="M0-40L27-29 22 6Q18 23 0 37Q-18 23-22 6L-27-29Z" fill="none" stroke="#e5ffd7" stroke-width="2"/><path d="M-13-3L-2 10 19-17" fill="none" stroke="#edffcf" stroke-width="5"/>', 0, .72 + Math.sin(t * Math.PI) * .3);
  } else if (style === 'transform') {
    world = true;
    const body = '<path d="M-36 31Q-49 8-25-14Q-20-40 4-33Q33-44 37-17Q58 3 34 29Q14 53-4 31Q-25 51-36 31Z" fill="#b891cf33" stroke="#e8c5f4" stroke-width="3"/><path d="M-12-1L-7 1M12-1L7 1M-7 15Q0 21 7 15" fill="none" stroke="#f4dcfa" stroke-width="3"/>';
    art = at(x, y - 10, body, 0, .8 + Math.sin(t * Math.PI) * .2);
    for (let i = 0; i < count + 1; i++) art += at(x + Math.cos(i * 6.28 / (count + 1) + phase * 4) * 57, y - 10 + Math.sin(i * 6.28 / (count + 1) + phase * 4) * 57, '<path d="M0-10L3-3 10 0 3 3 0 10-3 3-10 0-3-3Z" fill="#f7dcff"/>');
  }
  const opacity = p < .9 ? 1 : (1 - p) * 10;
  const label = esc(e.attackName || ''), labelX = Math.max(85, Math.min(515, x)), labelY = Math.max(30, y - 118);
  const width = Math.max(80, Math.min(205, String(e.attackName || '').length * 8 + 18));
  const title = label && !reducedMotion && p < .82 ? `<g opacity="${Math.min(1, (1 - p / .82) * 4)}"><rect x="${labelX - width / 2}" y="${labelY - 17}" width="${width}" height="26" rx="8" fill="#10271e" fill-opacity=".94" stroke="${color}" stroke-opacity=".6"/><text x="${labelX}" y="${labelY + 1}" text-anchor="middle" fill="${color}" font-family="system-ui,sans-serif" font-size="14" font-weight="750">${label}</text></g>` : '';
  return `<g data-attack="${style}" opacity="${opacity}">${world ? art : at(x, y, art, angle)}${title}</g>`;
}

function impact(style, x, y, p, phase, color, reducedMotion) {
  const spread = 24 + (reducedMotion ? .4 : p) * 48;
  const count = reducedMotion ? 3 : 6;
  let art = '';
  if (['water-jet','hydro-pump','surf','water-tail'].includes(style)) {
    for (let i = 0; i < count; i++) art += at(0, 0, `<path d="M0-${spread}Q-14-${spread - 15} 0-${spread - 23}Q14-${spread - 15} 0-${spread}Z" fill="#9beaff" stroke="#dbffff" stroke-width="1.5"/>`, i * 360 / count);
    art += `<ellipse cy="26" rx="${spread}" ry="${style === 'surf' ? 17 : 8}" fill="none" stroke="#b5f2ff" stroke-width="3"/>`;
    if (style === 'hydro-pump') art += `<ellipse rx="${spread * .4}" ry="${spread}" fill="none" stroke="#e7ffff" stroke-width="4"/>`;
    if (style === 'water-tail') art += line('M-45-33Q25-47 38 26', '#defaff', 5);
  } else if (style === 'bubble') {
    for (let i = 0; i < count; i++) art += at(Math.cos(i * 6.28 / count) * spread, Math.sin(i * 6.28 / count) * spread, line('M-9-5L-15-9M9-5L15-9M0 10V17', '#c9f7ff', 2));
  } else if (style === 'whirlpool') {
    art = at(0, 0, '<path d="M-50 0C-35-45 56-35 52 6C40 53-50 42-33 0C-19-28 39-19 25 10C12 31-18 21-9 0" fill="none" stroke="#a1edfa" stroke-width="6"/>', phase * 150, .7 + p * .5);
  } else if (['lightning','thunderstorm','electric-orb','electric-charge'].includes(style)) {
    for (let i = 0; i < count; i++) art += at(0, 0, line(`M0-14L-7-${spread * .55} 4-${spread * .5} 0-${spread}`, '#ffe887', style === 'thunderstorm' ? 5 : 3), i * 360 / count + (style === 'electric-orb' ? phase * 80 : 0));
    if (style === 'electric-orb') art += `<circle r="${spread * .6}" fill="none" stroke="#fff7c4" stroke-width="3"/>`;
    if (style === 'electric-charge') art += line('M-73 30H52M-53 38H71', '#ffe7a5', 3);
  } else if (['ice-beam','snowstorm','icicle'].includes(style)) {
    for (let i = 0; i < count; i++) art += at(Math.cos(i * 6.28 / count) * spread, Math.sin(i * 6.28 / count) * spread, style === 'snowstorm' ? snowflake(12) : shard, i * 360 / count, style === 'snowstorm' ? 1 : .45);
    if (style === 'ice-beam') art += `<path d="M-22-28L3-41 31-17 23 31-6 41-31 13Z" fill="#a7ebff22" stroke="#c5f9ff" stroke-width="3"/>`;
  } else if (style === 'psychic-wave') {
    art = `<ellipse rx="${spread}" ry="${spread * .6}" fill="none" stroke="#fab9e8" stroke-width="4"/><ellipse rx="${spread * .65}" ry="${spread}" fill="none" stroke="#d4a7f6" stroke-width="3" transform="rotate(30)"/>`;
  } else if (style === 'psybeam') {
    art = `<path d="M0-${spread}L${spread * .65} 0 0 ${spread}-${spread * .65} 0Z" fill="#c187df22" stroke="#e5b9fa" stroke-width="3"/><path d="M0-${spread * .6}L${spread * .4} 0 0 ${spread * .6}-${spread * .4} 0Z" fill="#fff0fa66"/>`;
  } else if (style === 'shadow-ball') {
    art = `<circle r="${spread * .7}" fill="#40304f77" stroke="#b293db" stroke-width="4"/>`;
    for (let i = 0; i < count; i++) art += at(0, -spread, '<path d="M-11-5Q2-25 11-5Q-7-10-11-5Z" fill="#ccb2ec"/>', i * 360 / count + phase * 100);
  } else if (style === 'night-bite') {
    art = at(-22, -18, tooth, -25, .7) + at(22, -18, tooth, 25, .7) + at(0, 22, tooth, 180, .8) + line('M-40-2L-52-9M40-2L52-9', '#ddc7f1', 3);
  } else if (style === 'dark-pulse') {
    art = `<ellipse rx="${spread}" ry="${spread * .75}" fill="#36283f44" stroke="#ac8ac8" stroke-width="5"/><ellipse rx="${spread * .6}" ry="${spread * .4}" fill="none" stroke="#dac6e8" stroke-width="2"/>`;
  } else if (style === 'rock-fall') {
    for (let i = 0; i < count; i++) art += at(Math.cos(i * 6.28 / count) * spread, 18 + Math.sin(i * 6.28 / count) * spread * .45, rock, phase * 80 + i * 45, .33);
    art += `<ellipse cy="26" rx="${spread}" ry="11" fill="#bfa77944"/>`;
  } else if (style === 'mud-shot') {
    art = `<path d="M-51 15Q-68-6-28-4Q-9-19 10-3Q43-20 51 10Q72 27 31 33Q10 48-8 30Q-48 44-51 15Z" fill="#a18c65aa" stroke="#d5c3a3" stroke-width="2" transform="scale(${.65 + p * .6})"/>`;
  } else if (style === 'metal-claw') {
    art = line('M-27-45L-37 40M4-50L-3 46M35-41L23 38', '#f4ffff', 5) + line('M-48-30L-61-40M48 25L59 35', '#b8d9e5', 3);
  } else if (style === 'steel-beam') {
    art = `<path d="M0-${spread}L${spread * .8}-${spread * .5}V${spread * .5}L0 ${spread}-${spread * .8} ${spread * .5}V-${spread * .5}Z" fill="none" stroke="#dafaff" stroke-width="4"/>` + line('M-24-24L24 24M24-24L-24 24', '#f5ffff', 5);
  } else if (style === 'punch' || style === 'kick') {
    const shape = style === 'punch' ? fist : foot;
    art = at(0, 0, shape, style === 'punch' ? 80 : -20, .7 * (1 - p * .45));
    for (let i = 0; i < count; i++) art += at(0, 0, line(`M0-${spread * .6}V-${spread}`, '#ffe0b5', 4), i * 360 / count + (style === 'kick' ? 30 : 0));
  } else if (style === 'bug-swarm') {
    for (let i = 0; i < count; i++) art += at(Math.cos(i * 6.28 / count + phase) * spread, Math.sin(i * 6.28 / count + phase) * spread * .75, beetle, i * 60 + phase * 120, .42);
  } else if (style === 'web') {
    art = web(spread);
  } else if (style === 'wing-gust') {
    art = at(0, 0, '<path d="M-48 0C-38-48 62-35 47 11C30 55-55 39-32 0C-10-29 37-17 22 9M-66 25Q0 70 63 10" fill="none" stroke="#c5f4e6" stroke-width="4"/>', phase * 130);
  } else if (style === 'drill') {
    for (let i = 0; i < 3; i++) art += `<ellipse rx="${spread - i * 15}" ry="${(spread - i * 15) * .5}" fill="none" stroke="#dceef3" stroke-width="${4 - i}" transform="rotate(${phase * 100 + 30})"/>`;
    art += line('M-22-22L23 22M22-22L-23 22', '#f5ffff', 2);
  } else if (style === 'hyper-beam') {
    art = `<circle r="${spread * .55}" fill="#ffefbd99" stroke="#fffbe3" stroke-width="4"/>`;
    for (let i = 0; i < 8; i++) art += at(0, 0, line(`M0-${spread * .75}V-${spread * 1.3}`, '#fff4c9', 4), i * 45);
  } else if (style === 'sound-wave') {
    for (let i = 0; i < 3; i++) art += `<ellipse rx="${spread - i * 12}" ry="${(spread - i * 12) * .7}" fill="none" stroke="${i % 2 ? '#dcb797' : '#ffe5c8'}" stroke-width="${3 - i * .5}"/>`;
  } else if (style === 'guard') {
    art = '<path d="M0-48L33-32 28 11Q19 35 0 45Q-19 35-28 11L-33-32Z" fill="#b1db8c22" stroke="#d9f6c7" stroke-width="3"/>' + line('M-9-6L0 5 15-14', '#efffe2', 4);
  } else if (style === 'transform') {
    for (let i = 0; i < count; i++) art += at(Math.cos(i * 6.28 / count + phase * 3) * spread, Math.sin(i * 6.28 / count + phase * 3) * spread, '<path d="M0-13L4-4 13 0 4 4 0 13-4 4-13 0-4-4Z" fill="#f2d4ff"/>');
    art += '<ellipse rx="24" ry="35" fill="#d5b1ee33" stroke="#edd6ff" stroke-width="2"/>';
  }
  return `<g data-impact="${style}" transform="translate(${x} ${y})" opacity="${1 - p}">${art}</g>`;
}
