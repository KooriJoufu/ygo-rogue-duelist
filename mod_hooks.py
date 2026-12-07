"""Mod hooks (docs/modding/DESIGN.md, 2026-12-01).

The game's mod loader (android/web/mod-loader.js) writes /game/mods/enabled.json and, for mods the player trusted, each
mod's Python files to /game/mods/<package>/. The campaign calls run(point, ...) at fixed points; a mod's hooks.py may
define on_<point>(**context) for any of them. With no mods (or in build tools) every call does nothing.

Points so far:
  content_loaded(content)   content.py finished building characters, packs and relics (the content module)
  cards_installed(game)     the card pool is built (game.CARDS, game.BY_ID, game.BY_NAME)
"""
import importlib, json, re, sys, traceback
from pathlib import Path

ROOT = Path(__file__).parent
_enabled = None
_modules = None
problems = []


def enabled():
    global _enabled
    if _enabled is None:
        path = ROOT / 'mods/enabled.json'
        _enabled = json.loads(path.read_text(encoding='utf8')) if path.exists() else []
    return _enabled


def _hook_modules():
    global _modules
    if _modules is None:
        _modules = []
        for mod in enabled():
            if not mod.get('trusted') or not (ROOT / 'mods' / mod['package'] / 'hooks.py').exists():
                continue
            try:
                _modules.append((mod, importlib.import_module('mods.' + mod['package'] + '.hooks')))
            except Exception:
                problems.append(f"{mod['name']}: hooks.py failed to load.\n{traceback.format_exc(limit=3)}")
    return _modules


def run(point, **context):
    """Calls on_<point>(**context) in every trusted mod, in load order. A failing hook is reported, not fatal."""
    if not enabled():
        return
    for mod, module in _hook_modules():
        fn = getattr(module, 'on_' + point, None)
        if fn is None:
            continue
        try:
            fn(**context)
        except Exception:
            problems.append(f"{mod['name']}: on_{point} failed.\n{traceback.format_exc(limit=3)}")


# ---- Characters (characters.json in a mod) --------------------------------------------------------------------------
# mod-merge.js writes mods/characters.json: [{"mod": name, "data": {add, change, loadouts, roster}}] in load order. New
# characters come after every character and opponent of the game (ids follow CHARACTERS, as content.py requires), so
# mods name them by "key". Loadouts 3 and 4 go in c['extra_loadouts'] (character_variants.py).
ALWAYS_UNLOCKED = set()
CHARACTER_KEYS = {}
roster_order = None
SPECIAL_RELICS = ('random', 'random_archetype', 'random_pack_archetype', 'none')
NOT_STORED = ('key', 'unlock', 'playable', 'loadouts')
LOADOUT_FIELDS = ('name', 'cards', 'starting_relic', 'supporting_packs', 'starting_packs', 'background_card')


def _character_ref(content, ref):
    """A character named by its id ("2", 2) or by the key a mod gave it."""
    ref = str(ref)
    if ref in CHARACTER_KEYS:
        return CHARACTER_KEYS[ref]
    if ref.isdigit() and int(ref) < len(content.CHARACTERS):
        return int(ref)
    raise ValueError(f'there is no character "{ref}"')


def _check_packs(content, packs, where):
    missing = [p for p in packs if p not in content.PACK_BY_ID]
    if missing:
        raise ValueError(f'{where} names packs that do not exist: {", ".join(missing)}')


def _check_relic(content, relic, where):
    if relic not in SPECIAL_RELICS and relic not in content.ART_INFO:
        raise ValueError(f'{where} starts with the relic "{relic}", which does not exist')


def _add_character(content, raw):
    key = str(raw.get('key') or '')
    if not key or key in CHARACTER_KEYS:
        raise ValueError(f'a new character needs a "key" no other character uses (got "{key}")')
    for field in ('name', 'sprite', 'pack'):
        if not raw.get(field):
            raise ValueError(f'the character "{key}" needs a "{field}"')
    pack = raw['pack']
    c = dict(name=raw['name'], pack=pack, sprite=raw['sprite'], race='', attribute='', cards=[], type=2, bonus='',
             color='#bcdff6', starting_packs=[pack] * 4, starting_relic='random', theme='', loadout_name='Standard')
    c.update({k: v for k, v in raw.items() if k not in NOT_STORED})
    c.setdefault('background', 'character-select-background.png')
    c['mod_key'] = key
    _check_packs(content, [c['pack'], *c['starting_packs']], c['name'])
    _check_relic(content, c['starting_relic'], c['name'])
    content.normalize_pack_references(c)
    cid = len(content.CHARACTERS)
    content.CHARACTERS.append(c)
    CHARACTER_KEYS[key] = cid
    if raw.get('playable', True):
        content.PLAYABLE_IDS.append(cid)
    # As an opponent (step 5): one deck per tier, by name (data/decks/index.json) or .ydk file name.
    opponent = raw.get('opponent')
    if opponent:
        decks = list(opponent.get('decks') or [])
        if len(decks) != 3:
            raise ValueError(f'{c["name"]} as an opponent needs 3 decks (tiers 1, 2 and 3)')
        index = json.loads((ROOT / 'data/decks/index.json').read_text(encoding='utf8'))
        missing = [d for d in decks if not (ROOT / 'data/decks' / (index.get(d, d) + '.ydk')).exists()]
        if missing:
            raise ValueError(f'{c["name"]} names decks that do not exist: {", ".join(missing)}')
        rows = [dict(character=cid, name=c['name'], tier=t + 1, deck=d) for t, d in enumerate(decks)]
        content.FIXED_OPPONENTS[str(cid)] = rows
        content.GAME_DECKS[cid] = rows
    unlock = raw.get('unlock')
    if unlock:
        content.PROGRESSION['unlocks'][str(cid)] = dict(metric=str(unlock['metric']), target=int(unlock.get('target', 1)),
                                                        description=str(unlock.get('description', '')))
    else:
        content.PROGRESSION['unlocks'][str(cid)] = dict(metric='runs', target=0, description='Available from the beginning')
        ALWAYS_UNLOCKED.add(cid)
    if raw.get('loadouts'):
        _add_loadouts(content, cid, raw['loadouts'])
    return cid


