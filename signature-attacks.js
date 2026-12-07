// Signature moves have their own silhouettes and paths; all particles are deterministic.
export const SIGNATURE_STYLES = Object.freeze([
  'flamethrower', 'fire-spin', 'fire-blast', 'heat-wave', 'dragon-claw', 'air-slash', 'dragon-pulse', 'flare-blitz',
  'vine-whip', 'solar-beam', 'petal-storm', 'seed-bomb', 'sludge-bomb', 'earthquake', 'energy-ball',
]);
const clamp = value => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
const position = (value, scale) => clamp(value / 100) * scale;
const escape = value => String(value).slice(0, 50).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]));
const COLORS = Object.freeze({
  flamethrower: '#ffc45e', 'fire-spin': '#ff9c56', 'fire-blast': '#ffbe63', 'heat-wave': '#ffc78e',
  'dragon-claw': '#d9a5ff', 'air-slash': '#d8fff0', 'dragon-pulse': '#b5c3ff', 'flare-blitz': '#ffac5b',
  'vine-whip': '#a7ed73', 'solar-beam': '#fff6a2', 'petal-storm': '#ffb7dc', 'seed-bomb': '#dce994',
  'sludge-bomb': '#deb3ff', earthquake: '#e2c298', 'energy-ball': '#b6ff95',
});
const flame = '<path d="M0-23C-4-7-18-6-12 9C-6 22 14 16 13 3C12-6 6-11 7-17L1-7Z" fill="#ff743b"/><path d="M0-8C-10 6-3 15 5 9C11 4 5-2 0-8Z" fill="#fff0a5"/>';
const petal = '<path d="M-15 0C-18-14-2-22 9-9L16 0C3-4-3 13-15 0Z" fill="#ff9bcd" stroke="#ffe4ee" stroke-width="1.4"/>';
const seed = '<path d="M0-23C-16-17-21 7-9 19C4 30 23 12 17-3C13-12 5-18 0-23Z" fill="#b18a49" stroke="#f8e4a3" stroke-width="2"/><path d="M0-20C9-2-9 4-4 20" fill="none" stroke="#6b542f" stroke-width="3"/><path d="M1-20C-15-33-18-17 1-20C11-38 23-23 1-20Z" fill="#abd66b" stroke="#517e3d" stroke-width="1.5"/>';
const crescent = '<path d="M-16-59C59-38 62 37-16 59C27 28 27-27-16-59Z" fill="#d8fff2" stroke="#ffffff" stroke-width="2"/>';
const sludge = '<path d="M-27-10C-34-31-6-38 6-26C24-40 43-17 30-3C45 13 20 35 5 24C-14 39-36 20-26 6C-42-3-40-19-27-10Z" fill="#8d4aa9" stroke="#d7a0f0" stroke-width="3"/><path d="M-14-10C-10-23 4-18 10-11" fill="none" stroke="#e7c0ff" stroke-width="4" stroke-linecap="round"/><circle cx="13" cy="9" r="5" fill="#b8dc75"/>';
function star(outer, inner, arms = 5, rotation = -90) {
  let path = '';
  for (let index = 0; index < arms * 2; index++) {
    const angle = (rotation + index * 180 / arms) * Math.PI / 180;
    const radius = index % 2 ? inner : outer;
    path += `${index ? 'L' : 'M'}${Math.cos(angle) * radius} ${Math.sin(angle) * radius}`;
  }
  return `${path}Z`;
}
function claws(phase = 0, color = '#c891ff') {
  let art = '';
  for (let index = 0; index < 3; index++) {
    const x = (index - 1) * 22;
    art += `<path d="M${x + 24}-54C${x - 24}-21 ${x - 28} 15 ${x - 8} 53C${x - 13} 12 ${x + 5}-18 ${x + 24}-54Z" fill="${color}" stroke="#f3dcff" stroke-width="1.5" transform="rotate(${phase})"/>`;
  }
  return art;
}
function quake(x, y, spread, phase, reducedMotion) {
  let art = `<ellipse cx="${x}" cy="${y + 12}" rx="${spread}" ry="${spread * .28}" fill="none" stroke="#c8a66a" stroke-width="3" opacity=".7"/>`;
  const count = reducedMotion ? 4 : 7;
  for (let index = 0; index < count; index++) {
    const angle = index * Math.PI * 2 / count;
    const ex = x + Math.cos(angle) * spread, ey = y + Math.sin(angle) * spread * .4;
    const mx = x + (ex - x) * .5, my = y + (ey - y) * .5;
    const path = `M${x} ${y}L${mx + 8} ${my - 7} ${mx - 8} ${my + 8} ${ex} ${ey}`;
    art += `<path d="${path}" fill="none" stroke="#14271c" stroke-width="8" stroke-linejoin="bevel"/><path d="${path}" fill="none" stroke="#dfba78" stroke-width="2"/>`;
    if (!reducedMotion) art += `<path d="M${ex - 6} ${ey - 2 - phase * 22}l5-8 9 5-4 8Z" fill="#c4a370" opacity=".8"/>`;
  }
  return art;
}

