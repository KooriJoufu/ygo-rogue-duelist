# Making mods for YGO Rogue Duelist

A mod is a `.zip` file. Players install it from the **Mods** icon under the Discord icon on the main menu, then
restart the game. In the Windows, Linux and Android apps, ZIPs put in the app's `Mods` folder are installed when the
game starts (see [README.md](README.md) for where it is). Everything below is optional except `mod.json`. Working examples are in `examples/`:
`sky-sample` (cards and a pack, no code), `test-mod` (a card and a sound) and `code-test-mod` (code).

## mod.json

```json
{
  "format": 1,
  "id": "my-mod",
  "name": "My Mod",
  "version": "1.0.0",
  "author": "you",
  "description": "What it changes.",
  "icon": "icon.png",
  "separateSave": false,
  "requires": [],
  "loadAfter": []
}
```

- `id`: 2-40 lowercase letters, digits, `-` or `_`. Installing a mod with the same `id` replaces it (an update).
- `icon`: a picture in the mod (PNG, JPG, WebP or GIF, up to 1 MB; square, 256 × 256 is plenty), shown on the
  left of the mod in the Mod Manager. Without one, the Mods button's plus is shown.
- `separateSave`: `true` gives the mod its own save while it is on. The normal save is never touched.
- `loadAfter`: ids of mods this one must load after (it wins over them). `requires`: mods that must be on too.

## Changing game data: add, change, remove

Every JSON file a mod ships uses the same shape:

```json
{ "add": [ { "id": "...", ... } ],
  "change": { "<id>": { "field": "new value" } },
  "remove": [ "<id>" ] }
```

- Inside `change`, an object merges into the old value, `null` deletes a field, and a list is edited item by item
  with `{"+": [items to add], "-": [items to take out]}`. Anything else replaces the old value.
- `{"replace": <whole value>}` replaces a file's value completely.
- `data/<name>.json` in a mod patches the game's `data/<name>.json` with these rules (for lists the game keeps
  elsewhere: archetypes, banlist, opponents' tiers...). `data/decks/index.json` maps deck names to files.

## Cards: cards/cards.json

```json
{
  "add": [
    {
      "id": 201100002,
      "name": "Gust Sprite",
      "type": "Flip Effect Monster",
      "race": "Winged Beast",
      "attribute": "WIND",
      "level": 2, "atk": 300, "defense": 400,
      "desc": "",
      "effects": [
        {"kind": "activated", "conds": [{"k": "flip"}],
         "acts": [{"k": "move_target", "side": "both", "zone": "field", "kind": "monster", "n": 1, "to": "hand"}]}
      ],
      "packs": [{"pack": "EN-LOB", "rarity": "Rare"}, "MOD-SKY"],
      "decks": [{"deck": "opponent-22-tier-1", "copies": 2}]
    }
  ],
  "change": {
    "40640057": {"atk": 500, "data": {"attack": 500}}
  }
}
```

