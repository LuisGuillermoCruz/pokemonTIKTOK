#!/usr/bin/env python3
"""Build a local arena selection from official PokéAPI CSVs; Python 3 + curl only.

Sources are the union of recorded version groups/methods (not a single game's
four-slot competitive moveset). Prefer damaging moves with different visuals;
only a short allowlist of genuine defensive status moves is used as guard.
"""
import csv
import hashlib
import json
import math
import subprocess
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CACHE = Path('/tmp/pokemon-move-data')
BASE = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/'
FILES = ['pokemon_moves.csv', 'moves.csv', 'move_names.csv', 'pokemon_types.csv', 'types.csv']
CACHE.mkdir(parents=True, exist_ok=True)


def fetch(name):
    target = CACHE / name
    if not target.exists():
        partial = target.with_suffix('.part')
        subprocess.run(['curl', '--fail', '--location', '--silent', '--show-error', '--retry', '2', '--max-time', '120', BASE + name, '-o', str(partial)], check=True)
        partial.rename(target)
    return target


with ThreadPoolExecutor(max_workers=5) as pool:
    list(pool.map(fetch, FILES))


def rows(name):
    with (CACHE / name).open(encoding='utf-8', newline='') as stream:
        yield from csv.DictReader(stream)


MOVES = {int(row['id']): row for row in rows('moves.csv')}
BY_SLUG = {row['identifier']: int(row['id']) for row in MOVES.values()}
SPANISH = {int(row['move_id']): row['name'] for row in rows('move_names.csv') if row['local_language_id'] == '7'}
TYPES = {int(row['id']): row['identifier'] for row in rows('types.csv')}
POKEMON_TYPES = defaultdict(list)
for row in rows('pokemon_types.csv'):
    if int(row['pokemon_id']) <= 251:
        POKEMON_TYPES[int(row['pokemon_id'])].append(TYPES[int(row['type_id'])])
LEARNSETS = defaultdict(set)
EVIDENCE = defaultdict(lambda: {'versionGroups': set(), 'methods': set()})
for row in rows('pokemon_moves.csv'):
    pokemon_id, move_id = int(row['pokemon_id']), int(row['move_id'])
    if not 1 <= pokemon_id <= 251:
        continue
    LEARNSETS[pokemon_id].add(move_id)
    evidence = EVIDENCE[pokemon_id, move_id]
    evidence['versionGroups'].add(int(row['version_group_id']))
    evidence['methods'].add(int(row['pokemon_move_method_id']))