export function renderSignatureAttack(e, progress, { reducedMotion = false } = {}) {
  if (!SIGNATURE_STYLES.includes(e?.style) || !['projectile', 'impact'].includes(e.type)) return '';
  const p = clamp(progress);
  if (p >= 1) return '';
  const style = e.style, x = position(e.x, 600), y = position(e.y, 900);
  const phase = reducedMotion ? 0 : p;
  if (e.type === 'impact') return impact(style, x, y, p, phase, reducedMotion);
  const toX = position(e.toX, 600), toY = position(e.toY, 900);
  const dx = toX - x, dy = toY - y, length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const t = clamp(p / .9), at = length * t;
  const visible = p < .9 ? 1 : (1 - p) * 10;
  let art = '';
  let worldSpace = false;

  if (style === 'flamethrower') {
    const width = 8 + t * 22;
    art = `<path d="M0-4Q${at * .48}-${width * .65} ${at}-${width}Q${at + 17} 0 ${at} ${width}Q${at * .48} ${width * .65} 0 4Z" fill="#f56632" stroke="#ffb04f" stroke-width="3"/><path d="M0-2L${at}-${width * .42}Q${at + 10} 0 ${at} ${width * .42}L0 2Z" fill="#ffec91"/>`;
    const count = reducedMotion ? 2 : 7;
    for (let index = 0; index < count; index++) {
      const ratio = (index + 1) / count;
      art += `<g transform="translate(${at * ratio} ${Math.sin(phase * 28 + index) * width * .4}) rotate(90) scale(${.35 + ratio * .6})">${flame}</g>`;
    }
  } else if (style === 'fire-spin') {
    art = `<g transform="translate(${at} 0)"><ellipse cy="43" rx="38" ry="10" fill="#ff7a3633" stroke="#ffb04b" stroke-width="2"/>`;
    for (let index = 0; index < 3; index++) {
      const sway = Math.sin(phase * 22 + index * 2) * 12;
      art += `<path d="M${-28 + sway} 37C64 11-64-5 31-33C-3-41-24-35-13-54C-6-34 53-39 40-17C-11 7 52 15 ${-28 + sway} 37Z" fill="${index === 1 ? '#ffe995' : '#ff7d37'}" opacity="${.8 - index * .15}" transform="translate(0 ${index * 5}) scale(${1 - index * .12})"/>`;
    }
    art += '</g>';
  } else if (style === 'fire-blast') {
    const size = 30 + t * 23;
    art = `<g transform="translate(${at} 0) rotate(${phase * 35})"><path d="${star(size, size * .3)}" fill="#ff7137" stroke="#ffc75c" stroke-width="5"/><path d="${star(size * .72, size * .17)}" fill="#ffed9b"/><path d="${star(size * .35, size * .12)}" fill="#fffbe1"/></g>`;
  } else if (style === 'heat-wave') {
    const count = reducedMotion ? 2 : 4;
    for (let index = count - 1; index >= 0; index--) {
      const front = Math.max(0, at - index * 38), height = 40 + t * 35 - index * 5;
      art += `<g transform="translate(${front} 0)" opacity="${1 - index * .18}"><path d="M-16-${height}Q44 0-16 ${height}L-2 ${height}Q57 0-2-${height}Z" fill="#ff985044"/><path d="M-10-${height}Q49 0-10 ${height}" fill="none" stroke="${index % 2 ? '#ffbe7f' : '#fff1bd'}" stroke-width="${4 - index * .5}"/><path d="M-31-${height * .7}Q7 0-31 ${height * .7}" fill="none" stroke="#ff905a" stroke-width="2"/></g>`;
    }
  } else if (style === 'dragon-claw') {
    art = `<path d="M${Math.max(0, at - 85)}-11Q${at - 25}-38 ${at + 18}-12M${Math.max(0, at - 80)} 12Q${at - 23} 40 ${at + 18} 12" fill="none" stroke="#9e67e9" stroke-width="4"/>`;
    art += `<g transform="translate(${at} 0) rotate(-24)">${claws(reducedMotion ? 0 : Math.sin(p * Math.PI) * 12)}</g>`;
  } else if (style === 'air-slash') {
    art = `<g transform="translate(${at} 0) rotate(${reducedMotion ? 0 : -18 + t * 35})">${crescent}<path d="M-39-46Q14 0-39 46M-59-26Q-20 0-59 26" fill="none" stroke="#a3e9dc" stroke-width="3"/><path d="M-14-73Q61-55 75-6M-12 73Q61 55 75 6" fill="none" stroke="#eafff4" stroke-width="2" opacity=".7"/></g>`;
  } else if (style === 'dragon-pulse') {
    art = `<path d="M0 0Q${at * .25}-30 ${at * .5} 0T${at} 0M0 0Q${at * .25} 30 ${at * .5} 0T${at} 0" fill="none" stroke="#809dff" stroke-width="3" opacity=".65"/>`;
    art += `<g transform="translate(${at} 0)"><ellipse rx="14" ry="49" fill="#7a71dd22" stroke="#95b5ff" stroke-width="6"/><ellipse rx="8" ry="37" fill="none" stroke="#e5ddff" stroke-width="3"/><path d="M-14-14L20-27 10-9 32 0 10 9 20 27-14 14-1 0Z" fill="#b5b4ff" stroke="#edf1ff" stroke-width="2"/><path d="M-20-39Q-44 0-20 39" fill="none" stroke="#e0a7ff" stroke-width="3"/></g>`;
  } else if (style === 'flare-blitz') {
    art = `<g transform="translate(${at} 0)"><path d="M38 0L-5-36-16-19-85-35-60-13-143-9-91 2-132 22-47 15-72 39-10 25-4 40Z" fill="#f36332" stroke="#ff9d42" stroke-width="3"/><path d="M26 0Q2-37-24-11L-66-6-31 3-60 16-16 13Q10 26 26 0Z" fill="#ffd777"/><ellipse rx="14" ry="20" fill="#fff5be"/><path d="M-144-34H-78M-165 0H-105M-133 34H-70" stroke="#ffe4ae" stroke-width="3" stroke-linecap="round"/></g>`;
  } else if (style === 'vine-whip') {
    const curl = Math.sin(phase * 15) * 17;
    art = `<path d="M0-4C${at * .3}-62 ${at * .55} ${53 + curl} ${at} -7M0 4C${at * .3} 58 ${at * .7} ${-47 - curl} ${at} 7" fill="none" stroke="#386d35" stroke-width="11" stroke-linecap="round"/><path d="M0-4C${at * .3}-62 ${at * .55} ${53 + curl} ${at} -7M0 4C${at * .3} 58 ${at * .7} ${-47 - curl} ${at} 7" fill="none" stroke="#9ddf6e" stroke-width="5" stroke-linecap="round"/><path d="M${at}-7Q${at + 22}-30 ${at + 13}-40M${at} 7Q${at + 23} 24 ${at + 12} 38" fill="none" stroke="#d0f99a" stroke-width="3"/>`;
    art += `<path d="M${at * .35}-15q-25-28-28-5q5 16 28 5M${at * .7} 11q23 28 28 5q-7-16-28-5" fill="#79bd54" stroke="#c5ee92" stroke-width="1.5"/>`;
  } else if (style === 'solar-beam') {
    const charge = clamp(p / .28), reach = length * clamp((p - .25) / .65);
    art = `<circle r="${8 + charge * 17}" fill="#fcf1a8" stroke="#e5f881" stroke-width="3"/><circle r="${17 + charge * 16}" fill="none" stroke="#edff9a" stroke-width="2" opacity="${1 - charge * .65}"/>`;
    for (let index = 0; index < (reducedMotion ? 4 : 8); index++) art += `<path d="M0-35V-46" transform="rotate(${index * (reducedMotion ? 90 : 45) + phase * 35})" stroke="#f4ffac" stroke-width="3"/>`;
    if (reach > 0) art += `<path d="M0 0H${reach}" stroke="#bde65f" stroke-width="30" opacity=".26"/><path d="M0 0H${reach}" stroke="#fff48a" stroke-width="16"/><path d="M0 0H${reach}" stroke="#ffffe5" stroke-width="7"/><ellipse cx="${reach}" rx="7" ry="18" fill="#fffce1"/>`;
  } else if (style === 'petal-storm') {
    const count = reducedMotion ? 4 : 12;
    art = `<path d="M${Math.max(0, at - 88)}-39Q${at + 44}-14 ${at - 13} 38M${Math.max(0, at - 92)} 31Q${at + 38} 12 ${at - 7}-39" fill="none" stroke="#ed94c577" stroke-width="3"/>`;
    for (let index = 0; index < count; index++) {
      const orbit = index * Math.PI * 2 / count + phase * 9, radius = 26 + index % 3 * 12;
      art += `<g transform="translate(${at + Math.cos(orbit) * radius * .6 - index * 3} ${Math.sin(orbit) * radius}) rotate(${orbit * 180 / Math.PI + 20}) scale(${.6 + index % 3 * .14})">${petal}</g>`;
    }
  } else if (style === 'seed-bomb') {
    const lift = reducedMotion ? 0 : Math.sin(t * Math.PI) * 104;
    art = `<path d="M${Math.max(0, at - 52)} ${-lift + 16}q17 6 28-7" fill="none" stroke="#dbe9a3" stroke-width="2" opacity=".55"/><g transform="translate(${at} ${-lift}) rotate(${phase * 260}) scale(1.15)">${seed}</g>`;
  } else if (style === 'sludge-bomb') {
    const lift = reducedMotion ? 0 : Math.sin(t * Math.PI) * 59;
    for (let index = 0; index < (reducedMotion ? 1 : 3); index++) art += `<ellipse cx="${Math.max(0, at - 37 - index * 21)}" cy="${-lift + 13 + index * 8}" rx="${10 - index * 2}" ry="${7 - index}" fill="#a765bf" opacity="${.75 - index * .17}"/>`;
    art += `<g transform="translate(${at} ${-lift}) rotate(${phase * 60})">${sludge}</g>`;
  } else if (style === 'earthquake') {
    worldSpace = true;
    const targetX = x + dx * t, targetY = y + dy * t + 39;
    const bends = reducedMotion ? 4 : 8;
    let path = `M${x} ${y + 39}`;
    for (let index = 1; index <= bends; index++) {
      const ratio = index / bends, offset = index % 2 ? 9 : -9;
      path += `L${x + dx * t * ratio + offset} ${y + 39 + dy * t * ratio - offset}`;
    }
    art = `<path d="${path}" fill="none" stroke="#15241a" stroke-width="11" stroke-linejoin="bevel"/><path d="${path}" fill="none" stroke="#d5b37a" stroke-width="3"/>${quake(targetX, targetY, 26 + t * 31, phase, reducedMotion)}`;
  } else if (style === 'energy-ball') {
    art = `<g transform="translate(${at} 0)"><circle r="29" fill="#458e5077" stroke="#a2ed79" stroke-width="3"/><circle r="21" fill="#8dde6c"/><circle cx="-3" cy="-3" r="11" fill="#efffc1"/><ellipse rx="43" ry="12" fill="none" stroke="#d0ff9e" stroke-width="3" transform="rotate(${reducedMotion ? -30 : phase * 230 - 30})"/><ellipse rx="39" ry="13" fill="none" stroke="#74d68d" stroke-width="2" transform="rotate(${reducedMotion ? 60 : -phase * 180 + 60})"/><path d="M-17-28L-9-34-6-25M24 22L31 19 34 27" fill="none" stroke="#e9ffc3" stroke-width="2"/></g>`;
  }
  const label = escape(e.attackName || '');
  const labelX = Math.max(85, Math.min(515, x)), labelY = Math.max(30, y - 118);
  const labelWidth = Math.max(80, Math.min(205, String(e.attackName || '').length * 8 + 18));
  const title = label && !reducedMotion && p < .82 ? `<g opacity="${Math.min(1, (1 - p / .82) * 4)}"><rect x="${labelX - labelWidth / 2}" y="${labelY - 17}" width="${labelWidth}" height="26" rx="8" fill="#10271e" fill-opacity=".94" stroke="${COLORS[style]}" stroke-opacity=".6"/><text x="${labelX}" y="${labelY + 1}" text-anchor="middle" fill="${COLORS[style]}" font-family="system-ui,sans-serif" font-size="14" font-weight="750">${label}</text></g>` : '';
  return `<g data-attack="${style}" opacity="${visible}">${worldSpace ? art : `<g transform="translate(${x} ${y}) rotate(${angle})">${art}</g>`}${title}</g>`;
}

