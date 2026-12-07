"""Game data for the Mod Maker (docs/modding/DESIGN.md step 7): a read-only snapshot without any secret.

  python/python.exe tools/export_mod_maker_data.py <output.json>

Writes cards, packs, characters and loadouts, opponents, decks, relics (no fused relics), the relic effect kinds a mod
can use without code, the randomizer's effect blocks with the game's real-card block effects as starting points,
Challenge Level texts and the profile numbers achievements can count.

Mod makers see everything about how the game works (user, 2026-12-07): fused relics, shop category relics, the loadout
relic lists and every shop weight are in it. Never in it: hidden coin feats, cheat mode and debug codes, secret duels,
the Time Wizard secret. tools/tests/test_mod_maker_data.py checks the file for them.
"""
import glob, json, os, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)

import campaign as g  # noqa: E402
import content, relic_fusions, randomizer, challenge_levels  # noqa: E402
from artifact_text import description  # noqa: E402

# Relic effect kinds that work from data alone (passives.py, campaign_expansion.amount): a mod relic may use these.
EFFECT_KINDS = ['atk', 'def', 'both', 'normal', 'tribute', 'small', 'pierce', 'empty_hand', 'solo', 'diversity',
                'normal_grave', 'eclipse', 'dial', 'underdog', 'empty_draw', 'standby', 'burn', 'reduce',
                'trap_negate', 'spell_negate', 'phoenix', 'gold', 'victory_heal', 'shop_heal', 'enemy_lp', 'opening']
PROFILE_METRICS = ['wins', 'runs', 'victories', 'max_gold', 'max_bought', 'max_artifacts', 'decks_bought',
                   'highest_challenge_level']


def cards():
    return [[c['id'], c['name'], c['type'], c.get('race', ''), c.get('attribute', ''), c.get('level', 0), c.get('atk', 0),
             c.get('defense', 0), c.get('desc', '')] for c in g.CARDS]


def characters():
    out = []
    for i in content.PLAYABLE_IDS:
        c = content.CHARACTERS[i]
        loadouts = [c.get('loadout_name', 'Standard')] + ([c['alternate']['name']] if c.get('alternate') else [])
        rows = [dict(name=loadouts[0], cards=list(c.get('cards') or []), starting_relic=c.get('starting_relic'),
                     starting_packs=list(c.get('starting_packs') or []))]
        if c.get('alternate'):
            a = c['alternate']
            rows.append(dict(name=a.get('name'), cards=list(a.get('cards') or []), starting_relic=a.get('starting_relic'),
                             starting_packs=list(a.get('starting_packs') or [])))
        out.append(dict(id=i, name=c['name'], sprite=c['sprite'], pack=c['pack'], starting_relic=c['starting_relic'],
                        loadouts=loadouts, loadoutInfo=rows))
    return out


def relics():
    # Nothing is hidden from mod makers (user 2026-12-07): fused relics are listed too, marked "fused".
    out = []
    for key, (name, price, desc) in content.ARTIFACTS.items():
        if key in content.RETIRED_ARTIFACTS:
            continue
        info = content.ART_INFO[key]
        out.append(dict(key=key, name=name, price=price, description=desc, effect=info['effect'], tag=info['tag'],
                        **({'fused': True} if key in relic_fusions.KEYS else {})))
    return out


def shop_categories():
    """The shop categories a mod may change (weights.json shop_categories): their cards, and the relics that come
    CATEGORY_RELIC_BOOST times as often after a Duel in that category."""
    import shop_rewards
    out = []
    for key in sorted(shop_rewards.LABELS):
        out.append(dict(key=key, name=shop_rewards.LABELS[key], offered=key in shop_rewards.reward_keys(),
                        relics=sorted(shop_rewards.category_relics(key)),
                        cards=[c['id'] for c in g.CARDS if shop_rewards.matches(c, key)]))
    return dict(boost=shop_rewards.CATEGORY_RELIC_BOOST, categories=out)


TAG_NAMES = {'level:low': 'Level 3 or lower monsters', 'level:4': 'Level 4 monsters', 'level:high': 'Level 5 or higher monsters',
             'level:7+': 'Level 7 or higher monsters', 'level:7+dragon': 'Level 7 or higher Dragons', 'normal': 'Normal Monsters',
             'normal:small': 'Level 3 or lower Normal Monsters', 'spirit': 'Spirit monsters', 'union': 'Union monsters',
             'flip': 'Flip monsters', 'fusion': 'Fusion cards', 'ritual': 'Ritual cards', 'gadget': 'Gadgets',
             'guardian': 'The six Guardians', 'gate_trio': 'Sanga, Kazejin and Suijin', 'chaos': 'Chaos monsters (banish LIGHT and DARK)',
             'toon': 'Toon cards', 'destiny': 'Destiny Board and Spirit Messages', 'wall': 'Walls (DEF 1500+ above ATK)',
             'high_def': 'High DEF monsters', 'graveyard': 'Cards that use the Graveyard', 'equip': 'Equip Spells',
             'field': 'Field Spells', 'continuous': 'Continuous Spells and Traps', 'trap_monster': 'Trap monsters',
             'burn': 'Burn (inflict damage)', 'heal': 'LP gain', 'lp_cost': 'LP costs', 'banish': 'Banish',
             'spell_counter': 'Spell Counters', 'token': 'Tokens', 'coin': 'Coin tosses', 'dice': 'Dice rolls'}
