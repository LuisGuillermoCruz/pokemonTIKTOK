// SVG effects use the server's attack style and clock, so every view shows the same move.
import { SIGNATURE_STYLES, renderSignatureAttack } from './signature-attacks.js';
import { EXTRA_STYLES, renderExtraAttack } from './extra-attacks.js';
export const ATTACK_STYLES = Object.freeze(['flame', 'water', 'leaf', 'bolt', 'ice', 'psychic', 'rock', 'poison', 'shadow', 'slash', 'charge', ...SIGNATURE_STYLES, ...EXTRA_STYLES]);
const clamp = n => Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
const escape = text => String(text).slice(0, 50).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const colors = { flame: '#ff9d49', water: '#74ddff', leaf: '#b9f878', bolt: '#ffe66d', ice: '#c0f7ff', psychic: '#f6a1ff', rock: '#d8b68a', poison: '#d29aff', shadow: '#ad91ff', slash: '#f6f8d4', charge: '#ffe5ab' };
const leaf = '<path d="M-15 0Q-3-19 16 0Q0 16-15 0Z" fill="#b9f878" stroke="#4c9d49" stroke-width="2"/><path d="M-11 0H12" stroke="#eaffbe" stroke-width="1.5"/>';
const rock = '<path d="M-14-5L-5-15 10-10 16 4 4 14-12 9Z" fill="#ad8864" stroke="#ebd1a3" stroke-width="2"/><path d="M-5-15L-2 1 16 4M-2 1L-12 9" fill="none" stroke="#735b4d" stroke-width="2"/>';
const crystal = '<path d="M0-22L11-4 0 21-11-4Z" fill="#c9f9ff" stroke="#71d5ff" stroke-width="2"/><path d="M0-22V21M-11-4H11" stroke="#fff" stroke-width="1.5"/>';