GUARDS = set('harden iron-defense protect detect reflect light-screen safeguard defense-curl withdraw barrier amnesia endure mist acid-armor minimize cosmic-power cotton-guard wide-guard quick-guard kings-shield spiky-shield baneful-bunker obstruct mat-block'.split())
TRANSFORMS = {'transform', 'sketch'}
STYLE_GROUPS = {
    'flamethrower': 'flamethrower flame-burst',
    'fire-spin': 'fire-spin magma-storm',
    'fire-blast': 'fire-blast blast-burn inferno eruption sacred-fire',
    'heat-wave': 'heat-wave overheat burning-jealousy scorching-sands',
    'flare-blitz': 'flare-blitz flame-wheel flame-charge raging-fury',
    'flame': 'ember incinerate fire-pledge mystical-fire will-o-wisp',
    'dragon-claw': 'dragon-claw dragon-rush dual-chop dragon-hammer',
    'dragon-pulse': 'dragon-pulse dragon-breath draco-meteor outrage twister dragon-rage',
    'air-slash': 'air-slash air-cutter aeroblast',
    'wing-gust': 'gust hurricane fly wing-attack brave-bird acrobatics aerial-ace bounce pluck sky-attack',
    'vine-whip': 'vine-whip power-whip frenzy-plant grass-knot',
    'leaf': 'razor-leaf magical-leaf leaf-blade leaf-storm leafage leaf-tornado',
    'solar-beam': 'solar-beam solar-blade',
    'petal-storm': 'petal-blizzard petal-dance',
    'seed-bomb': 'seed-bomb bullet-seed seed-flare',
    'energy-ball': 'energy-ball giga-drain mega-drain absorb trailblaze grassy-glide',
    'sludge-bomb': 'sludge-bomb sludge-wave gunk-shot',
    'poison': 'acid acid-spray sludge belch clear-smog venoshock shell-side-arm',
    'drill': 'poison-sting twineedle pin-missile fury-attack horn-attack horn-drill drill-peck drill-run peck spike-cannon fell-stinger',
    'water-jet': 'water-gun water-pulse aqua-jet water-pledge chilling-water scald steam-eruption',
    'bubble': 'bubble bubble-beam',
    'surf': 'surf muddy-water',
    'hydro-pump': 'hydro-pump hydro-cannon water-spout origin-pulse',
    'whirlpool': 'whirlpool octazooka',
    'water-tail': 'aqua-tail waterfall crabhammer liquidation razor-shell aqua-cutter dive clamp brine',
    'lightning': 'thunderbolt charge-beam zap-cannon electro-shot rising-voltage',
    'thunderstorm': 'thunder discharge',
    'electric-orb': 'electro-ball shock-wave parabolic-charge',
    'electric-charge': 'spark volt-tackle wild-charge volt-switch nuzzle',
    'bolt': 'thunder-shock thunder-fang thunder-punch',
    'ice-beam': 'ice-beam aurora-beam freeze-dry glaciate',
    'snowstorm': 'blizzard powder-snow icy-wind freezing-glare',
    'icicle': 'ice-shard icicle-spear icicle-crash ice-fang ice-punch avalanche ice-spinner triple-axel',
    'psychic-wave': 'psychic extrasensory future-sight dream-eater synchronoise expanding-force',
    'psybeam': 'psybeam confusion psyshock psystrike psywave psycho-boost stored-power',
    'psychic': 'zen-headbutt psycho-cut psychic-fangs heart-stamp',
    'shadow-ball': 'shadow-ball ominous-wind night-shade hex',
    'shadow': 'shadow-punch shadow-claw shadow-sneak astonish lick phantom-force',
    'night-bite': 'bite crunch hyper-fang super-fang bug-bite leech-life fire-fang psychic-fangs',
    'dark-pulse': 'dark-pulse snarl night-daze foul-play payback assurance punishment thief pursuit lash-out knock-off feint-attack sucker-punch',
    'rock-fall': 'rock-slide rock-tomb rock-throw rock-blast ancient-power power-gem stone-edge meteor-beam rollout head-smash',
    'mud-shot': 'mud-shot mud-bomb mud-slap earth-power bone-club bonemerang bone-rush scorching-sands sand-tomb',
    'earthquake': 'earthquake magnitude bulldoze fissure stomping-tantrum high-horsepower dig',
    'metal-claw': 'metal-claw iron-tail iron-head steel-wing bullet-punch smart-strike gyro-ball heavy-slam metal-burst double-iron-bash',
    'steel-beam': 'flash-cannon steel-beam mirror-shot steel-roller doom-desire steel-burst',
    'punch': 'pound comet-punch mega-punch dizzy-punch mach-punch dynamic-punch focus-punch drain-punch power-up-punch close-combat brick-break karate-chop cross-chop arm-thrust hammer-arm superpower vital-throw submission seismic-toss revenge counter focus-blast aura-sphere force-palm body-press vacuum-wave circle-throw',
    'kick': 'double-kick mega-kick jump-kick high-jump-kick low-kick low-sweep rolling-kick triple-kick triple-axel blaze-kick trop-kick',
    'bug-swarm': 'bug-buzz infestation signal-beam silver-wind struggle-bug pollen-puff attack-order megahorn x-scissor fury-cutter u-turn lunge skitter-smack first-impression',
    'web': 'electroweb string-shot sticky-web spider-web',
    'hyper-beam': 'hyper-beam tri-attack swift hidden-power weather-ball tera-blast hyper-voice judgement judgment last-resort trump-card',
    'sound-wave': 'snore round uproar echoed-voice boomburst disarming-voice sparkling-aria relic-song sonic-boom',
    'slash': 'scratch slash cut night-slash false-swipe fury-swipes metal-sound razor-wind air-cutter crush-claw',
    'charge': 'tackle take-down double-edge body-slam slam headbutt quick-attack extreme-speed rapid-spin flail facade return frustration giga-impact rage stomp strength rock-climb retaliate rage-tail tail-slap skull-bash play-rough dazzling-gleam moonblast draining-kiss fairy-wind present natural-gift struggle covet feint explosion self-destruct flappy',
}
STYLE_BY_SLUG = {}
for style, slugs in STYLE_GROUPS.items():
    for slug in slugs.split():
        STYLE_BY_SLUG[slug] = style