TUNING_HELP = {
    'BROAD': 'Share of the Deck (Types, Attributes) that earns a single its full boost', 'COMMON': 'Same, for Level and wall categories',
    'NARROW': 'Threshold kept for card-count categories', 'CEILING_MIN': 'Least a category boosts its singles',
    'CEILING_MAX': 'Most a category boosts its singles', 'ARCHETYPE_CEILING': 'Boost ceiling of archetype categories',
    'NARROW_HALF': 'Cards (in a 20-card Deck) for half the boost of a card-count category', 'NARROW_FULL': 'Cards for the full boost',
    'MARK_YES_COPIES': 'Copies a Yes-marked owned card counts as', 'NEUTRAL_CARD_CAP': 'Most a plain staple gains from the average',
    'DEAD_CARD': 'Factor for a single whose categories the Deck lacks', 'CARD_BOOST_CAP': 'Most a single can be boosted',
    'RELATED_BOOST': 'Factor for singles that name (or are named by) a Deck card', 'THEME_START': 'Chance a fitting relic theme is offered',
    'THEME_TOP': 'Most chance a theme reaches', 'THEME_CATEGORY': 'Theme chance when the shop category after a Duel shares it',
    'BOOST_CAP': 'Most a relic can be boosted', 'NOT_OWNED': 'Factor while a relic\'s named cards are missing',
    'DEAD_RELIC': 'Factor for a relic whose cards the Deck lacks', 'LOW_LP_SLOPE': 'LP-recovery relics: extra weight at 0 LP',
    'SKIPPED': 'Factor for a relic offered and not bought', 'SKIP_VISITS': 'Shops that factor lasts',
    'PRICEY': 'Early shops: factor for relics far above your coins', 'EARLY_SHOPS': 'How many shops count as early',
    'EARLY_SLACK': 'Coins above yours a relic may cost before it counts as pricey', 'LOADOUT_MIN': 'Least boost of a loadout relic',
    'SHOP_RELIC_WEIGHT': 'Weight of shop relics (prices, rerolls...)', 'FAMILY_BASE': 'Family relics: base weight',
    'FAMILY_PER_CARD': 'Family relics: weight per matching Deck card', 'FAMILY_CAP': 'Family relics: most weight',
    'FUSED_STOCK_BOOST': 'Fused stock relics: factor for their cards', 'FUSED_STOCK_CAP': 'Fused stock relics: most a card gains',
    'WEIGHTED_SHOP_SLOTS': 'Shop relic slots that use the full weighting (the rest are random)',
    'RANDOM_SLOT_BOOSTED': 'Random slots: factor for boosted relics', 'FOCUS_WEIGHT': 'Shop category: weight of its core cards',
    'SUPPORT_WEIGHT': 'Shop category: weight of its support cards', 'WEAK_NORMAL_WEIGHT': 'Weak Normal Monsters in a shop category',
    'REMOVAL_WEIGHT': 'Weight of removal categories after a Duel', 'CATEGORY_WEIGHTED_SLOTS': 'Opponent categories picked with the Deck weighting',
    'DIVINE_WEIGHT': 'Weight of the DIVINE category', 'ULTRA_WEIGHT': 'Shop and pack weight of Ultra Rare and limited cards'}


def _set_name(ids, code):
    """A readable name for a set code data/archetypes.json does not name: the words its cards' names start with, else two
    of its cards."""
    cards = sorted(g.BY_ID[i]['name'] for i in ids if i in g.BY_ID)
    words = [n.split() for n in cards]
    common = []
    for parts in zip(*words):
        if len(set(parts)) != 1:
            break
        common.append(parts[0])
    prefix = ' '.join(common).strip(' -"')
    if len(prefix) >= 3:
        return f'"{prefix}" cards'
    return ', '.join(cards[:2]) + (' and more' if len(cards) > 2 else '') + f' (0x{code:x})'