def _add_loadouts(content, cid, rows):
    import character_variants
    c = content.CHARACTERS[cid]
    extra = c.setdefault('extra_loadouts', [])
    room = character_variants.MAX_LOADOUTS - 2 - len(extra)
    if len(rows) > room:
        raise ValueError(f'{c["name"]} can have {character_variants.MAX_LOADOUTS} loadouts at most')
    for raw in rows:
        if not raw.get('name'):
            raise ValueError(f'a loadout of {c["name"]} needs a "name"')
        row = dict(raw)
        row.setdefault('starting_packs', [c['pack']] * 2 + list(row.get('supporting_packs', [])))
        if len(row['starting_packs']) < 4:
            row['starting_packs'] = (row['starting_packs'] + [c['pack']] * 4)[:4]
        _check_packs(content, row['starting_packs'], f'{c["name"]}\'s loadout {row["name"]}')
        if 'starting_relic' in row:
            _check_relic(content, row['starting_relic'], f'{c["name"]}\'s loadout {row["name"]}')
        content.normalize_pack_references(row)
        extra.append(row)


_card_names = None


def _check_cards(names, where):
    """Signature cards are card names; the card pool is not built yet, so they are checked against the card database."""
    global _card_names
    if _card_names is None:
        try:
            _card_names = {c['name'] for name in ('era-cards', 'custom-cards')
                           for c in json.loads((ROOT / f'data/{name}.json').read_text(encoding='utf8'))}
        except (OSError, ValueError, KeyError, TypeError):
            _card_names = set()
    known = _card_names
    if not known:
        return
    missing = [n for n in names if n not in known]
    if missing:
        raise ValueError(f'{where} has signature cards that do not exist: {", ".join(missing)}')


def _change_loadout(content, c, variant, row):
    """A game character's loadout changed by a mod ("change": {"<id>": {"loadouts": {"0" | "1" | "2" | "3": {...}}}}): its
    name, signature cards (names), starting relic and supporting packs (2) or all 4 starting packs."""
    unknown = [k for k in row if k not in LOADOUT_FIELDS]
    if unknown:
        raise ValueError(f'{c["name"]}, loadout {variant + 1}: unknown fields {", ".join(unknown)}')
    if variant == 0:
        target = c
        if 'name' in row:
            row['loadout_name'] = row.pop('name')
    elif variant == 1:
        if not c.get('alternate'):
            raise ValueError(f'{c["name"]} has no second loadout')
        target = c['alternate']
    else:
        extra = c.get('extra_loadouts') or []
        if variant - 2 >= len(extra):
            raise ValueError(f'{c["name"]} has no loadout {variant + 1}')
        target = extra[variant - 2]
    where = f'{c["name"]}, loadout {variant + 1}'
    if 'cards' in row:
        _check_cards(row['cards'], where)
    if 'supporting_packs' in row and 'starting_packs' not in row:
        row['starting_packs'] = [c['pack']] * 2 + list(row['supporting_packs'])[:2]
    if 'starting_packs' in row:
        _check_packs(content, row['starting_packs'], where)
    if 'starting_relic' in row:
        _check_relic(content, row['starting_relic'], where)
    target.update(row)
    content.normalize_pack_references(target)


def apply_characters(content):
    global roster_order
    path = ROOT / 'mods/characters.json'
    if not path.exists():
        return
    for entry in json.loads(path.read_text(encoding='utf8')):
        mod, data = entry['mod'], entry['data']

        def attempt(fn, *args):
            try:
                return fn(*args)
            except (ValueError, KeyError, TypeError) as error:
                problems.append(f'{mod}: {error}')
        for raw in data.get('add', []):
            attempt(_add_character, content, raw)
        for ref, change in (data.get('change') or {}).items():
            def change_character(ref=ref, change=change):
                cid = _character_ref(content, ref)
                c = content.CHARACTERS[cid]
                fields = {k: v for k, v in change.items() if k not in NOT_STORED}
                if 'starting_packs' in fields or 'pack' in fields:
                    _check_packs(content, [fields.get('pack', c['pack']), *fields.get('starting_packs', [])], c['name'])
                if 'starting_relic' in fields:
                    _check_relic(content, fields['starting_relic'], c['name'])
                if 'cards' in fields:
                    _check_cards(fields['cards'], c['name'])
                c.update(fields)
                for variant, row in (change.get('loadouts') or {}).items():
                    _change_loadout(content, c, int(variant), dict(row))
                if change.get('unlock'):
                    content.PROGRESSION['unlocks'][str(cid)] = dict(change['unlock'])
            attempt(change_character)
        for ref, rows in (data.get('loadouts') or {}).items():
            attempt(lambda ref=ref, rows=rows: _add_loadouts(content, _character_ref(content, ref), rows))
        roster = data.get('roster') or {}
        for ref in roster.get('hide', []):
            def hide(ref=ref):
                cid = _character_ref(content, ref)
                if cid in (0, 1):
                    raise ValueError('the two starting characters cannot be hidden')
                if cid in content.PLAYABLE_IDS:
                    content.PLAYABLE_IDS.remove(cid)
            attempt(hide)
        if roster.get('order'):
            # Kept as ids now; the final order is made once every mod has added its characters (display_order).
            listed = attempt(lambda: [_character_ref(content, r) for r in roster['order']])
            if listed:
                roster_order = listed


def display_order(content):
    """The character screen's order: a mod's "roster.order" first (the last mod that sets one), then the rest."""
    if not roster_order:
        return content.PLAYABLE_IDS
    return [i for i in roster_order if i in content.PLAYABLE_IDS] + [i for i in content.PLAYABLE_IDS if i not in roster_order]