TYPE_FALLBACK = {'normal': 'charge', 'fighting': 'punch', 'flying': 'wing-gust', 'poison': 'poison', 'ground': 'mud-shot', 'rock': 'rock-fall', 'bug': 'bug-swarm', 'ghost': 'shadow-ball', 'steel': 'metal-claw', 'fire': 'flame', 'water': 'water-jet', 'grass': 'leaf', 'electric': 'bolt', 'psychic': 'psychic-wave', 'ice': 'icicle', 'dragon': 'dragon-pulse', 'dark': 'dark-pulse', 'fairy': 'psychic'}
HUES = {'normal': 42, 'fighting': 16, 'flying': 165, 'poison': 279, 'ground': 32, 'rock': 35, 'bug': 88, 'ghost': 257, 'steel': 195, 'fire': 24, 'water': 199, 'grass': 105, 'electric': 52, 'psychic': 305, 'ice': 184, 'dragon': 260, 'dark': 275, 'fairy': 330}
SPECIAL = {
    6: ['flamethrower', 'fire-spin', 'fire-blast', 'heat-wave', 'dragon-claw', 'air-slash', 'dragon-pulse', 'flare-blitz'],
    3: ['vine-whip', 'razor-leaf', 'solar-beam', 'petal-blizzard', 'seed-bomb', 'sludge-bomb', 'earthquake', 'energy-ball'],
}
PREFERRED = {
    9: 'hydro-pump surf water-gun ice-beam flash-cannon bubble-beam aqua-tail earthquake',
    25: 'thunderbolt thunder electro-ball volt-tackle iron-tail quick-attack surf thunder-shock',
    26: 'thunderbolt thunder electro-ball spark iron-tail quick-attack psychic thunder-punch',
    65: 'psychic psybeam shadow-ball focus-blast energy-ball dazzling-gleam charge-beam hyper-beam',
    94: 'shadow-ball shadow-claw dark-pulse sludge-bomb psychic thunderbolt icy-wind dream-eater',
    130: 'hydro-pump aqua-tail hurricane dragon-pulse ice-beam crunch earthquake hyper-beam',
    131: 'ice-beam blizzard surf water-pulse hydro-pump psychic thunderbolt hyper-beam',
    133: 'quick-attack bite swift take-down double-kick shadow-ball dig echoed-voice',
    134: 'hydro-pump surf water-gun whirlpool ice-beam shadow-ball hyper-beam aqua-tail',
    135: 'thunderbolt thunder electro-ball discharge shadow-ball pin-missile double-kick quick-attack',
    136: 'flamethrower fire-spin fire-blast flare-blitz bite dig quick-attack smog',
    144: 'ice-beam blizzard ice-shard hurricane ancient-power extrasensory water-pulse hyper-beam',
    145: 'thunderbolt thunder discharge drill-peck hurricane ancient-power heat-wave hyper-beam',
    146: 'flamethrower fire-spin fire-blast heat-wave air-slash hurricane ancient-power solar-beam',
    149: 'dragon-pulse dragon-claw hurricane fire-blast hydro-pump thunder ice-beam hyper-beam',
    150: 'psystrike psychic shadow-ball aura-sphere ice-beam thunderbolt flamethrower hyper-beam',
    151: 'psychic psybeam aura-sphere energy-ball shadow-ball flamethrower surf thunderbolt',
    154: 'razor-leaf petal-dance solar-beam energy-ball body-slam earthquake ancient-power seed-bomb',
    157: 'flamethrower eruption fire-blast flame-wheel swift thunder-punch shadow-ball earthquake',
    160: 'water-gun hydro-pump surf aqua-tail ice-fang crunch dragon-claw earthquake',
    181: 'thunderbolt thunder discharge electro-ball dragon-pulse power-gem fire-punch focus-blast',
    196: 'psychic psybeam shadow-ball dazzling-gleam swift grass-knot hyper-beam double-kick',
    197: 'dark-pulse snarl crunch shadow-ball psychic quick-attack double-kick dig',
    212: 'bullet-punch metal-claw x-scissor fury-cutter wing-attack slash night-slash superpower',
    214: 'megahorn pin-missile bug-bite close-combat arm-thrust rock-blast earthquake shadow-claw',
    248: 'stone-edge rock-slide earthquake crunch dark-pulse fire-blast ice-beam thunderbolt',
    249: 'aeroblast psychic hydro-pump dragon-pulse ice-beam ancient-power thunder hyper-beam',
    250: 'sacred-fire fire-blast heat-wave brave-bird extrasensory ancient-power thunder solar-beam',
    251: 'psychic confusion energy-ball magical-leaf seed-bomb ancient-power shadow-ball dazzling-gleam',
}