function impact(style, x, y, p, phase, reducedMotion) {
  const expansion = reducedMotion ? .45 : p, spread = 28 + expansion * 58;
  let art = '';
  if (style === 'flamethrower') {
    const count = reducedMotion ? 3 : 6;
    for (let index = 0; index < count; index++) art += `<g transform="translate(${(index - (count - 1) / 2) * (9 + expansion * 7)} ${9 - expansion * (16 + index % 3 * 20)}) scale(${.8 + index % 2 * .4})">${flame}</g>`;
    art += '<ellipse cy="18" rx="30" ry="8" fill="#ffb55566"/>';
  } else if (style === 'fire-spin') {
    art = `<ellipse cy="27" rx="${spread * .6}" ry="12" fill="#ff7d3722" stroke="#ffb352" stroke-width="2"/>`;
    for (let index = 0; index < 3; index++) art += `<path d="M-32 26C69-4-64-14 28-49C-12-46-43-27 0-12C45 0-13 12-32 26Z" fill="${index === 1 ? '#ffed9c' : '#ff803f'}" opacity=".7" transform="translate(${Math.sin(phase * 17 + index) * 8} ${index * 5 - p * 30}) scale(${1 + expansion * .4 - index * .1})"/>`;
  } else if (style === 'fire-blast') {
    art = `<path d="${star(spread, spread * .28)}" fill="#ff7839" stroke="#ffc85e" stroke-width="4"/><path d="${star(spread * .65, spread * .16)}" fill="#fff1af"/><path d="${star(spread * 1.35, spread * .4)}" fill="none" stroke="#ffb45d" stroke-width="2" opacity=".6"/>`;
  } else if (style === 'heat-wave') {
    for (let index = 0; index < 3; index++) art += `<path d="M${-spread - index * 5} ${25 - index * 22}Q0 ${-spread * .7 - index * 11} ${spread + index * 5} ${25 - index * 22}" fill="none" stroke="${index === 1 ? '#ffdfaa' : '#ffa369'}" stroke-width="${4 - index}"/>`;
    art += `<ellipse cy="20" rx="${spread}" ry="${spread * .23}" fill="#ffbf6822"/>`;
  } else if (style === 'dragon-claw') {
    art = `<g transform="rotate(-27) scale(${.8 + expansion * .45})">${claws(0, '#c085f4')}</g><path d="M-46 30L-15-23 5 17 42-33" fill="none" stroke="#efd7ff" stroke-width="2"/>`;
  } else if (style === 'air-slash') {
    art = `<g transform="rotate(${reducedMotion ? -35 : -35 + phase * 80}) scale(${.65 + expansion * .5})">${crescent}</g><g transform="rotate(${reducedMotion ? 145 : 145 + phase * 80}) scale(${.5 + expansion * .4})">${crescent}</g><path d="M-${spread}-18Q0-${spread} ${spread} 12M-${spread} 16Q0 ${spread} ${spread}-11" fill="none" stroke="#bbf3df" stroke-width="2"/>`;
  } else if (style === 'dragon-pulse') {
    art = `<ellipse rx="${spread}" ry="${spread * .8}" fill="#8271dc22" stroke="#b8c5ff" stroke-width="5"/><ellipse rx="${spread * .68}" ry="${spread * .55}" fill="none" stroke="#d4adff" stroke-width="3"/><path d="${star(27 * (1 - p * .6), 10, 4, 0)}" fill="#edf0ff"/>`;
    if (!reducedMotion) for (let index = 0; index < 4; index++) art += `<path d="M0-9L5 0 0 9-5 0Z" fill="#cbd5ff" transform="rotate(${index * 90 + phase * 50}) translate(0 ${-spread - 10})"/>`;
  } else if (style === 'flare-blitz') {
    art = `<path d="M-76-24L-24-12-30-38 7-19 42-35 32-7 77 0 34 10 48 34 6 19-18 36-20 14-77 24-53 0Z" fill="#ff813e" stroke="#ffcf79" stroke-width="3" transform="scale(${.8 + expansion * .5})"/><ellipse rx="27" ry="20" fill="#fff0b0"/><path d="M-75 41H70M-94 48H82" stroke="#ffd393" stroke-width="2" opacity=".7"/>`;
  } else if (style === 'vine-whip') {
    art = `<path d="M-42-30C34-55 62 13 11 37C-40 64-71-7-26-26C17-44 40-14 22 8M36-33C-34-43-62 21-6 31" fill="none" stroke="#456f36" stroke-width="9"/><path d="M-42-30C34-55 62 13 11 37C-40 64-71-7-26-26C17-44 40-14 22 8M36-33C-34-43-62 21-6 31" fill="none" stroke="#b8ed87" stroke-width="4"/><path d="M-42-30q-26-26-24-4q7 19 24 4M36-33q27-22 25 1q-12 18-25-1" fill="#82c757" stroke="#d5f5a5" stroke-width="1.5"/>`;
  } else if (style === 'solar-beam') {
    art = `<circle r="${17 + expansion * 24}" fill="#fff5ac99" stroke="#f8ffd0" stroke-width="3"/><path d="M0-76V73M-12-55V53M12-55V53" stroke="#fff9b1" stroke-width="${6 - p * 4}"/>`;
    for (let index = 0; index < (reducedMotion ? 4 : 8); index++) art += `<path d="M0-${spread * .6}V-${spread}" transform="rotate(${index * (reducedMotion ? 90 : 45)})" stroke="#f5ffc0" stroke-width="3"/>`;
  } else if (style === 'petal-storm') {
    const count = reducedMotion ? 5 : 10;
    for (let index = 0; index < count; index++) art += `<g transform="rotate(${index * 360 / count + phase * 110}) translate(0 ${-spread}) rotate(30) scale(${.7 + index % 2 * .2})">${petal}</g>`;
    art += `<path d="${star(19, 11, 5)}" fill="#ffe7f0"/>`;
  } else if (style === 'seed-bomb') {
    art = `<path d="M-2-21C-27-28-32 12-8 23L-15 8-7 2-13-9Z" fill="#b79655" stroke="#f4dfa0" stroke-width="2" transform="translate(${-p * 26} ${p * 17}) rotate(${-phase * 60})"/><path d="M3-21C28-28 33 12 9 23L16 8 8 2 14-9Z" fill="#92723f" stroke="#f4dfa0" stroke-width="2" transform="translate(${p * 26} ${p * 17}) rotate(${phase * 60})"/>`;
    for (let index = 0; index < (reducedMotion ? 3 : 7); index++) art += `<g transform="rotate(${index * (reducedMotion ? 120 : 360 / 7)}) translate(0 ${-spread}) scale(.28)">${seed}</g>`;
    art += `<ellipse cy="31" rx="${spread}" ry="8" fill="#d9c28844"/>`;
  } else if (style === 'sludge-bomb') {
    art = `<path d="M-56 17C-74 1-30-7-16 3C4-11 27 1 35-1C73-12 82 22 52 27C65 44 21 48 11 35C-9 53-42 42-36 31C-66 39-79 22-56 17Z" fill="#9357acbb" stroke="#d2a0e8" stroke-width="2" transform="scale(${.6 + expansion * .7})"/>`;
    for (let index = 0; index < (reducedMotion ? 2 : 5); index++) art += `<circle cx="${(index - 2) * 17}" cy="${12 - expansion * (13 + index % 3 * 18)}" r="${5 + index % 2 * 3}" fill="#b77bc9" stroke="#e1b3f3" stroke-width="1.5"/>`;
    art += '<path d="M-25 26v19q5 10 10 0V29M21 29v27q6 11 11 0V26" fill="#a365ba"/>';
  } else if (style === 'earthquake') {
    art = quake(0, 40, 45 + expansion * 77, phase, reducedMotion);
    art += `<ellipse cy="40" rx="${spread * 1.3}" ry="${spread * .33}" fill="none" stroke="#c8ac7c" stroke-width="2" opacity=".5"/>`;
  } else if (style === 'energy-ball') {
    art = `<circle r="${spread * .55}" fill="#86d96233" stroke="#c1ff96" stroke-width="3"/><ellipse rx="${spread}" ry="${spread * .3}" fill="none" stroke="#ddffb8" stroke-width="3" transform="rotate(-25)"/><ellipse rx="${spread * .8}" ry="${spread * .3}" fill="none" stroke="#83e0a0" stroke-width="2" transform="rotate(55)"/><circle r="${17 * (1 - p * .65)}" fill="#f4ffd7"/>`;
    if (!reducedMotion) for (let index = 0; index < 4; index++) art += `<path d="M0-10Q-11 0 0 8Q10 0 0-10Z" fill="#bbef89" transform="rotate(${index * 90}) translate(0 ${-spread - 7})"/>`;
  }
  return `<g data-impact="${style}" transform="translate(${x} ${y})" opacity="${1 - p}">${art}</g>`;
}