def content_loaded(content):
    """Called at the end of content.py: characters from characters.json first, then mods' own hooks."""
    if not enabled():
        return
    try:
        apply_characters(content)
    except Exception:
        problems.append('The characters of a mod could not be added.\n' + traceback.format_exc(limit=3))
    # Challenge Level texts a mod rewrites (challenges.json); the screen gets them from ui_content_json.
    import challenge_levels
    # Levels after the game's last one are added in order; a gap gets a plain text (user 2026-12-07: levels past 6).
    texts = level_texts()
    for level in range(len(challenge_levels.DESCRIPTIONS), max(texts, default=0) + 1):
        challenge_levels.DESCRIPTIONS.append('No new modifiers')
    for level, text in texts.items():
        if 0 <= level < len(challenge_levels.DESCRIPTIONS):
            challenge_levels.DESCRIPTIONS[level] = text
    run('content_loaded', content=content)


def profile_loaded(profile):
    """Characters a mod adds without an unlock rule are unlocked from the start (storage.profile)."""
    if ALWAYS_UNLOCKED:
        profile['unlocked'] = sorted(set(profile.get('unlocked', [0, 1])) | ALWAYS_UNLOCKED)


# ---- Relics (relics.json) -------------------------------------------------------------------------------------------
# mods/relics.json: [{"mod", "data": {add, change, remove}, "lua": {key: text}}]. content.reload_tuning calls
# relics_reloaded at its end, so mod relics come after every game relic and survive each tuning reload. A mod relic uses
# an effect kind the game already has (atk, burn, standby, ...: passives.py, written as text by artifact_text.py) with
# its own amount and filter, or a Lua file (relics/<key>.lua, code) that runs in every duel while the player owns it.
RELIC_KEY = re.compile(r'^[a-z0-9_]{2,40}$')
MOD_RELICS = {}
CHANGED_RELICS = set()
REMOVED_RELICS = set()
RELIC_LUA = {}
# Code a mod adds to a game relic ("change" with relics/<key>.lua or "blocks"): it runs beside the relic's own effect, or
# instead of it with "replace": true (the relic's effect kind becomes mod_lua).
EXTRA_RELIC_LUA = {}
# Relic blocks of new and changed relics: their moments outside duels (relic_moment) and their run-wide shop totals
# (relic_amount, {relic: {effect kind: amount}}).
RELIC_BLOCKS = {}
RELIC_PASSIVES = {}
# True when a Challenge Level's player blocks hold effects outside duels (shop blocks, after a duel...): _rule_files.
LEVEL_PASSIVES = False
_relic_entries = None


def _relic_files():
    global _relic_entries
    if _relic_entries is None:
        path = ROOT / 'mods/relics.json'
        _relic_entries = json.loads(path.read_text(encoding='utf8')) if path.exists() and enabled() else []
    return _relic_entries


def relics_reloaded(content):
    """Adds and changes mod relics (called at the end of content.reload_tuning, after the game's own relics)."""
    entries = _relic_files()
    if not entries:
        return
    from artifact_text import description
    effects = {v['effect'] for k, v in content.ART_INFO.items() if k not in MOD_RELICS} | {''}
    for entry in entries:
        mod, data, lua = entry['mod'], entry.get('data') or {}, entry.get('lua') or {}
        for raw in data.get('add', []):
            try:
                key = str(raw.get('key', ''))
                if not RELIC_KEY.match(key):
                    raise ValueError(f'a relic needs a "key" of 2-40 lowercase letters, digits or "_" (got "{key}")')
                if key in content.ARTIFACTS and key not in MOD_RELICS:
                    raise ValueError(f'the relic "{key}" already exists; change it with "change" instead of "add"')
                # Effects made of relic blocks (mod_relic_blocks.py): the game writes their Lua, so no code is needed.
                blocks = raw.get('blocks')
                effect = 'mod_lua' if key in lua or blocks else str(raw.get('effect', ''))
                if effect not in effects and effect != 'mod_lua':
                    raise ValueError(f'the relic "{key}" uses the effect "{effect}", which does not exist')
                if blocks:
                    import mod_relic_blocks
                    RELIC_LUA[key] = mod_relic_blocks.lua(blocks)
                    _keep_blocks(key, blocks)
                    raw = dict(raw, description=raw.get('description') or mod_relic_blocks.text(blocks))
                elif effect == 'mod_lua':
                    RELIC_LUA[key] = lua[key]
                price = int(raw.get('price', 80))
                info = dict(art=raw.get('art', 'Pot of Greed'), effect=effect, amount=raw.get('amount', 0),
                            tag=str(raw.get('tag', 'other')), filter=str(raw.get('filter', '')))
                content.artifact(key, str(raw.get('name') or key), max(0, price), '', **info)
                content.ART_INFO[key]['parameters'] = dict(raw.get('parameters') or {})
                text = raw.get('description') or description(key, content.ART_INFO[key], '')
                if not text:
                    raise ValueError(f'the relic "{key}" needs a "description" (its effect has no text of its own)')
                content.ARTIFACTS[key] = (content.ARTIFACTS[key][0], content.ARTIFACTS[key][1], text)
                MOD_RELICS[key] = mod
            except (ValueError, TypeError) as error:
                if f'{mod}: {error}' not in problems:
                    problems.append(f'{mod}: {error}')
        for key, change in (data.get('change') or {}).items():
            if key not in content.ARTIFACTS:
                msg = f'{mod}: there is no relic "{key}" to change'
                if msg not in problems:
                    problems.append(msg)
                continue
            name, price, text = content.ARTIFACTS[key]
            info = content.ART_INFO[key]
            for field in ('art', 'amount', 'tag', 'filter'):
                if field in change:
                    info[field] = change[field]
            if 'parameters' in change:
                info['parameters'] = {**info.get('parameters', {}), **change['parameters']}
            if 'effect' in change and change['effect'] in effects:
                info['effect'] = change['effect']
            code = lua.get(key, '')
            if change.get('blocks'):
                import mod_relic_blocks
                try:
                    mod_relic_blocks.check(change['blocks'])
                    code = (code + '\n' if code else '') + mod_relic_blocks.lua(change['blocks'])
                    _keep_blocks(key, change['blocks'])
                except ValueError as error:
                    problems.append(f'{mod}: {key}: {error}')
            if code and change.get('replace'):
                info['effect'] = 'mod_lua'
                RELIC_LUA[key] = code
            elif code:
                EXTRA_RELIC_LUA[key] = code
            if 'description' in change:
                text = change['description']
            elif any(f in change for f in ('amount', 'filter', 'effect')):
                text = description(key, info, text)
            content.ARTIFACTS[key] = (change.get('name', name), int(change.get('price', price)), text)
            CHANGED_RELICS.add(key)
        REMOVED_RELICS.update(str(k) for k in data.get('remove', []))