def style_for(move):
    slug = move['identifier']
    if slug in TRANSFORMS:
        return 'transform'
    if move['damage_class_id'] == '1':
        return 'guard'
    return STYLE_BY_SLUG.get(slug, TYPE_FALLBACK[TYPES[int(move['type_id'])]])


def useful(move_id):
    move = MOVES[move_id]
    return move['damage_class_id'] != '1' or move['identifier'] in GUARDS | TRANSFORMS


def select(pokemon_id):
    allowed = {move_id for move_id in LEARNSETS[pokemon_id] if useful(move_id)}
    if pokemon_id in SPECIAL:
        result = [BY_SLUG[slug] for slug in SPECIAL[pokemon_id]]
        assert all(move_id in allowed for move_id in result)
        return result
    preference = [BY_SLUG[slug] for slug in PREFERRED.get(pokemon_id, '').split() if slug in BY_SLUG and BY_SLUG[slug] in allowed]
    preferred_rank = {move_id: index for index, move_id in enumerate(preference)}
    chosen, styles = [], set()
    while len(chosen) < min(8, len(allowed)):
        remaining = allowed - set(chosen)

        def score(move_id):
            move = MOVES[move_id]
            style, kind = style_for(move), TYPES[int(move['type_id'])]
            damage = move['damage_class_id'] != '1'
            power = int(move['power'] or 60)
            # Visual diversity outranks raw power. Own-type moves start the loop,
            # but coverage attacks make the rest of the rotation recognizable.
            return (
                (500 if style not in styles else 0)
                + (140 if damage else -80)
                + (100 if move_id in preferred_rank else 0)
                + ((85 if not chosen else 30) if kind in POKEMON_TYPES[pokemon_id] else 0)
                + (25 - preferred_rank.get(move_id, 25))
                + min(power, 110) / 10
                - int(move['generation_id']) / 100
                - move_id / 100000
            )

        selected = max(remaining, key=score)
        chosen.append(selected)
        styles.add(style_for(MOVES[selected]))
    return chosen


