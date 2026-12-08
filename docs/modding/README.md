# Making a mod the game's mod loader accepts

YGO Rogue Duelist loads mods made as `.zip` files. The easiest way to make one is the **Mod Maker**
(https://mod-maker.ygo-rogue.pages.dev, source in `mod-maker/` on the `mod-maker` branch): it writes every file
below for you, checks the mod before export and can test it in the game. This page is for anyone who builds or
edits a mod by hand. The full file format is in [MODDING.md](MODDING.md); working examples are in
[examples/](examples).

## The checklist

1. **One ZIP, `mod.json` at its top.** Zipping the mod's folder is fine too: when every path starts with the same
   folder and `mod.json` is inside it, the game reads that folder as the top.
2. **`mod.json` has an `id` and a `name`.**
   - `id`: 2-40 characters, lowercase letters, digits, `-` and `_`, starting with a letter or digit
     (`my-anime-cards`). Keep it forever: installing a mod with the same `id` replaces the old one (that is how
     updates work).
   - `name`: up to 60 characters. Also useful: `version` (raise it with every update), `author`, `description`
     (up to 600 characters) and `icon` (a PNG, JPG, WebP or GIF in the mod, up to 1 MB).
   - `"format": 1`. A mod with a higher format asks for a newer game.
3. **Plain Deflate or stored ZIP.** No encryption, no other compression methods (7-Zip's LZMA, for example).
   RAR files are not read. At most 256 MB unpacked and 20,000 files.
4. **Safe paths only.** No `..` and none of `: * ? " < > |` in names. File names are case-sensitive.
5. **The game's file names.** The loader only reads the files it knows (`cards/cards.json`, `packs.json`,
   `characters.json`, `relics.json`, `curses.json`, `weights.json`, `run.json`, `bosses.json`, `challenges.json`,
   `achievements.json`, `events.json`, `menus.json`, `ui/layout.json`, `ui/*.css`, `i18n/<lang>.json`,
   `data/<name>.json`, `assets/...`, `sound/...`, `textures/...` and the code files below). Anything else is
   carried along but ignored.
6. **JSON in UTF-8.** Every data file uses the same `add` / `change` / `remove` shape (see "Changing game data" in
   MODDING.md). Invalid JSON stops the mod from loading and the Mod Manager names the file.
7. **New card IDs from 201,000,000 to 299,999,999.** Pick a block of your own so two mods don't collide.
8. **Code is optional and needs the player's trust.** `code/main.js`, `*.py` and `*.lua` files make the game ask
   the player to trust the mod before it runs them. Without trust, the rest of the mod still loads. Mods made only
   from blocks and JSON never ask.
9. **Depend on other mods by `id`.** `requires` lists mods that must be on too; `loadAfter` lists mods this one loads
   after (it wins where both change the same thing). A load order that loops is refused.
10. **Test it.** In the Mod Maker press "Test in game" (or "Test in a duel…" on a card or relic). The game opens with
    only your mod on a test save, uploads nothing, and sends its problems and script errors back to the Maker's
    "Check & export" page.

## How players install mods

- **Every version:** the **Mods** icon under the Discord icon on the main menu → add the ZIP → restart when asked.
- **Windows, Linux and Android apps:** the app also makes a `Mods` folder with a README.txt. ZIPs put there are
  installed when the game starts (up to 64 MB each). Removing a mod in the Mods window keeps it removed until its ZIP
  changes; deleting a ZIP does not uninstall the mod. The Mods window shows the folder (and opens it on Windows and
  Linux).
  - Windows: `Documents\Yu-Gi-Oh! Rogue Duelist\Mods`
  - Linux: `~/.local/share/ygo-rogue-duelist/Mods`
  - Android: `Android/data/com.shadowrun.game/files/Mods` (copy ZIPs there from a PC over USB)

## What a mod changes for the player

- A mod's own save: with `"separateSave": true` the mod plays on a save of its own and the normal save is never
  touched. Otherwise it plays on the normal save.
- Online rooms (Tag, Draft, Ultimate Collector) only match players who have the same mods on.
- With mods on, the game only uploads global statistics; replays, flags and cloud backups stay off.

## Common mistakes

- `mod.json` inside a second folder (`my-mod/my-mod/mod.json`): zip the folder that holds `mod.json` directly.
- An `id` with capitals or spaces (`My Mod`): use `my-mod`.
- A new card with an ID below 201,000,000: those belong to the game's cards (191,000,000 to 200,999,999 are its
  randomized cards, which never join the collection). To edit a game card, put it under
  `change` in `cards/cards.json` instead.
- A ZIP saved with LZMA, BZip2 or a password: re-save it as a normal ZIP (Deflate).