def relic_lua(key):
    return RELIC_LUA.get(key, '')


def _keep_blocks(key, blocks):
    import mod_relic_blocks
    RELIC_BLOCKS[key] = blocks
    RELIC_PASSIVES[key] = mod_relic_blocks.passives(blocks)
    if not RELIC_PASSIVES[key]:
        del RELIC_PASSIVES[key]


def _owned(run):
    """The run's relics, the Mirror's copy included (once per copy, like campaign_expansion.amount)."""
    if run.get('challenge_level') == -1:
        return []
    return list(run.get('artifacts') or []) + ([run['mirror_copy']] if run.get('mirror_copy') else [])


def _level_blocks(run):
    """The player's blocks (challenges.json "blocks") of the run's Challenge Level and the levels below it."""
    level = int(run.get('challenge_level') or 0)
    return [spec['effects'] for spec in _rule_files()['level_blocks'] if spec['owner'] == 0 and spec['level'] <= level] if enabled() else []


def level_passives():
    """True when an enabled mod's Challenge Level gives the player shop blocks or lasting outside-duel effects."""
    if enabled():
        _rule_files()
    return LEVEL_PASSIVES


def relic_amount(run, kind):
    """campaign_expansion.amount: what the run's mod relics, and its Challenge Level's shop blocks, add to an effect total
    (discount, extra_artifact, gold...)."""
    total = sum(RELIC_PASSIVES[a].get(kind, 0) for a in _owned(run) if a in RELIC_PASSIVES) if RELIC_PASSIVES else 0
    if level_passives():
        import mod_relic_blocks
        total += sum(mod_relic_blocks.passives(effects).get(kind, 0) for effects in _level_blocks(run))
    return total


def relic_moment(run, when, rng=None, only=None):
    """Coins and healing of mod relics' effects outside duels: after a duel, when the relic is got ("acquired", only for
    that relic), when a shop opens or is rerolled, when something is bought (item_bought, relic_bought...)."""
    if not RELIC_BLOCKS and not level_passives():
        return
    import random
    import mod_relic_blocks
    rng = rng or random
    for key in ([only] if only else _owned(run)):
        if key in RELIC_BLOCKS:
            mod_relic_blocks.apply_campaign(RELIC_BLOCKS[key], when, run, rng)
    if level_passives() and when != 'acquired':
        for effects in _level_blocks(run):
            mod_relic_blocks.apply_campaign(effects, when, run, rng)


def item_bought(run, item, rng=None):
    """campaign_expansion.buy: item_bought, then relic_bought / pack_bought / single_bought."""
    if RELIC_BLOCKS or level_passives():
        relic_moment(run, 'item_bought', rng)
        kind = {'artifact': 'relic_bought', 'pack': 'pack_bought', 'single': 'single_bought'}.get(item.get('kind'))
        if kind:
            relic_moment(run, kind, rng)


def relic_ui():
    """content.json's artifacts / artifactInfo entries for relics mods added or changed (art as a card id or file)."""
    import content, campaign as g
    out_a, out_i = {}, {}
    for key in list(MOD_RELICS) + sorted(CHANGED_RELICS - set(MOD_RELICS)):
        if key not in content.ARTIFACTS:
            continue
        info = dict(content.ART_INFO[key])
        art = info.get('art')
        if isinstance(art, str) and not re.search(r'\.(png|svg|jpg)$', art, re.I):
            art = g.BY_NAME.get(art, g.BY_NAME['Pot of Greed'])['id'] if not art.isdigit() else int(art)
        info['art'] = art
        out_a[key], out_i[key] = list(content.ARTIFACTS[key]), info
    return out_a, out_i


# ---- Relic weights (weights.json) -----------------------------------------------------------------------------------
# {"categories": {"<id>": {"name", "relics": [keys], "multiplier"}},
#  "relics": {"<key>": number | {"weight": number, "deck": false}},
#  "rules": [{"relic" | "category" | "card_category" | "single", "character" (id or key), "loadout", "card" (+ "per_copy",
#             "max"), "multiplier"}]}   card_category / single rules weigh shop singles (card_factors).
# The deck weighting itself (card categories, relic themes, loadout relics, numbers) is mod_weights.py.
# The factor multiplies each relic's base weight at the end of archetype_relics.offer_weights. "deck": false drops the
# game's own boosts for that relic. A weight of 0 means (almost) never.
WEIGHT_FLOOR = 1e-6
_weights = None


def weight_rules():
    global _weights
    if _weights is None:
        _weights = dict(categories={}, relics={}, rules=[])
        path = ROOT / 'mods/weights.json'
        for entry in json.loads(path.read_text(encoding='utf8')) if path.exists() and enabled() else []:
            data = entry['data']
            for cid, cat in (data.get('categories') or {}).items():
                old = _weights['categories'].get(cid, dict(relics=[], multiplier=1))
                _weights['categories'][cid] = dict(name=cat.get('name', cid), relics=old['relics'] + list(cat.get('relics', [])),
                                                   multiplier=float(cat.get('multiplier', old['multiplier'])))
            for key, spec in (data.get('relics') or {}).items():
                _weights['relics'][key] = spec if isinstance(spec, dict) else dict(weight=spec)
            _weights['rules'].extend(dict(r, mod=entry['mod']) for r in data.get('rules') or [])
    return _weights