def weights():
    """Everything that weighs the shop (mod_weights.py): card categories with their cards, the relics following them,
    loadout relics, named cards, rarity, relic groups and the tuning numbers. Mod makers see all of it (user, 2026-12-07)."""
    import relic_affinity as ra, archetype_relics as ar, shop_rewards, card_rarity, mod_weights
    from content import ARTIFACTS, RETIRED_ARTIFACTS
    tags, sets = {}, {}
    for c in g.CARDS:
        for t in ra.card_tags(c):
            tags.setdefault(t, []).append(c['id'])
        for t in ra.card_weight_tags(c, raw=True):
            if t.startswith('set:'):
                sets.setdefault(t, []).append(c['id'])
    try:
        names = {int(a['setcode']) & 0xfff: a['name'] for a in json.loads((ROOT / 'data/archetypes.json').read_text(encoding='utf8'))['archetypes']}
    except (OSError, ValueError, KeyError):
        names = {}
    ceilings = ra.compute_card_ceilings()
    kinds = {ra.BROAD: 'broad', ra.COMMON: 'common', ra.NARROW: 'narrow'}
    cats = {}

    def default_kind(t):
        return 'narrow' if t.startswith('set:') else 'broad' if t.startswith(('race:', 'attr:')) else 'narrow'
    for t, ids in sorted(tags.items()):
        if not t.split(':')[-1]:
            continue
        name = TAG_NAMES.get(t) or (t[5:] + ' monsters' if t.startswith('race:') else t[5:] + ' monsters' if t.startswith('attr:') else t)
        cats[t] = dict(name=name, group='type' if t.startswith('race:') else 'attribute' if t.startswith('attr:') else 'feature',
                       kind=default_kind(t), ceiling=ceilings.get(t), boostCards=not t.startswith(ra.CARD_TAG_SKIP), cards=ids)
    for t, ids in sorted(sets.items(), key=lambda x: int(x[0][4:])):
        code = int(t[4:])
        # Archetypes with only 1 monster (and one-card ones) are left out of the Maker (user, 2026-12-07); a mod may
        # still name "set:<code>" in weights.json. Spell/Trap groups (Spirit Message, Trap Hole) stay.
        if len(ids) <= 1 or sum(1 for i in ids if g.BY_ID[i]['data']['type'] & 1) == 1:
            continue
        cats[t] = dict(name=names.get(code) or _set_name(ids, code), group='archetype', kind='narrow',
                       ceiling=ceilings.get(t, ra.ARCHETYPE_CEILING), boostCards=True, cards=ids)
    # All the relics of one archetype share one card list (relic_affinity.theme_card_lists, user 2026-12-07): one category
    # per archetype, "relic:<first relic key>", which every relic of it follows. Editing it edits the whole archetype's list.
    lists, families = ra.theme_card_lists(), ra.relic_families()
    family_of = {}
    for key, ids in sorted(lists.items()):
        fam = [k for k in families.get(key, (key,)) if k in ARTIFACTS and k not in RETIRED_ARTIFACTS] or [key]
        family_of[key] = fam[0]
        if key == fam[0] and key in ARTIFACTS:
            cats['relic:' + key] = dict(name=' / '.join(ARTIFACTS[k][0] for k in fam) + ' cards', group='relic', kind='set',
                                        ceiling=None, boostCards=False, cards=sorted(ids), relics=fam)
    themes = {}
    for key in ARTIFACTS:
        if key in RETIRED_ARTIFACTS:
            continue
        out = [dict(categories=['relic:' + family_of[key]], kind='set')] if key in lists else []
        for wanted, full in ([ra.RULES[key]] if key in ra.RULES else []) + list(ra.EXTRA_RULES.get(key, ())):
            out.append(dict(categories=list(wanted), kind=kinds.get(full, 'narrow')))
        if out:
            themes[key] = out
    try:
        loadouts = {k: sorted(v) for k, v in json.loads((ROOT / 'data/loadout-relics.json').read_text(encoding='utf8')).items() if not k.startswith('_')}
    except (OSError, ValueError):
        loadouts = {}
    named = {k: dict(cards=[g.BY_NAME[n]['id'] for n in names_ if n in g.BY_NAME], need=need) for k, (names_, need) in ar.SPECIFIC_CARDS.items()}
    modules = dict(relic_affinity=ra, archetype_relics=ar, shop_rewards=shop_rewards, card_rarity=card_rarity)
    tuning = [dict(name=n, module=m, value=getattr(modules[m], n), help=TUNING_HELP.get(n, ''), integer=n in mod_weights.INTEGERS)
              for m, ns in mod_weights.TUNING.items() for n in ns]
    groups = {k: sorted(getattr(ar, v)) for k, v in mod_weights.GROUPS.items()}
    ultra = sorted(card_rarity.ULTRA)
    return dict(categories=cats, relicThemes=themes, loadoutRelics=loadouts, namedCards=named, rarity=dict(ar.RARITY),
                groups=groups, tuning=tuning, ultraCards=ultra)