export function renderAttackEffect(e, progress, { reducedMotion = false } = {}) {
  if (!e || typeof e !== 'object') return '';
  if (EXTRA_STYLES.includes(e.style)) return renderExtraAttack(e, progress, { reducedMotion });
  if (SIGNATURE_STYLES.includes(e.style)) return renderSignatureAttack(e, progress, { reducedMotion });
  const p = clamp(progress);
  if (p >= 1 || !['projectile', 'impact'].includes(e.type)) return '';
  const style = ATTACK_STYLES.includes(e.style) ? e.style : 'charge';
  const color = colors[style];
  const x = clamp(e.x / 100) * 600, y = clamp(e.y / 100) * 900;
  if (e.type === 'impact') return renderImpact(style, x, y, p, color, reducedMotion);
  const dx = clamp(e.toX / 100) * 600 - x, dy = clamp(e.toY / 100) * 900 - y;
  const length = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const t = clamp(p / .9);
  const visible = p < .9 ? 1 : (1 - p) * 10;
  const travel = length * t;
  const repetitions = reducedMotion ? 1 : 3;
  let art = '';
  if (style === 'bolt') {
    const reach = length * Math.min(1, t * 3);
    const segments = Math.max(4, Math.ceil(reach / 22));
    let path = 'M0 0';
    for (let i = 1; i < segments; i++) path += `L${reach * i / segments} ${((i % 2) * 2 - 1) * (9 + Math.sin(p * 24 + i) * 5)}`;
    path += `L${reach} 0`;
    art = `<path d="${path}" fill="none" stroke="#f7bd3f" stroke-width="12" opacity=".2"/><path d="${path}" fill="none" stroke="${color}" stroke-width="5" stroke-linejoin="miter"/><path d="${path}" fill="none" stroke="#fffce5" stroke-width="2"/>`;
  } else if (style === 'flame') {
    for (let i = repetitions; i >= 0; i--) {
      const at = Math.max(0, travel - i * 16);
      const pulse = 1 + Math.sin(p * 22 + i) * .13;
      art += `<g transform="translate(${at} ${Math.sin(i + p * 15) * 5}) scale(${pulse})" opacity="${1 - i * .15}"><path d="M18 0Q3-22-25-10L-12-2-32 5Q-9 23 18 0Z" fill="#ff6238"/><path d="M14 0Q-1-12-18-5L-6 1-18 8Q0 12 14 0Z" fill="#ffd66c"/><path d="M9 0L-7-3-2 4Z" fill="#fff4c2"/></g>`;
    }
  } else if (style === 'water') {
    for (let i = 0; i < repetitions; i++) {
      const at = Math.max(0, travel - i * 24);
      art += `<g transform="translate(${at} ${Math.sin(p * 18 - i) * 7})" opacity="${1 - i * .22}"><path d="M-22-9Q-8-22 13-7Q27 9 8 17Q-12 23-18 8Q-8 14 3 7Q13-2 2-7Q-6-12-22-9Z" fill="#51c4f0" stroke="#c3f8ff" stroke-width="2"/><circle cx="-23" cy="13" r="4" fill="#c3f8ff"/></g>`;
    }
  } else if (style === 'leaf' || style === 'rock' || style === 'ice') {
    for (let i = 0; i < repetitions; i++) {
      const at = Math.max(0, travel - i * 24);
      const offset = Math.sin(t * Math.PI) * (i - 1) * 24;
      art += `<g transform="translate(${at} ${offset}) rotate(${style === 'ice' ? 90 : p * (style === 'leaf' ? 520 : 240) + i * 55}) scale(${1 - i * .12})">${style === 'leaf' ? leaf : style === 'rock' ? rock : crystal}</g>`;
    }
  } else if (style === 'psychic') {
    for (let i = 0; i < repetitions; i++) {
      const at = Math.max(0, travel - i * 27);
      art += `<g transform="translate(${at} 0)"><ellipse rx="${8 + i * 2}" ry="${21 + Math.sin(p * 15 - i) * 5}" fill="#db8eff11" stroke="${i === 0 ? '#ffe0ff' : '#da86f2'}" stroke-width="${3 - i * .5}"/><ellipse rx="${4 + i}" ry="${12 + i * 2}" fill="none" stroke="#ffbaf3" stroke-width="1.5"/></g>`;
    }
  } else if (style === 'poison') {
    for (let i = 0; i < repetitions; i++) {
      const at = Math.max(0, travel - i * 20), offset = Math.sin(p * 13 + i * 2) * 9;
      art += `<g transform="translate(${at} ${offset})" opacity="${1 - i * .2}"><path d="M15 0Q11-17-8-11Q-24-3-10 11Q8 20 15 0Z" fill="#a971cb" stroke="#e2b6ff" stroke-width="2"/><circle cx="4" cy="-4" r="3" fill="#ddf890"/><circle cx="-15" cy="-17" r="${3 + i}" fill="#bb8de0"/></g>`;
    }
  } else if (style === 'shadow') {
    for (let i = 0; i < repetitions; i++) {
      art += `<g transform="translate(${Math.max(0, travel - i * 22)} 0) rotate(${p * 120})" opacity="${1 - i * .25}"><path d="M0-23C32-16 32 18 0 23C15 8 13-9 0-23Z" fill="#b098f5" stroke="#e0ccff" stroke-width="2"/><ellipse cx="5" rx="9" ry="14" fill="#392b55"/></g>`;
    }
  } else if (style === 'slash') {
    // Three claws appear at the rival; the short approach streak makes this a melee move.
    art = `<path d="M${Math.max(0, travel - 65)}-3H${travel}" stroke="#f3ffd6" stroke-width="2" opacity=".55"/>`;
    if (t > .3) for (let i = 0; i < 3; i++) art += `<path d="M${length - 17 + i * 14} -30Q${length - 37 + i * 14} 0 ${length - 21 + i * 14} 26Q${length - 29 + i * 14} 0 ${length - 17 + i * 14}-30Z" fill="${i === 1 ? '#fffde3' : '#caedca'}" opacity="${Math.sin(clamp((t - .3) / .7) * Math.PI) * .8 + .2}"/>`;
  } else {
    art = `<g transform="translate(${travel} 0)"><path d="M-55-18H-12M-68-3H-5M-50 13H-15" stroke="#ffedbf" stroke-width="3" stroke-linecap="round"/><path d="M-3-19L14-7 5 0 16 10-3 22 0 7-13 0 0-7Z" fill="#ffe2a0" stroke="#fff7dc" stroke-width="2"/></g>`;
  }
  const label = escape(e.attackName || '');
  const labelX = Math.max(85, Math.min(515, x)), labelY = Math.max(30, y - 118);
  const labelWidth = Math.max(80, Math.min(205, String(e.attackName || '').length * 8 + 18));
  const title = label && !reducedMotion && p < .82 ? `<g opacity="${Math.min(1, (1 - p / .82) * 4)}"><rect x="${labelX - labelWidth / 2}" y="${labelY - 17}" width="${labelWidth}" height="26" rx="8" fill="#10271e" fill-opacity=".94" stroke="${color}" stroke-opacity=".6"/><text x="${labelX}" y="${labelY + 1}" text-anchor="middle" fill="${color}" font-family="system-ui,sans-serif" font-size="14" font-weight="750">${label}</text></g>` : '';
  return `<g data-attack="${style}" opacity="${visible}"><g transform="translate(${x} ${y}) rotate(${angle})">${art}</g>${title}</g>`;
}