def shop_categories(apply):
    """shop_rewards.py calls this once it is built: the mods' "shop_categories" and "shop_category_boost" (weights.json)
    change the game's shop categories (apply_mod_categories). Later mods win for names, relic lists and the boost."""
    path = ROOT / 'mods/weights.json'
    for entry in json.loads(path.read_text(encoding='utf8')) if path.exists() and enabled() else []:
        data = entry['data']
        try:
            apply(data.get('shop_categories'), data.get('shop_category_boost'))
        except (ValueError, TypeError, AttributeError) as error:
            problems.append(f'{entry["mod"]}: its shop categories could not be read ({error}).')


def _rule_matches(rule, key, run, rules):
    if 'relic' in rule and rule['relic'] != key:
        return False
    if 'category' in rule and key not in rules['categories'].get(rule['category'], {}).get('relics', []):
        return False
    if 'relic' not in rule and 'category' not in rule:
        return False
    return _rule_conditions(rule, run)


def _rule_conditions(rule, run):
    if 'character' in rule:
        ref = str(rule['character'])
        if CHARACTER_KEYS.get(ref, int(ref) if ref.isdigit() else -1) != run.get('character'):
            return False
    if 'loadout' in rule and int(rule['loadout']) != int(run.get('variant') or 0):
        return False
    return True


def _rule_multiplier(rule, run):
    """The rule's multiplier, or None when its "card" condition fails (the card pool lacks the card)."""
    m = float(rule.get('multiplier', 1))
    if 'card' in rule:
        copies = (run.get('pool') or []).count(int(rule['card']))
        if not copies:
            return None
        if rule.get('per_copy'):
            m = 1 + (m - 1) * min(copies, int(rule.get('max', copies)))
    return m


def relic_factor(key, run):
    rules = weight_rules()
    spec = rules['relics'].get(key, {})
    factor = float(spec.get('weight', 1))
    for cat in rules['categories'].values():
        if key in cat['relics']:
            factor *= cat['multiplier']
    for rule in rules['rules']:
        if not _rule_matches(rule, key, run, rules):
            continue
        m = _rule_multiplier(rule, run)
        if m is not None:
            factor *= m
    return max(WEIGHT_FLOOR, factor)


def card_factors(cards, run):
    """{card id: factor} for shop singles from the mods' rules that name a "card_category" (a weight category such as
    "race:Dragon" or "burn") or a "single" card, with the same character / loadout / card conditions as relic rules."""
    rules = [r for r in weight_rules()['rules'] if 'card_category' in r or 'single' in r]
    if not rules:
        return {}
    import relic_affinity
    out = {}
    for rule in rules:
        if not _rule_conditions(rule, run):
            continue
        m = _rule_multiplier(rule, run)
        if m is None:
            continue
        for c in cards:
            if ('single' in rule and int(rule['single']) == c['id']) or                     ('card_category' in rule and rule['card_category'] in relic_affinity.card_weight_tags(c, raw=True)):
                out[c['id']] = max(WEIGHT_FLOOR, out.get(c['id'], 1.0) * m)
    return out


def relic_weights(weights, run):
    """archetype_relics.offer_weights' result ({key: (base, boost, giver)}) with the mods' weights applied."""
    rules = weight_rules()
    if not (rules['relics'] or rules['rules'] or rules['categories']):
        return weights
    out = {}
    for key, (base, boost, giver) in weights.items():
        if rules['relics'].get(key, {}).get('deck') is False:
            boost, giver = 1.0, False
        out[key] = (base * relic_factor(key, run), boost, giver)
    return out


# ---- Run rules, progression, bosses, challenge levels, achievements -------------------------------------------------
# mods/rules.json (mod-merge.js): [{"mod", "run", "bosses", "challenges", "achievements", "lua": {path: text}}]; "lua"
# holds rules/*.lua and bosses/*.lua of trusted mods only. A rule is {"when", "if", "do"}:
#   when  run_start | duel_start | duel_won | duel_lost | boss_won | run_won | run_lost
#   if    character, loadout, challenge_level, duel, boss, loop, opponent, relic, chance (all must hold)
#   do    run_start: lp, coins, relics, cards; duel_start: lp, enemy_lp, hand, enemy_hand, atk, def, enemy_atk,
#         enemy_def, lua; duel_won / duel_lost / boss_won: coins, heal, lp, count; run_won / run_lost: count
# Numbers add; {"add": n}, {"set": n} or {"multiply": f} say how. "count" adds 1 to the profile counter "mod:<name>",
# which achievements and character unlocks read like the game's own counters.
WHENS = ('run_start', 'duel_start', 'duel_won', 'duel_lost', 'boss_won', 'run_won', 'run_lost')
_rules = None