- **IDs:** use your own range between 201,000,000 and 299,999,999 so mods do not clash (191,000,000 to 200,999,999
  are the game's randomized cards: the loader refuses them, and the Mod Maker moves them when it opens the mod). Two mods that add the same
  ID cannot be on together (the game names both).
- **type:** `Normal Monster`, `Effect Monster`, `Flip Effect Monster`, `Fusion Monster`, `Ritual Monster`,
  `Ritual Effect Monster`, `Spirit Monster`, `Toon Monster`, `Union Effect Monster`, `Gemini Monster`, `Token`,
  `Spell Card`, `Trap Card`.
- **Tokens:** a `Token` card is made only by card effects (`Duel.CreateToken(tp, <its id>)` in a card script). Give it
  its name, Type, Attribute, Level, ATK and DEF; it goes in no pack or deck and stays out of the Collection.
  Effect blocks that make a token pick which one: the generic ones (`token_ss`, `tokens_ss_per_opp_monster`,
  `token_summon_attack`, `union_equipped_kill_token`) hold its code and stats (`tcode`, `n`, `def_n`, `level`, `race`,
  `attr` for `token_ss`), and the ones with a token of their own (`wicked_token`, `scapegoat_tokens`, `ojama_tokens`...)
  make another one with `tk` (its ID) and `tk_name`, `tk_atk`, `tk_def`, `tk_level`, `tk_race`, `tk_attr`. The Mod
  Maker's "token" box on those blocks fills all of this in from your Token cards or the game's tokens.
- **race:** a monster's Type (`Dragon`, `Winged Beast`, `Beast-Warrior`...). For a Spell: `Normal`, `Quick-Play`,
  `Continuous`, `Equip`, `Field` or `Ritual`. For a Trap: `Normal`, `Continuous` or `Counter`.
- **attribute:** `DARK`, `LIGHT`, `EARTH`, `WATER`, `FIRE`, `WIND` or `DIVINE`.
- The engine data is filled in from these fields. Give `"data": {...}` (EDOPro's numbers) only for something they
  cannot say, such as setcodes.
- **Art:** `cards/art/<id>.jpg` (or `.png`). The same path also replaces an official card's art.
- **Effects without code:** `effects` is a list of effects built from the game's blocks (`data/randomizer/BLOCKS.md`,
  the same blocks that rebuild the game's real cards). Each effect has `kind` (`activated`, `continuous` or `rule`)
  and lists `conds`, `costs`, `acts`, `limits`, `others`. Leave `desc` empty and the game writes the card text from
  the blocks, and translates it into every language. A block the game does not know is reported and the card has no
  effect. The Mod Maker edits these as drag-and-drop blocks ("Edit effects as blocks…" on a card), and can start from
  any of the game's real cards.
- **Coin tosses and die rolls:** one of these in an effect's `others` wraps its actions. `{"k": "coin"}` runs the
  actions on Heads and its `tails_acts` (a list of action blocks) on Tails; `coins` (1-5) and `heads` (how many must be
  Heads, all when left out) toss several coins. `{"k": "call"}` is a called toss: a right call runs the actions, a
  wrong one runs `tails_acts`. `{"k": "dice_mult"}` multiplies the actions' amounts by a six-sided die. `{"k":
  "dice_branch", "bands": [{"lo": 1, "hi": 2, "acts": [...]}, {"lo": 3, "hi": 6, "acts": [...]}]}` runs the actions of
  the range the die lands in (ranges may not share a result; a result no range covers does nothing). A range may also
  have its own `costs` and `limits`: the costs are paid when that result comes up ("1-2: Pay 500 LP, and if you do,
  draw 2 cards"; nothing happens if they cannot be), and only paying LP, discarding, sending from the hand,
  banishing, milling and Tributing work there. Its limits are `opt`/`hopt` (once per turn) or `once_duel`, counted per
  card name, and the locks `no_bp`, `no_ss` and `self_no_attack` for the rest of the turn. Only activated effects
  toss or roll, once per effect. In the Mod Maker these are the blocks under "Others", with slots for the Tails
  actions and for each range's actions, costs and limits.
- **How long an ATK/DEF change lasts:** `stat_mod_all` takes a `duration`: `end_phase` (when left out),
  `opp_turn` (until the end of your opponent's turn), `battle_phase` or `permanent`.
- **Effects with code:** `cards/scripts/c<id>.lua`, an EDOPro card script. Lua is code: players are asked to trust
  the mod. A script also replaces an official card's script.
- **packs:** pack ids, or `{"pack": id, "rarity": "Common" | "Rare" | "Super Rare" | ...}`. Common goes in the common
  slots; every other rarity in the rare slot.
- **decks:** opponent decks by name (`data/decks/index.json`), with `copies` (1-3) and `section` (`main`/`extra`).
- Whole decks: `decks/<file>.ydk` adds or replaces a deck file. With a game deck's file name it changes that
  opponent's deck (the Mod Maker's "Changed game decks" starts from the game's list).
- **change** edits existing cards. Text and stats are fields (`desc`, `atk`...); what a duel uses is in `data`
  (`attack`, `defense`, `level`...), so change both.

## Packs: packs.json

```json
{
  "add": [
    {"id": "MOD-SKY", "name": "Skyborne Legends", "common": [23771716, 40387124], "rare": [],
     "shop_chance": 0.5, "starting": [{"character": 0, "loadout": 0}]}
  ],
  "change": {"EN-LOB": {"common": {"+": [201100003]}}}
}
```

- A new pack needs `id`, `name` and its cards (at least nine different ones, with Level 1-4 Normal-Summonable
  monsters, as the game's packs). It joins the shop's random packs; `shop_chance` (0-1) makes it rarer.
- `starting` gives the pack to a character's loadout at the start of a run (`loadout` 0 or 1, `copies` 1-4).
- Pack art: `assets/packs/<id>.jpg`.

## Duelists and loadouts: characters.json

Example: `examples/roster-sample`.

```json
{
  "add": [
    {"key": "aria", "name": "Aria the Skybound", "sprite": "characters/aria.png",
     "background": "characters/aria-background.jpg", "pack": "DRAFT-ARIA",
     "starting_packs": ["DRAFT-ARIA", "DRAFT-ARIA", "EN-LOB", "EN-MRD"], "starting_relic": "flame",
     "cards": ["Harpie Lady"], "race": "Winged Beast", "attribute": "WIND", "theme": "Winged Beast / WIND",
     "loadout_name": "Skybound",
     "loadouts": [{"name": "Storm Caller", "starting_relic": "spring", "supporting_packs": ["EN-PSV", "EN-LON"], "unlock_level": 1}]}
  ],
  "change": {"1": {"starting_relic": "buckler"}},
  "loadouts": {"2": [{"name": "Lucky Gambler", "starting_relic": "small", "supporting_packs": ["EN-MRL", "EN-PSV"],
                      "cards": ["Time Wizard"], "unlock_level": 0}]},
  "roster": {"order": ["aria"], "hide": [24]}
}
```

- **New duelists** need a `key` (how this and other mods name them), `name`, `sprite` and `pack` (their character
  pack, often a new `draft_only` pack in `packs.json` with a `reward_pack`). Pictures are paths under `assets/`:
  ship `assets/characters/aria.png` and write `"sprite": "characters/aria.png"`. `background` is the big picture
  behind the portrait.
- `starting_packs` (4 packs), `starting_relic` (a relic id, or `random`, `random_archetype`, `none`), `cards` (the
  signature cards every run starts with, by name), `race`, `attribute`, `theme`, `bonus` and `loadout_name` are the
  same fields the game's own duelists have.
- A new duelist is unlocked from the start, unless it has `"unlock": {"metric": "won_as:0", "target": 1,
  "description": "Win a run with Yami Yugi"}`. `"playable": false` keeps it off the roster.
- **change** edits existing duelists by id (the `id` of the game's characters; 0 is Yami Yugi, 1 Seto Kaiba...).
- **loadouts** gives any duelist (by id or key) loadouts 3 and 4: a character has at most 4 (main, alternate and
  two more). Each needs a `name`; `starting_relic`, `supporting_packs` (the 2 packs after the character pack),
  `starting_packs`, `cards` and `background` replace the main loadout's. `unlock_level` is the Challenge Level to
  beat with that duelist first (0 = open from the start; default 2).
- **roster**: `order` puts duelists first on the character screen (ids or keys), `hide` takes duelists off it (not
  Yami Yugi or Seto Kaiba). More than 36 duelists scroll on the character screen.
- New duelists are numbered after the game's own characters. A future game update that adds characters can move
  that number, so the progress of a mod's duelist (levels, unlocks) may not follow it. Mods that add duelists are
  safest with `"separateSave": true` in `mod.json`.
- Draft Duels show only the first two loadouts for now.

## Relics: relics.json

Example: `examples/relic-sample`.

```json
{
  "add": [
    {"key": "storm_charm", "name": "Storm Charm", "price": 90, "effect": "atk", "amount": 400,
     "filter": "Winged Beast", "tag": "offense", "art": "storm-charm.png"}
  ],
  "change": {"seal": {"price": 70}},
  "remove": ["rulebook"]
}
```

- **key**: 2-40 lowercase letters, digits or `_`, not a key the game already uses. Mod relics come after the game's.
- **Effects without code:** `effect` is one of the game's effect kinds, with your own `amount` and `filter` (a monster
  Type or Attribute; Types joined with `/`). Examples: `atk`, `def`, `both` (ATK/DEF for your monsters), `normal`
  (Normal Monsters), `tribute` (Level 5+), `small` (Level 3 or lower), `pierce`, `empty_hand`, `solo`, `standby`
  (gain LP each Standby Phase), `burn` (damage each End Phase), `reduce` (less effect damage), `empty_draw`,
  `trap_negate`, `spell_negate`, `phoenix`, `gold` (coins after each victory), `victory_heal`, `enemy_lp`,
  `opening` (extra opening cards). Any effect kind a game relic uses works; relics whose effect is written for that
  one relic only do their effect when the relic itself is owned. Without `description`, the text is written from
  the effect.
- **Effects from blocks (no code):** `blocks` is a list of effects, each `{"when": {...}, "if": [...], "do": [...]}`.
  The game writes the relic's Lua and its text from them (`mod_relic_blocks.py`), so no trust prompt. Example:

  ```json
  {"key": "storm_tithe", "name": "Storm Tithe", "price": 80, "blocks": [
    {"when": {"k": "duel_start"}, "do": [{"k": "gain_lp", "n": 1000}]},
    {"when": {"k": "standby", "whose": "you"}, "if": [{"k": "lp_at_most", "n": 4000}, {"k": "once_per_turn"}],
     "do": [{"k": "gain_lp", "n": 500}]},
    {"when": {"k": "always"}, "do": [{"k": "boost_atk", "monster": "Winged Beast", "n": 100}]}]}
  ```

  - `when` (one): `duel_start`, `turn_start`, `standby`, `battle_phase`, `end_phase` (`whose`); `summon`,
    `special_summon` (`side`, `monster`); `tribute_summon`, `fusion_summon`, `ritual_summon`, `flipped`, `card_set`,
    `attack_declared`, `battle_damage`, `battle_destroyed`, `destroyed`, `sent_to_gy`, `banished`, `drawn`,
    `spell_activated`, `trap_activated`, `monster_effect` (`side`); `damage_taken`, `opponent_damaged`, `lp_gained`;
    `always` (while the relic is owned). Leave `when` out (or the Mod Maker's "when" slot empty) and the effect is
    `always`: active during every duel, for relics and curses alike.
  - `if` (any number, all must hold): `lp_at_most`, `lp_at_least`, `opponent_lp_at_most`, `opponent_lp_at_least`,
    `monsters_at_least`, `monsters_at_most`, `opponent_monsters_at_least`, `opponent_monsters_at_most`,
    `hand_at_most`, `hand_at_least`, `opponent_hand_at_most`, `opponent_hand_at_least`, `gy_at_least`,
    `opponent_gy_at_least`, `banished_at_least`, `spell_trap_at_least`, `opponent_spell_trap_at_least`,
    `deck_at_most`, `turn_at_least`, `turn_at_most`, `control_atk_at_least`, `opponent_control_atk_at_least` (`n`);
    `lp_lower`, `lp_higher`, `opponent_more_monsters`, `control_monster` (`monster`), `no_spell_trap`, `your_turn`,
    `opponent_turn`, `chance` (`n` = percent), `once_per_turn`, `once_per_duel`.
  - `do` (in order): `gain_lp`, `lose_lp`, `set_lp`, `damage`, `damage_both`, `opponent_gain_lp`, `draw`,
    `opponent_draw`, `mill_opponent`, `mill_self`, `gy_to_deck` (`n`); `discard_random`, `opponent_discard_random`;
    `search_deck`, `recover_gy`, `revive`, `summon_from_deck` (`monster`); `search_spell`, `search_trap`,
    `recover_spell`, `set_spell_trap`; `boost_atk`, `boost_def`, `lower_atk` (`monster`, `n`); `weaken_atk`,
    `weaken_def`, `opponent_boost_atk`, `opponent_boost_def` (`n`); `destroy_random`, `destroy_random_spell_trap`,
    `destroy_opponent_spell_traps`, `destroy_own_random`, `banish_random`, `banish_opponent_gy`, `bounce_random`,
    `opponent_defense`, `opponent_attack_position`.
  - Only under `always` (they last as long as the relic is owned): `pierce`, `extra_attack`,
    `indestructible_battle`, `indestructible_effect`, `extra_normal_summon` (`monster`); `halve_battle_damage`,
    `no_battle_damage`, `double_battle_damage`, `no_effect_damage`.
  - `whose` is `you`, `opponent` or `each`; `side` is `you` or `opponent`; `monster` is `any`, a Type or an Attribute.
  - `always` takes only these lasting blocks, ATK/DEF changes and shop blocks, and no once-per or chance.
  - **Outside duels** (no Lua):
    - Shop blocks under `always`, with no `if`: `shop_discount` (`n` = percent), `extra_relic_slot`, `duel_coins`
      (coins after each victory), `interest` (percent of held coins, 90 at most in all), `victory_heal`,
      `extra_reward_card`, `pack_refund`, `purchase_copy` (percent chance per bought card), `coin_heal`. They add to
      the same totals as the game's own relics (Bargain, Treasure Map, Golden Urn...), so they stack with them.
    - Moments: `duel_won`, `boss_won`, `duel_lost`, `acquired` (when the player gets this relic), `shop_opened`,
      `shop_rerolled`, `item_bought`, `relic_bought`, `pack_bought`, `single_bought`. They take `gain_coins`,
      `lose_coins`, `gain_coins_percent`, `heal_run`, `lose_lp_run` (`n`; never below 1 LP) and `reset_reroll`
      (the next shop reroll is free again), and only a `chance` condition.

    ```json
    {"key": "haggler", "name": "Haggler's Charm", "price": 90, "blocks": [
      {"when": {"k": "always"}, "do": [{"k": "shop_discount", "n": 10}, {"k": "extra_relic_slot", "n": 1}]},
      {"when": {"k": "pack_bought"}, "if": [{"k": "chance", "n": 25}], "do": [{"k": "gain_coins", "n": 10}]}]}
    ```
  - The Mod Maker edits these as drag-and-drop blocks ("Build an effect from blocks…" on a relic), with a search box.
- **Effects with code:** `relics/<key>.lua` runs in every duel while the player owns the relic (the player is
  player 0). Lua is code: players are asked to trust the mod. Give a `description`.
- **Outside duels with code:** `relics/<key>.py` (Python, so players are asked to trust the mod). Every function is
  optional:

  ```python
  def amount(run, kind):          # adds to a total the game reads outside duels: 'discount', 'gold', 'interest'...
      return 20 if kind == 'discount' else 0

  def on_duel_won(run, info):     # also on_boss_won, on_duel_lost, on_acquired, on_shop_opened, on_shop_rerolled,
      run['gold'] += 10           # on_item_bought, on_relic_bought, on_pack_bought, on_single_bought
  ```

  `run` is the run's save (`run['gold']`, `run['lp']`, `run['shop_rerolls']`...); `info` has `rng` (random
  numbers), `relic` (the key) and, for purchases, `item`. A function that fails is reported and skipped.
- **Shadow relics:** a key that starts with `cursed_` (or `"shadow": true`, which then needs that key) makes a shadow
  relic. It is offered after boss duels beside the game's shadow relics and never sold in shops.
- **Fused relics:** `"fused_from": ["ember", "tide"]` (2 or more relic keys, the game's or the mod's) makes a fused
  relic: once the player owns its pieces, they fuse into it, like the game's fused relics. `"needed": 2` lets any 2
  of 3 or more pieces fuse. Without a `price`, it is worth what its pieces cost. A relic is not both shadow and fused.

  ```json
  {"key": "steam_heart", "name": "Steam Heart", "fused_from": ["ember", "tide"],
   "blocks": [{"when": {"k": "duel_start"}, "do": [{"k": "gain_lp", "n": 1500}]}]}
  ```
- **art:** a picture in the mod's `assets/relics/` (`"storm-charm.png"`) or a card name.
- **tag:** the relic group (`offense`, `healing`, `draw`, `economy`, `other`...).
- **change** edits a game or mod relic (`name`, `price`, `description`, `amount`, `filter`, `art`...). Its `blocks`,
  `relics/<key>.lua` and `relics/<key>.py` run beside the relic's own effect; with `"replace": true` they run
  instead of it, in duels and outside them (the game's own effect stops, shop and reward parts included). A code file
  alone (`relics/<key>.lua` or `.py` for a game relic) is a change too. The Mod Maker shows each game relic's own
  Lua, and "Edit a copy" puts it in `relics/<key>.lua` with `replace` on.
- **remove** keeps relics out of every shop and offer (runs that already own them keep them).

## Curses: curses.json

Curses come with boss duels. A mod adds curses to the same pool, changes the game's, or keeps some out.

```json
{
  "add": [
    {"key": "heavy_chains", "name": "Heavy Chains", "icon": "heavy-chains.png",
     "blocks": [{"when": {"k": "standby", "whose": "you"}, "do": [{"k": "lose_lp", "n": 300}]}]}
  ],
  "change": {"frailty": {"name": "Cracked Sword", "blocks": [{"when": {"k": "duel_start"}, "do": [{"k": "opponent_gain_lp", "n": 1000}]}]}},
  "remove": ["relic_seal"]
}
```

- **key**: 2-40 lowercase letters, digits or `_`, not a curse the game already has.
- **icon** (new and changed curses): a square picture in the mod's `assets/curses/` (`"heavy-chains.png"`) or the name
  of one of the game's curse icons (`"reduce-life-points"`, `"increase-decrease-atk-def"`, `"special-summon"`...; the
  Mod Maker shows them all). Without it, a new curse gets the game's default curse icon.
- The effect uses the relic blocks above, seen from the player ("you" is the player, "opponent" the boss). A curse
  lasts the duel it is on, so it takes no shop or after-duel blocks (no moments outside duels, coins, run LP or shop
  amounts). Without `description`, the text is written from the blocks.
- **Code:** `curses/<key>.lua` runs in the cursed duel (the player is 0, the boss 1). Players are asked to trust the
  mod.
- **change** renames a game curse or rewrites its text (`name`, `description`); its `blocks` and
  `curses/<key>.lua` run beside the curse's own effect. A Lua file alone is a change too.
- **remove** keeps curses out of the pool.

## Relic weights: weights.json

How likely each relic is to be offered. Example in `examples/relic-sample`.

```json
{
  "categories": {"storm": {"name": "Storm relics", "relics": ["storm_charm", "wing"], "multiplier": 1.2}},
  "relics": {"gale_ward": {"weight": 0.5}, "wing": {"deck": false}},
  "rules": [
    {"category": "storm", "character": 2, "multiplier": 2},
    {"category": "storm", "character": "aria", "loadout": 1, "multiplier": 3},
    {"relic": "storm_charm", "card": 76812113, "multiplier": 2, "per_copy": true, "max": 3}
  ]
}
```

- **categories** are your own groups of relics (game relics too). A category's `multiplier` always applies.
- **relics** sets one relic's own weight (1 = as now, 2 = twice as likely, 0 = never) and `"deck": false` turns off
  the game's own boosts for it.
- **rules** multiply a `relic` or a `category` when the run matches: `character` (id or a mod duelist's key),
  `loadout` (0-3) and `card` (a card ID in the run's card pool; with `per_copy` every copy adds the multiplier's
  extra, up to `max` copies). Everything that matches multiplies together.
- Weights from several mods multiply too. The game's own weighting still applies first; mod weights come last.

### The game's own weighting (`mod_weights.py`)

The shop weighs relics and cards by the run's Deck and duelist. Every input of that can be edited in the same file
(the Mod Maker's weights page shows them all with the game's current values):

- **card_categories** `{"<tag>": {...}}`: the groups cards fall in (`race:Dragon`, `attr:DARK`, `set:<code>`, your
  own tags). Each takes `name`, a `filter` (`kinds`, `races`, `attributes`, `level_min`/`level_max`,
  `atk_min`/`atk_max`, `def_min`/`def_max`, `name_has`, `text_has`), exact `cards`, `add` / `remove` card lists,
  `kind` (`broad`, `common` or `narrow`: how many Deck cards a relic needs before it is favoured), `ceiling` and
  `boost_cards` (whether owning the category's relics favours its cards in the shop).
- **Archetype relic lists**: all the relics of one archetype share one card list, `relic:<key>` with the key of the
  archetype's first relic (`relic:black_chaos_rite` for the Dark Magician relics). Editing it with `add` / `remove`
  or `cards` changes the list of every relic of that archetype.
- **relic_themes** `{"<relic>": [{"categories": [...], "kind": "broad|common|narrow|set"}]}`: which categories a
  relic follows.
- **loadout_relics** `{"<duelist id or key>:<loadout>": [relics]}`, **named_cards** `{"<relic>": {"cards": [...],
  "need": 1}}` (relics only offered with those cards), **relic_rarity**, **relic_groups** (`shop_relics`,
  `heal_between`, `heal_in_duel`, `last_stand`, families: `{"add": [...], "remove": [...]}`), **card_weights**
  `{"<card id>": n}` and **tuning** `{"NAME": n}` (the numbers behind all of it, listed in the Mod Maker).

## Run rules and progression: run.json

Example: `examples/rules-sample`.

```json
{
  "rules": [
    {"when": "run_start", "if": {"character": 2}, "do": {"coins": 60}},
    {"when": "duel_start", "if": {"boss": true}, "do": {"enemy_lp": {"add": 1000}, "enemy_atk": 200}},
    {"when": "duel_start", "if": {"duel": {"min": 1, "max": 3}}, "do": {"hand": 1}},
    {"when": "boss_won", "do": {"coins": 25, "count": "bosses_beaten"}}
  ],
  "duels": {
    "1": {"remove": [4]},
    "3": {"decks": {"2": "opponent-2-tier-3"}},
    "boss": {"add": ["aria"]}
  }
}
```

- A rule is **when** + **if** + **do**. Every `if` must hold; leave `if` out for every run.
- **when**: `run_start`, `duel_start`, `duel_won`, `duel_lost`, `boss_won`, `run_won`, `run_lost`.
- **if**: `character` (id, key or a list), `loadout` (0-3), `challenge_level`, `duel` (1-9), `loop` (Endless loops),
  `boss` (true/false), `opponent` (id, key or a list), `relic` (a relic the player owns), `chance` (0-1). Numbers
  take a value, a list, or `{"min": 1, "max": 3}`.
- **do**, by when:
  - `run_start`: `lp`, `coins`, `relics` (relic keys to start with), `cards` (card IDs added to the card pool).
  - `duel_start`: `lp` (the player's LP this duel), `enemy_lp`, `hand` / `enemy_hand` (opening hands), `atk`,
    `def` (your monsters), `enemy_atk`, `enemy_def` (the opponent's monsters), `lua` (a file such as
    `rules/storm.lua` that runs in the duel: code).
  - `duel_won`, `duel_lost`, `boss_won`: `coins`, `heal`, `lp`, `count`.
  - `run_won`, `run_lost`: `count`.
- Numbers add (`"coins": 60`); `{"add": n}`, `{"set": n}` and `{"multiply": f}` say it exactly.
- `count` adds 1 to a counter of yours (`"count": "bosses_beaten"` is the profile value `mod:bosses_beaten`) when
  the run ends. Achievements and duelist unlocks read it like the game's own numbers.
- **duels**: who may come in a duel (1-9, or `boss` for every boss duel): `opponents` (only these), `add`, `remove`.
  Only opponents with a deck for that duel's tier stay. `decks` gives an opponent a deck in that duel (a name from
  `data/decks/index.json` or a `.ydk` file name).
- Run length (9 duels) and a boss every third duel stay as they are.
- New duelists can be opponents: add `"opponent": {"decks": ["tier-1 deck", "tier-2 deck", "tier-3 deck"]}` to them
  in `characters.json` (`"playable": false` for an opponent only).

## Boss rules: bosses.json

```json
{"1": {"only_boss": true, "duel_start": {"enemy_hand": 1}, "duel_won": {"coins": 50}}}
```

Rules for one opponent (by id or a mod duelist's key) with the same `do` actions as `run.json`, under `duel_start`,
`duel_won`, `duel_lost` and `boss_won`. `only_boss` applies them only when that opponent is the boss. Lua for a boss:
`"lua": "bosses/kaiba.lua"` (code).

## Challenge Levels: challenges.json

```json
{"levels": {"2": {"description": "Amplified Boss Curses; bosses gain 300 ATK",
                  "rules": [{"when": "duel_start", "if": {"boss": true}, "do": {"enemy_atk": 300}}]}}}
```

A level's `description` replaces its text, and its `rules` (run.json rules) apply from that level up. Levels -1 to 6
stay the game's; their own effects stay too.

Levels past 6 (`"7"`, `"8"`...) are new levels: each one unlocks by beating the run on the level before it, like the
game's. A level without a `description` reads "No new modifiers". A level can also hold blocks (the relic block format):
`blocks` work for the player and `opponent_blocks` for the CPU, in every duel from that level up. The player's
`blocks` can also use the outside-duel moments and lasting shop effects (a shop discount, more relic slots...).

```json
{"levels": {"7": {"description": "Cheaper shops; opponents start with 1000 more LP",
                  "blocks": [{"when": {"k": "always"}, "do": [{"k": "shop_discount", "n": 20}]}],
                  "opponent_blocks": [{"when": {"k": "duel_start"}, "do": [{"k": "gain_lp", "n": 1000}]}]}}}
```

## Achievements: achievements.json

```json
{"add": [{"id": "boss-hunter", "name": "Boss Hunter", "description": "Beat 3 bosses with the Rules Sample on.",
          "metric": "mod:bosses_beaten", "target": 3, "reward": "Bragging rights", "image": "cards/89631139.jpg"}]}
```

`metric` is a counter of yours (`mod:<name>`, from `count`), `won_as:<id or key>`, or a number the game keeps
(`wins`, `runs`, `victories`, `max_gold`...). `image` is a picture under `assets/`. A mod duelist can unlock with the
same metrics: `"unlock": {"metric": "mod:bosses_beaten", "target": 3}`.

## Events, emotes and speech bubbles: events.json

Example: `examples/events-sample`.

```json
{
  "events": [
    {"on": "run_start", "do": [{"text": "A storm gathers over your journey...", "seconds": 3}, {"sound": "assets/sfx/perfect-chime.wav"}]},
    {"on": "duel_start", "if": {"boss": true}, "do": [{"bubble": "You will not pass this storm!", "side": "opponent", "delay": 900}]},
    {"on": "duel_won", "if": {"duel": 9}, "do": [{"image": "assets/events/victory.png", "seconds": 4}]},
    {"on": "shop", "once": "run", "do": [{"menu": "tips"}]}
  ],
  "emotes": [{"text": "Bring it on!"}, {"image": "assets/emotes/wave.png", "sound": "assets/sfx/wave.mp3"}]
}
```

- **on**: `title` (the game has started), `screen` (any screen; add `"screen": "shop"` for one), `run_start`,
  `duel_start`, `duel_won`, `duel_lost`, `boss_won`, `shop`, `run_won`, `run_lost`.
- **if**: `character`, `opponent`, `loadout`, `challenge_level`, `duel`, `boss`, `chance` (as in run.json).
- **once**: `"run"` (once per run) or `"ever"` (once on this device).
- **do**: a list of actions, each with an optional `delay` (ms) and `seconds`:
  `text` (a banner in the middle of the screen, up to 140 characters), `toast`, `bubble` (a speech bubble beside
  your portrait, or the opponent's with `"side": "opponent"`; a banner when no duel is on screen), `sound`, `image`
  (a picture over the screen; a tap closes it), `menu` (opens one of your menus), `go` (`title`, `characters`,
  `collection`, `achievements`, `settings`, `gallery`, `stats`).
- **emotes** join the duel emote picker after the three emoji: a short `text` or an `image`, with an optional
  `sound`. Tag partners see them (they have the same mods). Draft Duels and Ultimate Collector keep the three emoji.
- Pictures and sounds are paths in your mod (`assets/...`) or the game's.

## Menus: menus.json

```json
{
  "menus": {"tips": {"title": "Storm Tips", "items": [
    {"title": "Welcome to the storm"}, {"text": "Bosses hit harder in this mod."},
    {"image": "assets/events/victory.png"},
    {"button": "Play the storm sound", "close": false, "do": [{"sound": "assets/sfx/perfect-chime.wav"}]},
    {"button": "Close"}]}},
  "main": [{"label": "Storm Tips", "art": "storm-tips", "subtitle": "Read the tips.", "menu": "tips"}]
}
```

- A menu is a window of `title`, `text`, `image` and `button` items. A button runs its `do` actions (the event
  actions above, so a button can open another menu, play a sound or go to a screen) and closes the window unless
  `"close": false`.
- **main** adds cards to the main menu that open a menu. Card art is `assets/menu/<art>.jpg` in your mod.

## Screen edits: ui/layout.json and ui/*.css

```json
[{"screen": "title", "selector": ".title-version", "style": {"color": "#bcdff6", "font-weight": "700"}},
 {"screen": "shop", "selector": ".some-element", "hide": true},
 {"selector": ".game-logo", "class": "my-logo"}]
```

- Each entry finds elements by CSS `selector` on one `screen` (or every screen) and can `hide` them, replace their
  `text`, set `style` properties or add a `class`. They are applied after every screen draw.
- `ui/*.css` files are added to every screen for anything else (see above).

## Duel rules

- A `duel_start` rule in run.json can set `"master_rule": 2` (Master Rule 2 instead of the game's Master Rule 1).
  Speed Duels, Rush Duels and Master Rules 3-5 need screens the game does not have yet.

## Pictures, sounds, styles and texts

- `assets/...`, `sound/...`, `textures/...`: same path as the game's file replaces it, a new path adds a file.
- `ui/*.css`: styles added to every screen. `url(assets/...)` may point at the mod's own files.
- `i18n/<lang>.json` (`de`, `es`, `fr`, `it`, `ja`, `ko`, `pt`, `zh`):
  `{"ui": {"English text": "translation"}, "cards": {"<id>": ["name", "text"]}}`.
- **A new language:** `i18n/<code>.json` with a code the game does not have (2-3 letters, a region may follow:
  `nl`, `tr`, `pt-pt`) and a `language` entry:
  `{"language": {"name": "Nederlands", "locale": "nl-NL", "flag": "assets/flags/nl.svg"}, "ui": {...}, "cards": {...}}`.
  It shows in the game's language picker while the mod is on (the flag is optional; without one the picker shows
  the code). Texts and cards you do not translate stay in English. The Mod Maker's Translations page has
  "Add a language".

## Code (players are asked to trust the mod)

- `code/main.js`: `export default function (api) {...}` runs once the title screen is up. `api` has `toast`,
  `dialog`, `go`, `command`, `render`, `state`, `content`, `screen`, `showText(text, seconds)`,
  `playSound(path)`, `asset(path)`, `on(event, fn)` and `mod` (this mod's id, name, version).
- `code/python/hooks.py`: functions `on_content_loaded(content)` and `on_cards_installed(game)`.
- `code/lua/*.lua`: rules loaded in every duel.
- `relics/<key>.lua` and `relics/<key>.py`, `curses/<key>.lua`, `cards/scripts/c<id>.lua`: see Relics, Curses and
  Cards above.

## What modded play changes

- Online rooms (Tag, Draft, Ultimate Collector) only pair players with exactly the same mods.
- Only global stats are uploaded; replays, behaviour reports, cloud backup and achievement sync stay on the device.
- If the game does not finish starting with mods on, the next start skips them once.

## Testing a mod from the Mod Maker

"Test in game" in the Mod Maker opens the game in a new tab with `?modtest` and sends it the mod (the game's
`mod-test.js`). The game shows what the mod changes, warns about code, and asks before starting. Then it restarts with
only that mod (and installed mods it `requires`), on a save of its own: a copy of your save or a new save, your
choice. Nothing is uploaded during a test, not even global stats, and installed mods are off. A banner at the top says
a test is running. Click "Test in game" again after a change: the game restarts with the new version straight away
(it asks again if the new version adds a code file). The game sends its start, the mod's problems and script errors
back to the Maker's "Check & export" page. The test belongs to that tab; close it to end the test. The Maker's
"Game to test in" setting picks the game's address (the webapp by default).

"Test in a duel…" (on each card, and on each relic's Code section) tests one card or relic straight away. A window
sets up both sides: hands (up to 10 cards), monsters (up to 5, face-up Attack Position; tokens are made on the
field), Spells and Traps (up to 5, Set; Field Spells face-up), LP and relics. A card can be added several times. The game then opens a Free Duel on turn 3, in your Main Phase 1, with both Decks made of random Level 4
Normal Monsters; duel-start effects (relics, mod rules) still apply. "Skip setup" sends the card in your hand (or the
relic) and fills both hands to 5 with random Level 4 monsters. The window keeps the last setup while the Maker is
open.