function renderImpact(style, x, y, p, color, reducedMotion) {
  const spread = reducedMotion ? 24 : 12 + p * 39;
  let art = '';
  if (style === 'bolt') {
    for (let i = 0; i < 5; i++) art += `<path transform="rotate(${i * 72})" d="M0-5L-7-${spread * .6} 3-${spread * .5} 0-${spread}" fill="none" stroke="#ffed81" stroke-width="3"/>`;
  } else if (style === 'psychic' || style === 'shadow') {
    art = `<ellipse rx="${spread}" ry="${spread * .65}" fill="${style === 'shadow' ? '#39255266' : '#dc91fc22'}" stroke="${color}" stroke-width="3"/><ellipse rx="${spread * .6}" ry="${spread}" fill="none" stroke="${style === 'shadow' ? '#e3c5ff' : '#ffd4ff'}" stroke-width="2" transform="rotate(${p * 140})"/>`;
  } else if (style === 'slash') {
    for (let i = -1; i <= 1; i++) art += `<path d="M${i * 16 - 10}-30Q${i * 16 - 30} 0 ${i * 16 + 5} 30" fill="none" stroke="${color}" stroke-width="${4 - p * 3}" transform="rotate(-30)"/>`;
  } else if (style === 'charge') {
    art = `<ellipse cy="15" rx="${spread}" ry="${spread * .35}" fill="none" stroke="${color}" stroke-width="3"/><path d="M-8-23L1-10 19-22 10-2 28 5 11 12 15 29-2 17-18 27-14 9-29 0-11-5Z" fill="#fff0b8" transform="scale(${1 - p * .7})"/>`;
  } else {
    const count = reducedMotion ? 3 : 6;
    for (let i = 0; i < count; i++) {
      const angle = i * 360 / count;
      let particle;
      if (style === 'leaf') particle = `<g transform="scale(.55) rotate(${p * 280})">${leaf}</g>`;
      else if (style === 'rock') particle = `<g transform="scale(.4) rotate(${p * 210})">${rock}</g>`;
      else if (style === 'ice') particle = `<g transform="scale(.5)">${crystal}</g>`;
      else if (style === 'water') particle = '<path d="M0-12Q-12 4 0 8Q12 4 0-12Z" fill="#8ee4ff" stroke="#d8faff" stroke-width="1.5"/>';
      else if (style === 'poison') particle = `<circle r="${7 + Math.sin(i) * 2}" fill="#b38ad5aa" stroke="#e4b4ff" stroke-width="2"/>`;
      else particle = '<path d="M0-16Q-14 1 0 10Q14 2 0-16Z" fill="#ff9846"/><path d="M0-6Q-5 2 0 5Q5 2 0-6Z" fill="#fff0ad"/>';
      art += `<g transform="rotate(${angle}) translate(0 ${-spread})">${particle}</g>`;
    }
    if (style === 'water' || style === 'rock') art += `<ellipse cy="14" rx="${spread}" ry="${spread * .32}" fill="none" stroke="${color}" stroke-width="2"/>`;
  }
  return `<g data-impact="${style}" transform="translate(${x} ${y})" opacity="${1 - p}">${art}</g>`;
}