def _rule_files():
    global _rules, LEVEL_PASSIVES
    if _rules is not None:
        return _rules
    _rules = dict(rules=[], duels={}, decks={}, achievements=[], levels={}, level_blocks=[])
    path = ROOT / 'mods/rules.json'
    for entry in json.loads(path.read_text(encoding='utf8')) if path.exists() and enabled() else []:
        mod, lua = entry['mod'], entry.get('lua') or {}

        def add(rule, extra_if=None):
            if rule.get('when') not in WHENS:
                problems.append(f'{mod}: a rule has the unknown "when" "{rule.get("when")}"')
                return
            do = rule.get('do') if isinstance(rule.get('do'), dict) else {}
            rule = dict(rule, mod=mod, lua_text=lua.get(do.get('lua')), py_text=lua.get(do.get('python')))
            for key, text, name in (('lua', 'lua_text', 'Lua'), ('python', 'py_text', 'Python')):
                if do.get(key) and rule[text] is None:
                    problems.append(f'{mod}: the rule {name} {do[key]} is missing, or the mod is not trusted')
            if extra_if:
                rule['if'] = {**(rule.get('if') or {}), **extra_if}
            _rules['rules'].append(rule)

        # Keys starting with "_" are notes for people ("_guide"). A broken file is reported; the game still starts.
        def entries(value):
            return [(k, v) for k, v in (value or {}).items() if not str(k).startswith('_') and isinstance(v, dict)]
        try:
            run_data = entry.get('run') or {}
            for rule in run_data.get('rules', []):
                if isinstance(rule, dict):
                    add(rule)
            for duel, spec in entries(run_data.get('duels')):
                _rules['duels'].setdefault(str(duel), []).append(dict(spec, mod=mod))
                for opponent, deck in (spec.get('decks') or {}).items():
                    _rules['decks'][(str(duel), str(opponent))] = deck
            for ref, boss in entries(entry.get('bosses')):
                condition = dict(opponent=ref, **({'boss': True} if boss.get('only_boss') else {}))
                for when in WHENS[1:5]:
                    if isinstance(boss.get(when), dict):
                        add(dict(when=when, do=boss[when]), condition)
            for level, spec in entries((entry.get('challenges') or {}).get('levels')):
                if spec.get('description') or int(level) > 6:
                    _rules['levels'][int(level)] = str(spec.get('description') or f'Level {int(level)}')
                # Codeless modifiers: relic blocks for the player ("blocks") or for the opponent as if it owned a relic
                # ("opponent_blocks"), in every duel at this level or higher (user 2026-12-07).
                import mod_relic_blocks
                for key, owner in (('blocks', 0), ('opponent_blocks', 1)):
                    if spec.get(key):
                        try:
                            mod_relic_blocks.check(spec[key])
                            _rules['level_blocks'].append(dict(level=int(level), owner=owner, effects=spec[key], mod=mod))
                            if owner == 0 and any(e['when']['k'] in mod_relic_blocks.CAMPAIGN_WHENS or mod_relic_blocks.passives([e]) for e in spec[key]):
                                LEVEL_PASSIVES = True
                        except ValueError as error:
                            problems.append(f'{mod}: Challenge Level {level} {key}: {error}')
                for rule in spec.get('rules', []):
                    add(rule, {'challenge_level': {'min': int(level)}})
            for row in (entry.get('achievements') or {}).get('add', []):
                _rules['achievements'].append(dict(row, mod=mod))
        except (ValueError, TypeError, AttributeError) as error:
            problems.append(f'{mod}: its run rules could not be read ({error}).')
    return _rules


def _match_number(spec, value):
    if isinstance(spec, dict):
        return spec.get('min', value) <= value <= spec.get('max', value)
    if isinstance(spec, list):
        return value in spec
    return value == spec


def _ref_id(ref):
    ref = str(ref)
    return CHARACTER_KEYS.get(ref, int(ref) if ref.lstrip('-').isdigit() else None)


def _holds(rule, run, ctx, rng):
    cond = rule.get('if') or {}
    if 'character' in cond:
        refs = cond['character'] if isinstance(cond['character'], list) else [cond['character']]
        if run.get('character') not in [_ref_id(r) for r in refs]:
            return False
    if 'opponent' in cond:
        refs = cond['opponent'] if isinstance(cond['opponent'], list) else [cond['opponent']]
        if ctx.get('opponent', run.get('opponent')) not in [_ref_id(r) for r in refs]:
            return False
    checks = (('loadout', int(run.get('variant') or 0)), ('challenge_level', int(run.get('challenge_level', 0) or 0)),
              ('duel', ctx.get('duel', int(run.get('round', 0)) + 1)), ('loop', int(run.get('loop', 0) or 0)))
    for key, value in checks:
        if key in cond and not _match_number(cond[key], value):
            return False
    if 'boss' in cond and bool(cond['boss']) != bool(ctx.get('boss')):
        return False
    if 'relic' in cond and cond['relic'] not in run.get('artifacts', []):
        return False
    if 'chance' in cond and rng.random() >= float(cond['chance']):
        return False
    return True


def _apply(value, spec):
    if isinstance(spec, dict):
        if 'set' in spec:
            return spec['set']
        if 'multiply' in spec:
            return value * float(spec['multiply'])
        return value + spec.get('add', 0)
    return value + spec


_compiled = {}


def _code(rule, run, info):
    """A rule's own Python (do.python, rules/<name>.py of a trusted mod, user 2026-12-07): its apply(run, info) runs at
    the rule's trigger after the rule's fields. info holds the trigger ('when') and what the trigger knows; duel_start
    reads lp, enemy_lp, hand and enemy_hand back from it. A failing file is reported, not fatal."""
    if not rule.get('py_text'):
        return
    path = rule['do']['python']
    try:
        key = (rule['mod'], path)
        if key not in _compiled:
            scope = {'__name__': 'mod_rule'}
            exec(compile(rule['py_text'], f'{rule["mod"]}/{path}', 'exec'), scope)
            _compiled[key] = scope.get('apply')
        if _compiled[key]:
            _compiled[key](run, info)
    except Exception:
        problems.append(f'{rule["mod"]}: {path} failed.\n{traceback.format_exc(limit=3)}')


def _matching(when, run, ctx=None, rng=None):
    import random
    rules = _rule_files()['rules'] if enabled() else []
    return [r for r in rules if r['when'] == when and _holds(r, run, ctx or {}, rng or random)]


def run_started(run, rng=None):
    """new_run: lp, coins, relics and cards of matching run_start rules."""
    import content
    for rule in _matching('run_start', run, rng=rng):
        do = rule.get('do') or {}
        if 'lp' in do:
            run['lp'] = max(1, int(_apply(run['lp'], do['lp'])))
        if 'coins' in do:
            run['gold'] = max(0, int(_apply(run['gold'], do['coins'])))
        for key in do.get('relics', []):
            if key in content.ARTIFACTS and key not in run['artifacts']:
                run['artifacts'].append(key)
        run['pool'].extend(int(c) for c in do.get('cards', []))
        _code(rule, run, {'when': 'run_start'})