def effect_kinds():
    out = []
    for kind in EFFECT_KINDS:
        sample = dict(effect=kind, amount=300, filter='', parameters={})
        try:
            text = description('sample', sample, '')
        except Exception:
            text = ''
        out.append(dict(kind=kind, sample=text.replace('300', 'N')))
    return out


def blocks():
    out = {}
    for cat, table in randomizer.CATEGORIES.items():
        rows = []
        for key, spec in sorted(table.items()):
            example = next((t[1] for t in spec.get('templates', []) if isinstance(t, (list, tuple)) and len(t) > 1 and isinstance(t[1], dict)), None)
            params = {k: list(v) if isinstance(v, tuple) else v for k, v in spec.items()
                      if k in ('n', 'side', 'zone', 'kind', 'to') and isinstance(v, (int, str, tuple, list))}
            rows.append(dict(key=key, label=spec.get('label', ''), text=spec.get('text', spec.get('tclause', '')),
                             fits=sorted(spec.get('fits', [])), params=params, example=example))
        out[cat] = rows
    return out


SPLIT_CATS = ('conds', 'costs', 'acts', 'limits', 'others')


def split_effects(card, splits):
    """A real card's effects with its whole-card blocks replaced by their small pieces (data/randomizer-splits.json,
    user Dec 7: break up the big "do" blocks), the same way tools/build_randomizer_templates.apply_splits builds the
    deal: a split is used only when every piece is a known block of its category that fits the card's slot."""
    cat_of = {k: c for c, t in randomizer.CATEGORIES.items() for k in t}
    out = []
    for e in card['effects']:
        big = next((p['k'] for p in e.get('acts', []) if p.get('k') in splits and card['name'] in splits[p['k']]), None)
        if big is None:
            out.append(e)
            continue
        repl = [{**x, **{cat: e.get(cat, []) for cat in x.get('keep', ())}} for x in splits[big][card['name']]]
        if not repl or any(cat_of.get(p.get('k')) != cat or card['slot'] not in randomizer.CATEGORIES[cat][p['k']].get('fits', ())
                           for x in repl for cat in SPLIT_CATS for p in x.get(cat, [])):
            out.append(e)
            continue
        out += [{'kind': x.get('kind', 'activated'), **{cat: [dict(p) for p in x.get(cat, [])] for cat in SPLIT_CATS if x.get(cat)}}
                for x in repl]
    return out


def recreations():
    """Each real card's effects as blocks (fully covered ones), keyed by card id: a mod card can start from them.
    Whole-card blocks come split into their pieces (conditions, costs, actions...), as the randomizer deals them."""
    splits = json.loads((ROOT / 'data/randomizer-splits.json').read_text(encoding='utf8')).get('splits', {})
    out = {}
    for path in sorted(glob.glob(str(ROOT / 'temp/recreate/cards/batch-*.json'))):
        for c in json.loads(Path(path).read_text(encoding='utf-8-sig')):
            if c.get('coverage') == 'full' and c.get('effects') and c['id'] in g.BY_ID:
                out[str(c['id'])] = dict(slot=c['slot'], frame=c.get('frame', ''), frame_tags=c.get('frame_tags', []),
                                         effects=split_effects(c, splits))
    return out


def main(target):
    index = json.loads((ROOT / 'data/decks/index.json').read_text(encoding='utf8'))
    data = dict(
        format=1, version=(ROOT / 'VERSION').read_text().strip(),
        cards=cards(),
        packs=[dict(id=p['id'], name=p['name'], draft_only=bool(p.get('draft_only')), cards=len(p['common']) + len(p['rare']),
                    common=list(p['common']), rare=list(p['rare'])) for p in content.PACKS],
        characters=characters(),
        opponents=[dict(id=i, name=content.CHARACTERS[i]['name']) for i in sorted(content.GAME_DECKS)],
        decks=sorted(index),
        relics=relics(), effectKinds=effect_kinds(),
        blocks=blocks(), recreations=recreations(),
        levels=list(challenge_levels.DESCRIPTIONS), metrics=PROFILE_METRICS,
        relicBlocks=__import__('mod_relic_blocks').catalogue(),
        shop=shop_categories(),
        weights=weights(),
    )
    Path(target).parent.mkdir(parents=True, exist_ok=True)
    Path(target).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    print(f'Wrote {target}: {len(data["cards"])} cards, {len(data["relics"])} relics, {len(data["recreations"])} real-card effects')


if __name__ == '__main__':
    main(sys.argv[1])