def entry(pokemon_id, move_id):
    move = MOVES[move_id]
    slug = move['identifier']
    style = style_for(move)
    kind = TYPES[int(move['type_id'])]
    mode = 'transform' if slug in TRANSFORMS else 'guard' if move['damage_class_id'] == '1' else 'damage'
    assert move_id in SPANISH
    result = {
        'id': move_id, 'slug': slug, 'name': SPANISH[move_id], 'type': kind,
        'style': style, 'hue': HUES[kind],
        'duration': 1050 if style in ['hydro-pump', 'hyper-beam', 'solar-beam', 'thunderstorm', 'snowstorm', 'transform'] else 850 if style not in ['charge', 'slash', 'punch', 'kick', 'drill', 'guard'] else 650,
        'damageClass': {'1': 'status', '2': 'physical', '3': 'special'}[move['damage_class_id']],
        'power': int(move['power']) if move['power'] else None,
        'mode': mode,
        'damage': 0 if mode != 'damage' else 7 + (move_id % 3),
    }
    if pokemon_id in SPECIAL:
        durations = {6: [900, 1000, 1150, 1050, 700, 780, 1100, 950], 3: [760, 820, 1200, 1100, 900, 1050, 1150, 950]}
        damages = {6: [8, 7, 10, 8, 9, 7, 9, 12], 3: [8, 8, 12, 7, 9, 9, 10, 8]}
        hues = {6: [24, 18, 12, 31, 175, 155, 260, 22], 3: [115, 100, 54, 326, 85, 278, 32, 120]}
        index = SPECIAL[pokemon_id].index(slug)
        result.update(duration=durations[pokemon_id][index], damage=damages[pokemon_id][index], hue=hues[pokemon_id][index])
    return result


catalog = json.loads((ROOT / 'assets/pokemon/catalog.json').read_text())
species, evidence_rows = [], []
for pokemon in catalog:
    pokemon_id = pokemon['id']
    selected = select(pokemon_id)
    moves = [entry(pokemon_id, move_id) for move_id in selected]
    item = {'id': pokemon_id, 'name': pokemon['name'], 'types': POKEMON_TYPES[pokemon_id], 'moves': moves}
    if len(moves) < 8:
        item['restricted'] = True
        item['note'] = 'Repertorio reducido: sólo se incluyen movimientos registrados que resultan útiles en esta arena.'
    species.append(item)
    for move_id in selected:
        evidence = EVIDENCE[pokemon_id, move_id]
        evidence_rows.append({'pokemonId': pokemon_id, 'moveId': move_id, 'versionGroups': sorted(evidence['versionGroups']), 'methods': sorted(evidence['methods'])})

data = {'version': 1, 'source': 'PokéAPI CSVs; union of recorded game version groups and learning methods; Spanish names (language 7).', 'species': species}
encoded = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
(ROOT / 'assets/pokemon/movesets.json').write_text(encoded + '\n')
(ROOT / 'movesets-data.js').write_text('// Generated by scripts/build-movesets.py from official PokéAPI CSVs.\nexport const MOVESETS = ' + encoded + ';\n')
sources = {
    'provider': 'PokéAPI', 'repository': 'https://github.com/PokeAPI/pokeapi', 'retrieved': datetime.now(timezone.utc).date().isoformat(),
    'selection': 'Up to eight legally recorded moves per species, prioritizing distinct effects and damaging moves. Data combines game versions; this is not a legal four-move set for any single title. Guard and copied-move mechanics are adapted for this arena. No unlearned moves are added to reach eight.',
    'defensiveStatusAllowlist': sorted(GUARDS),
    'files': [{'file': name, 'url': BASE + name, 'sha256': hashlib.sha256((CACHE / name).read_bytes()).hexdigest()} for name in FILES],
    'speciesCount': len(species), 'selectedMoveCount': sum(len(p['moves']) for p in species),
    'restrictedSpecies': [{'id': p['id'], 'name': p['name'], 'moves': len(p['moves'])} for p in species if len(p['moves']) < 8],
    'evidence': evidence_rows,
}
(ROOT / 'assets/pokemon/move-sources.json').write_text(json.dumps(sources, ensure_ascii=False, separators=(',', ':')) + '\n')
assert len(species) == 251
assert all(1 <= len(item['moves']) <= 8 for item in species)
assert all(any(move['mode'] in ['damage', 'transform'] for move in item['moves']) for item in species)
summary = {key: sources[key] for key in ['speciesCount', 'selectedMoveCount', 'restrictedSpecies']}
summary['styles'] = sorted({move['style'] for item in species for move in item['moves']})
summary['uniqueStylesPerSpecies'] = dict(sorted(__import__('collections').Counter(len({m['style'] for m in p['moves']}) for p in species).items()))
print(json.dumps(summary, ensure_ascii=False, indent=2))