def duel_setup(run, lp, enemy_lp, hand0, hand1, rng=None):
    """prepare_duel: LP and opening hands of matching duel_start rules; their Lua is kept for passives.script."""
    import random
    rng = rng or random
    duel_number = int(run.get('round', 0)) + 1
    import content
    ctx = dict(duel=duel_number, boss=duel_number % content.BOSS_EVERY == 0, opponent=run.get('opponent'))
    chosen = []
    for rule in _matching('duel_start', run, ctx, rng):
        do = rule.get('do') or {}
        lp = int(_apply(lp, do['lp'])) if 'lp' in do else lp
        enemy_lp = int(_apply(enemy_lp, do['enemy_lp'])) if 'enemy_lp' in do else enemy_lp
        hand0 = int(_apply(hand0, do['hand'])) if 'hand' in do else hand0
        hand1 = int(_apply(hand1, do['enemy_hand'])) if 'enemy_hand' in do else hand1
        if rule.get('py_text'):
            info = dict(ctx, when='duel_start', lp=lp, enemy_lp=enemy_lp, hand=hand0, enemy_hand=hand1)
            _code(rule, run, info)
            lp, enemy_lp, hand0, hand1 = (int(info[k]) for k in ('lp', 'enemy_lp', 'hand', 'enemy_hand'))
        chosen.append(rules_index(rule))
    if chosen:
        run['mod_duel_rules'] = chosen
    else:
        run.pop('mod_duel_rules', None)
    return max(1, lp), max(1, enemy_lp), max(0, min(60, hand0)), max(0, min(60, hand1))


def rules_index(rule):
    return _rule_files()['rules'].index(rule)


def _stat_lua(code, amount, mine):
    rng = 'LOCATION_MZONE,0' if mine else '0,LOCATION_MZONE'
    return (f'do local e=Effect.GlobalEffect() e:SetType(EFFECT_TYPE_FIELD) e:SetCode({code}) e:SetTargetRange({rng}) '
            f'e:SetValue({int(amount)}) Duel.RegisterEffect(e,0) end')


def duel_lua(run):
    """The Lua of this duel's duel_start rules (chosen in duel_setup) and of the Challenge Level blocks of mods, for
    passives.script."""
    if not enabled():
        return []
    rules = _rule_files()['rules']
    lines = []
    level = int(run.get('challenge_level', 0) or 0)
    if level > 0:
        import mod_relic_blocks
        for spec in _rule_files()['level_blocks']:
            if level >= spec['level']:
                lines.append(f'-- mod Challenge Level {spec["level"]} ({spec["mod"]})\n' + mod_relic_blocks.lua(spec['effects'], spec['owner']))
    for i in run.get('mod_duel_rules') or []:
        if i >= len(rules):
            continue
        rule = rules[i]
        do = rule.get('do') or {}
        for key, code, mine in (('atk', 'EFFECT_UPDATE_ATTACK', True), ('def', 'EFFECT_UPDATE_DEFENSE', True),
                                ('enemy_atk', 'EFFECT_UPDATE_ATTACK', False), ('enemy_def', 'EFFECT_UPDATE_DEFENSE', False)):
            if key in do:
                lines.append(_stat_lua(code, do[key], mine))
        if rule.get('lua_text'):
            lines.append(f'-- mod rule ({rule["mod"]})\n' + rule['lua_text'])
    return lines


def master_rule(run):
    """The Master Rule this duel's duel_start rules ask for (1 or 2), or None for the game's own (mobile_backend)."""
    if not enabled() or not run.get('mod_duel_rules'):
        return None
    rules, chosen = _rule_files()['rules'], None
    for i in run['mod_duel_rules']:
        if i < len(rules) and (rules[i].get('do') or {}).get('master_rule') in (1, 2):
            chosen = rules[i]['do']['master_rule']
    return chosen


def duel_ended(run, won, boss, duel_number, opponent, rng=None):
    """finish_duel: coins, healing, LP and counters of duel_won / duel_lost / boss_won rules."""
    ctx = dict(duel=duel_number, boss=boss, opponent=opponent)
    whens = ['duel_won'] + (['boss_won'] if boss else []) if won else ['duel_lost']
    for when in whens:
        relic_moment(run, when, rng)
        for rule in _matching(when, run, ctx, rng):
            do = rule.get('do') or {}
            if 'coins' in do:
                run['gold'] = max(0, int(_apply(run['gold'], do['coins'])))
            if 'heal' in do:
                run['lp'] = int(run['lp']) + max(0, int(do['heal']))
            if 'lp' in do:
                run['lp'] = max(0, int(_apply(run['lp'], do['lp'])))
            if do.get('count'):
                counts = run.setdefault('mod_counts', {})
                counts[str(do['count'])] = counts.get(str(do['count']), 0) + 1
            _code(rule, run, dict(ctx, when=when, won=won))


def run_ended(run, profile, won):
    """update_profile: run_won / run_lost counters, and the run's own counters, go into the profile ("mod:<name>")."""
    for rule in _matching('run_won' if won else 'run_lost', run):
        if (rule.get('do') or {}).get('count'):
            counts = run.setdefault('mod_counts', {})
            counts[str(rule['do']['count'])] = counts.get(str(rule['do']['count']), 0) + 1
        _code(rule, run, {'when': 'run_won' if won else 'run_lost', 'won': won, 'profile': profile})
    for name, n in (run.pop('mod_counts', None) or {}).items():
        profile['mod:' + name] = int(profile.get('mod:' + name, 0)) + int(n)


def route_override(run, choices, boss):
    """route_choices: the opponents a mod names for this duel ("duels": {"3": {"opponents" | "add" | "remove"}},
    "boss" for every boss duel). The game still keeps only opponents with a deck for this duel's tier."""
    if not enabled():
        return choices
    duels = _rule_files()['duels']
    for spec in duels.get('boss', []) if boss else []:
        choices = _route_spec(spec, choices)
    for spec in duels.get(str(int(run.get('round', 0)) + 1), []):
        choices = _route_spec(spec, choices)
    return choices


def _route_spec(spec, choices):
    if 'opponents' in spec:
        choices = [i for i in (_ref_id(r) for r in spec['opponents']) if i is not None]
    choices = choices + [i for i in (_ref_id(r) for r in spec.get('add', [])) if i is not None and i not in choices]
    gone = {_ref_id(r) for r in spec.get('remove', [])}
    return [i for i in choices if i not in gone]


def deck_override(round_index, opponent):
    """content.opponent_record: the deck a mod gives this opponent in this duel (duels.<n>.decks.<opponent>)."""
    if not enabled():
        return None
    decks = _rule_files()['decks']
    for ref in (str(opponent),) + tuple(k for k, v in CHARACTER_KEYS.items() if v == opponent):
        deck = decks.get((str(round_index + 1), ref))
        if deck:
            return deck
    return None


def level_texts():
    return _rule_files()['levels'] if enabled() else {}


def achievements(profile):
    """Achievement rows (achievement_model.entries) for mods' achievements.json."""
    rows = []
    for row in _rule_files()['achievements'] if enabled() else []:
        metric, target = str(row.get('metric', '')), int(row.get('target', 1))
        if metric.startswith('won_as:'):
            value = int(_ref_id(metric[7:]) in profile.get('won_as', []))
        else:
            value = int(profile.get(metric, 0) or 0)
        rows.append(dict(id=f"mod:{row['mod']}:{row.get('id', row.get('name'))}", name=str(row.get('name', 'Achievement')),
                         reward=str(row.get('reward', '')), description=str(row.get('description', '')), value=min(value, target),
                         target=target, done=value >= target, cumulative=bool(row.get('cumulative', True)), testing=False,
                         image=str(row.get('image', 'card-back.jpg'))))
    return rows


# ---- Cards made from effect blocks (code-free) ----------------------------------------------------------------------
# A mod card with "effects" (the randomizer's block lists, data/randomizer/BLOCKS.md; the same shape as the game's
# real-card recreations) gets its Lua from randomizer._deal_script and, when it has no text, its English text from
# randomizer._deal_text. No code from the mod runs: the blocks are data, the Lua is the game's own block library.
SPELL_SLOTS = {'Normal': 's_normal', 'Quick-Play': 's_quick', 'Continuous': 's_cont', 'Equip': 's_equip',
               'Field': 's_field', 'Ritual': 's_ritual'}
TRAP_SLOTS = {'Normal': 't_normal', 'Continuous': 't_cont', 'Counter': 't_counter'}
EFFECT_KEYS = ('conds', 'costs', 'acts', 'limits', 'others')
block_results = {}


def card_slot(card):
    if card['type'] == 'Spell Card':
        return SPELL_SLOTS.get(card.get('race'), 's_normal')
    if card['type'] == 'Trap Card':
        return TRAP_SLOTS.get(card.get('race'), 't_normal')
    return 'm_fusion' if 'Fusion' in card['type'] else 'm_ritual' if 'Ritual' in card['type'] else 'm_main'


def block_problem(card, randomizer):
    """Why a block card cannot be built (an unknown block or effect kind), or None."""
    for n, effect in enumerate(card['effects'], 1):
        if effect.get('kind', 'activated') not in ('activated', 'continuous', 'rule'):
            return f"effect {n} has an unknown kind \"{effect.get('kind')}\""
        for key in EFFECT_KEYS:
            for piece in effect.get(key, []):
                if not isinstance(piece, dict) or piece.get('k') not in randomizer.CATEGORIES[key]:
                    return f"effect {n} uses an unknown {key[:-1]} block {piece.get('k') if isinstance(piece, dict) else piece!r}"
    return None


def build_block_cards(game):
    path = ROOT / 'mods/block-cards.json'
    ids = json.loads(path.read_text(encoding='utf8')) if path.exists() else []
    if not ids:
        return
    import randomizer
    for cid in ids:
        card = game.BY_ID.get(int(cid))
        if not card:
            continue
        spec = dict(name=card['name'], slot=card.get('slot') or card_slot(card), frame=card.get('frame', ''),
                    # An empty block ({} or no "k") is left out: an effect without conditions can always be activated (or
            # is always on), as the user asked on 2026-12-07; it is not a broken card.
            effects=[{'kind': e.get('kind', 'activated'), **{k: [b for b in e.get(k, []) if not (isinstance(b, dict) and not b.get('k'))] for k in EFFECT_KEYS}}
                             for e in card['effects']])
        for key in ('materials', 'monster_kind', 'union'):
            if card.get(key):
                spec[key] = card[key]
        problem = block_problem(spec, randomizer)
        if problem:
            problems.append(f"{card['name']} ({cid}): {problem}. The card has no effect.")
            continue
        try:
            script = randomizer._deal_script(spec)
            text = card['desc'] or randomizer._deal_text(spec)
        except Exception:
            problems.append(f"{card['name']} ({cid}): its effect blocks could not be built.\n{traceback.format_exc(limit=3)}")
            continue
        card['desc'] = text
        block_results[str(cid)] = dict(script=script, desc=text)


def cards_installed(game):
    """Called by campaign_expansion.install once the card pool exists: block cards first, then mods' own hooks."""
    if not enabled():
        return
    try:
        build_block_cards(game)
    except Exception:
        problems.append('Cards made from effect blocks could not be built.\n' + traceback.format_exc(limit=3))
    # Signature cards of characters and loadouts a mod added must exist (new_run looks them up by name).
    import content
    for c in content.CHARACTERS:
        if not c.get('mod_key') and not c.get('extra_loadouts'):
            continue
        rows = [c] + list(c.get('extra_loadouts') or [])
        for row in rows:
            missing = [n for n in row.get('cards', []) if n not in game.BY_NAME]
            if missing:
                problems.append(f"{c['name']}: unknown signature cards {', '.join(missing)}")
                row['cards'] = [n for n in row.get('cards', []) if n in game.BY_NAME]
    run('cards_installed', game=game)


def ui_content_json():
    """The parts of content.json Python builds, after mods changed them (tools/build_android.py makes the same keys)."""
    import content
    artifacts, artifact_info = relic_ui()
    return json.dumps(dict(characters=content.CHARACTERS, playable=display_order(content), packs=content.PACKS,
                           modProblems=problems, blockCards=block_results,
                           relicUi=dict(artifacts=artifacts, artifactInfo=artifact_info),
                           levelTexts={str(k): v for k, v in level_texts().items()}), ensure_ascii=False)
