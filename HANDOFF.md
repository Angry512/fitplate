# FitPlate: handoff (last updated 2026-12-18; v2.6.1 live on main, v2.7.0 on dev/v2.6-foundation waiting for the user's OK to deploy; the real-iPhone checklist below is still to run)

**Live app:** https://angry512.github.io/fitplate/
**Repo:** https://github.com/Angry512/fitplate (public; GitHub Pages serves `main` /root)
**Source of truth:** the GitHub repo. The Google Drive zip is a snapshot.

## Pick up from any laptop
```
git clone https://github.com/Angry512/fitplate.git
cd fitplate
python tools/devserver.py     # http://localhost:8765 with no-store caching
node tests/run.js && node tests/sw-sim.js
```
After editing: run the tests, bump `VERSION` in `sw.js` and `APP_VERSION` in `main.js`, then commit and push. Read BACKLOG.md for what's next and DATA_SOURCES.md before adding any food data. Any AI assistant (or Antigravity, Cursor, VS Code) can continue from this file + README.md.

## What the user asked for (v2 feedback on v1)
1. **Must feel like a real app, not a website**: no zoom, proper buttons, native gestures. → Rebuilt on the Ionic 8 framework (iOS mode): real tab bar, push navigation with swipe-back, bottom sheets with drag handles, swipe-to-delete, native alerts and action sheets. Pinch and double-tap zoom are blocked. Shows an install-to-home-screen guide.
2. **No API keys, ever.** The user has none and won't get one. → Photo AI was removed. Researched alternatives:
   - **Antigravity**: a free IDE, but there's no free API an app can call.
   - **Puter.js**: keyless but needs a Puter sign-in, with hidden limits.
   - **On-device model**: about a 100 MB download, and it guesses the dish but not the portion.
   - Replacement: the fast offline **"Type what you ate"** matcher plus recents, saved meals and copy yesterday.
3. **Barcode is useless.** → Removed.
4. **Keep calorie tracking + progress** (the user liked them). → Kept and polished.
5. **Add lift tracking**: every exercise, current weights, tables and graphs of strength over time. → The full Lifts tab (see README).
6. **Don't add unrequested features; develop requested ones thoroughly.**

## v2.1-2.2 requests (2026-12-15/16)
- **Food list was too small** → added 5,285 USDA FNDDS foods (public domain) with real portions and a grams option (`foods-usda.js`, rebuilt by `tools/build_usda.py` from the FNDDS CSV at fdc.nal.usda.gov). About 5,600 foods in total.
- **"Describe a food" box unused** → removed. It was offline text matching, not AI.
- **Weekly calorie + protein averages** → Progress tab, last 8 weeks.
- **Plate calculator** → Lifts tab and the barbell exercise menu.
- **Progressive overload, not weight suggestions** → a double-progression coach on every exercise card, plus an explainer sheet. Rep ranges can be changed.
- **Planet Fitness visits.** The user has an iPhone. PF has no API or export and doesn't put check-ins anywhere other apps can read. iOS Shortcuts open links in Safari, which can't see the home-screen app's storage. So FitPlate itself checks location when opened. Profile → Gym check-in saves the gym's coordinates, and opening the app within about 200 m logs a visit and auto-starts a workout (it can fill from a routine or repeat the last workout). Auto check-in runs only once location is already allowed (it never pops a prompt on launch); otherwise tap Check in on the gym calendar. (`?checkin=1` works only in a browser tab, because iOS opens Shortcuts links in Safari, which has separate storage.)
- **Apple Health.** A web app can't read HealthKit directly. Instead, Profile → Apple Health imports the Health app's "Export All Health Data" export.zip, reading only workouts and skipping duplicates. Anything the PF app or an Apple Watch saved shows up on the gym calendar. The user re-imports to bring in new workouts.
- **No streaks for the gym** (rest days) → the calendar shows days per week and month instead.
- **Independent review (v2.3).** Antigravity's agent only runs in its desktop window and needs a click to proceed, which wasn't possible remotely. Codex was out of usage and Copilot was blocked by account policy. So a fresh Claude reviewer audited the code and found 20 issues, all fixed in v2.3: typed amounts lost on the first tap, a coach stall loop after deloads, the service worker (3 s offline fallback, no caching of errors, failed installs keep the old version), location prompts on launch, past workouts reading future history, the silent rest alarm on iPhone (now also flashes the screen), the safe-area rest bar, unit conversion, rounding, and the Profile form being wiped on refresh.
- To retry Antigravity from a laptop: `antigravity-ide chat -r -m agent "<prompt>"` from the repo folder, then approve in its window.

## v2.4 (2026-12-16): user said Health had most but not all workouts and check-ins; "keep improving"
- **Missing gym days**: calendar **Mark past days** mode (tap days on/off) and **Import check-ins** (reads dates in any text file: 2026-12-16, 12/16/2026, Dec 16, 2026 at 6:02 PM). The intended source is an iPhone Shortcut automation: App = Planet Fitness, Is Opened, Run Immediately → Append to Text File (Current Date) → PF-checkins.txt in iCloud Drive/Shortcuts. Not yet tried on the user's phone.
- Health parser now accepts attributes split across lines or tabs.
- **Food**: Indian list 129 → 350 dishes (new Indo-Chinese and Packaged & brands groups); typo-tolerant search (bounded edit distance, only when the exact pass finds < 8); a **+** on Recent re-adds the last amount.
- **UX**: Undo on deleting food, weigh-ins and copy-yesterday; "Log today's weight" card; backup reminder every 14 days (S.lastBackup, S.backupLater); haptic tick on iOS 18+ (hidden native switch); startup builds Today first and never waits on the other tabs.
- **Bug fixed**: sheets attached their state only after the open animation, so a tap or keystroke during the animation could crash or log to the wrong meal. openModal now takes `props`/`onCreate` applied before present().
- **Independent review of v2.4 (v2.4.1)**: a fresh Claude reviewer found 6 issues, all fixed: typo search matched category words (now name + aliases only, same first letter, ranked by edit distance, runs only when the exact pass finds < 3); the haptic switch could steal keyboard focus (label hidden, focus restored); a double-tapped Undo restored twice (one-shot handler, only the latest Undo kept); calendar mark mode stayed on after leaving the tab and could silently delete visits (resets on tab change, Undo on removal, Health/lift days left alone); the check-in parser missed run-together entries, NaN times, UTC timestamps and "p.m."; Undo order.

## v2.5 (2026-12-16): "keep improving it"
- **Recipe builder** (Add Food › My foods › Build a recipe): search ingredients, set amounts and units, number of servings and serving name; saves as a custom food with `.rec {n, items}` so it can be reopened and edited. Ingredient rows snapshot macros per unit.
- **70 raw ingredients** (`window.INGREDIENTS` in data.js, ids `ig-…`, flag `.ingr`): per 100 g with kitchen portions. Ranked first in the recipe builder (`search(q, n, src, true)`), ranked below cooked dishes when logging a meal unless the search says dry/raw.
- **My foods**: swipe to Edit (form or recipe) or Delete (with Undo). Edits change future logs only; logged entries keep their snapshot.
- **Exercises**: 25 Planet Fitness-style additions (Smith variations, selectorized machines, Arc Trainer, 30-minute circuit), appended only. Equipment filter chips in the picker.
- **Ready-made splits** (Lifts › Routines): Push/Pull/Legs, Upper/Lower, Full body, using PF equipment (`RT_TEMPLATES` in lifts.js).
- Smaller: one full "First time" tip per workout then one-liners; weigh-in list shows 10 with Show all; "1 day this week"; one-word searches prefer plain/cooked versions.
- v2.5.2-2.5.3: Eat Out default budget = calories left ÷ main meals left, and a second entrée only as a ≤350 kcal add-on; evening protein card (after 3 pm, ≥30 g behind) lists your own most protein-dense recent foods with one-tap add; later sets show the previous set's numbers as grey hints (what ✓ logs); exercise notes ("seat 4") carry to the next session; 40px close buttons.
- **Independent review of v2.5** found 9 issues, all fixed in v2.5.3: the recent-food search boost had been commented out by accident; one-tap re-add used stale numbers after a custom food was edited (now `freshEntry`); raw rice missing from recipe search; swiping away a half-built recipe lost it (now asks); changing an ingredient's unit reset the amount (now converts); 0 kcal recipes saved; the equipment filter stuck between pickers; Show all capped at 120; "My foods" label replacement could hit the food name. Ingredient names made distinct (Ghee (by the spoon), Onion/Potato/Tomato, raw).
- Testing note: the built-in test browser pauses requestAnimationFrame, so Ionic animations never finish there; test logic with JS, and serve files with `Cache-Control: no-store` so reloads pick up edits (plain `http.server` lets the browser cache old JS).

## v2.6.0 (2026-12-17/18, laptop session, Claude Code): foundation release from the master brief
The user's master brief (in this session) sets the priorities: food coverage and accuracy, logging speed, strength, an iPhone feel, data safety, $0 cost, no keys or accounts, local-first, and age-appropriate nutrition.
- **Under-18 safety (P0).** The profile accepted ages from 12 but used adult Mifflin-St Jeor with an automatic deficit. Now, under 18: no goal, deficit or adaptive TDEE. Calories are a reference from DGA 2020-2025 Table A2-2, and protein is the RDA from Table A1-2; both were extracted from the official PDF, not recalled. Today shows "kcal eaten" with no red over-state. Progress hides goal, pace and projection. "Cut" wording only appears when an adult is actually in a deficit. `ageNow()` counts up from `profile.ageOn` (or `startDate` for old profiles). Adults: the goal is optional, and blank means maintain.
- **Backups (P0).** Exports carry `_meta` (format, app version, counts, sha256 of the data). Import validates the structure and numbers, refuses tampered or damaged files without touching data, previews the counts and date range, keeps the current data under `fitplate.v1.preimport`, and Profile shows **Undo last import**. Unreadable saved data at startup is copied to `fitplate.v1.unreadable-<time>` before anything can overwrite it.
- **Service worker (P0).** v2.5.3 was network-first per file with skipWaiting, so a slow or partial update could mix versions. Now each version precaches every file atomically and waits. The page switches at a safe moment (no workout, no sheet, nothing focused), otherwise it shows an "Update ready" toast. Ionic lives in a separate `ionic-8.8.21` cache that survives app updates. Simulated in Node only.
- **Search.** Regional synonyms (begun/baingan/eggplant, doi/dahi, chingri/prawn, chapathi/roti, mach/fish…) match the name and aliases, not the category. A restaurant name in the query ("chick fil a") lists that chain. Fixed duplicate results from the typo pass. Benchmark: 50/55 → 55/55 useful top-3.
- **Missing foods.** "Note as missing" under search results feeds a private list (Profile › Foods not found, shareable). The search also offers "Build it as a recipe".
- **USDA importer.** It now reads the 4 MB JSON zip, keeps FDC ids, writes null rather than 0 for missing macros, and reports name collisions. The rebuild equals the old file except for ≤0.1 g rounding on 203 values. Finding: no missing macros, and 2 harmless collisions. The portion sheet shows each food's source.
- **Licensing** (DATA_SOURCES.md): USDA is CC0 (use it). INDB has no license found and IFCT 2017 says "all rights reserved", so neither is copied. Open Food Facts is ODbL and only allowed as a separate pack.
- **Independent review** (a fresh Claude agent, read-only, given a targeted prompt) found 12 issues. All are fixed, with tests:
  - Recovery copies are now stored raw, expire after 14 days or at the next export, and Erase removes them. Unreadable copies can be saved or deleted from Profile.
  - Old teen goals are cleared on load, so they can't come back at 18. A teen calorie override is floored at the sedentary reference.
  - The remaining restriction wording for minors (Eat Out "left today", protein nudge, red/green weight changes, the weigh-in prompt, "on a cut" coaching) is now neutral, or shown only when an adult is actually cutting.
  - The v2.5.3 Ionic cache, including lazily loaded parts, carries over on update. The Ionic core is required, so the install fails instead of leaving a blank offline app.
  - Bad single entries are repaired or set aside instead of blocking a restore.
  - A restaurant must be named in full ("chick" no longer means Chick-fil-A). Synonym-only matches rank lower.
  - Fixed the blurb for an adult override with no goal.
  - Saves are blocked while a restore is reloading.
  - Updates: re-offered after a workout ends, unsaved Profile edits count as not safe, and no stuck state after the first install.
  - One-button notices.
- **Not done / next:** see BACKLOG.md. Top items: an iPhone check of v2.6, Bengali and regional dishes as documented recipes from CC0 ingredients, USDA Foundation/SR raw ingredients, calibrated katori, Recipe 2.0 yield, and exercise substitution.

## v2.6.1 (2026-12-18): regional dishes as documented recipes
- `tools/recipes/regional.json` holds 17 home-style recipes: 14 Bengali (shukto, aloo posto, cholar dal, lau ghonto, begun bhaja, dhokar dalna, chingri malai curry, kosha mangsho, bhapa ilish, bhetki paturi, bhetki fish fry, rui kalia, labra, bhaja moong dal), plus puttu, khichu and dal dhokli. Each recipe gives raw grams for the whole pot, the USDA SR Legacy food for each ingredient (FDC id and description), and the cooked weight. It also adds 12 raw ingredients the recipe builder lacked (mustard oil, poppy seeds, mustard seeds, green banana, bitter gourd, pumpkin, mooli, sweet potato, raisins, hilsa, bhetki, drumstick).
- `python -I tools/build_recipes.py <SR Legacy JSON zip>` checks every id against SR Legacy and writes `foods-recipes.js` (11 KB) and `tools/reports/recipes-build.json`. The zip (13 MB) is from https://fdc.nal.usda.gov/download-datasets/ and is not kept in the repo.
- In the app: ids `ir-…` (dishes) and `iu-…` (ingredients), source "Recipe estimate · N USDA ingredients", a "How this is calculated" panel on the portion sheet, and a Bengali chip under Add › Indian. Dishes are per 100 g with katori/piece portions, so grams work too. They have no oil adjuster, because the recipe already counts the oil.
- The recipe amounts are typical versions written for FitPlate, not a family's real recipe. Stand-in ingredients are named in the data and on screen (shad for hilsa, sea bass for bhetki, carp for rohu).

## v2.7.0 (2026-12-18): 64 regional dishes, everyday-first search, optional US brands pack
- **Regional dishes**: `tools/recipes/regional.json` now has 64 recipes and 16 raw ingredients. Added Kerala, Maharashtrian, Gujarati, Odia, Assamese, Goan, Bihari and Naga dishes (batch 2), then Andhra/Telangana, Tamil, Karnataka, Punjabi, Rajasthani and Kashmiri dishes (batch 3). Same build and checks as v2.6.1. `tests/run.js` checks that 88 typed spellings find their dish in the top 3. Dishes the app already had (pesarattu, bisi bele bath, rogan josh…) were skipped.
- **Everyday version first**: an `EVERYDAY` map in food.js boosts the common version for one-word searches (chicken → chicken breast, coffee → brewed, peas → green peas, tuna → canned, tea → black tea and chai). Longer searches are unaffected.
- **Optional food packs** (Profile › Food packs): `packs/manifest.json` lists packs (version, bytes, sha256). Adding one downloads `packs/<id>.<sha12>.json`, checks the sha256 of the bytes, stores it in IndexedDB `fitplate-packs` first, then adds the foods (ids `ub-<barcode>`). It loads from IndexedDB at each launch (after the first screen), so it works offline. The service worker never caches packs. Packs are not in backups; `S.packs` only records which are added, and a pack stored on the phone but missing from `S.packs` (after a restore) is adopted again. Remove deletes the IndexedDB copy and the foods; logged entries keep their snapshot. Erase all deletes the database.
- **US brands pack**: 32,160 products from 433 brands, 3.6 MB. Build: `python -I tools/build_brands.py --cache <scratch>/branded_cache.json.gz` streams the 452 MB USDA Branded Foods zip with HTTP range requests (about 410 MB transferred, retries with backoff, nothing unzipped), keeps the newest record of each barcode, then filters by `tools/packs/us-brands.config.json` (categories, brand keys, `exact_only`, `owner_hint`, `display`). It merges the same product across package sizes (8,489 merged) and the spellings of one brand (21: Angies/Angie's, Cheez It/Cheez-It), and tidies names (brand at the start, sizes, title case, "Non- Fat") and serving labels (GS1 codes such as ONZ). Rejected: 1,135 without kcal, 328 with kcal not matching 4/4/9, 147 out of range, 11 ready-to-drink drinks about 10x too high (sweet tea at 280 kcal/100 ml); 517 kept with a missing macro. The 300-per-brand cap takes each brand's categories in turn, newest first within each, so store brands keep eggs, chicken and milk instead of 300 flavors. With `--cache`, narrowing the config rebuilds in seconds. Report: `tools/reports/us-brands-build.json`.
- **Search with a pack**: packaged products show after everyday foods unless their brand is named ("chobani", "kirkland") or the Brands filter is on. A word-start index (`PACKIDX`) means a search scores only packaged products with a word starting like a typed word; a packaged product must also contain every typed word; typo matching covers packs only in the Brands filter or within a named brand. Brand detection uses whole typed words ("aloo posto" no longer finds the brand Post; "good and gather", "mms" and "v8" work); a 5+ letter word that starts a brand counts only if it isn't an everyday food word ("chicken" is not Chicken of the Sea, "chips" is not Chips Ahoy!). A word counts toward a product only through its name or category, never its brand alone, unless that brand was named. Within a named brand the words that spell it are set aside and the product's category helps ("great value milk" shows milk before milk chocolate). Logged entries keep the brand in their name. With the real pack (38,114 foods): median 9 ms, slowest 58 ms in Node; 6-20 ms in the browser. Loading the pack takes about 270 ms in Node at launch, after the first screen (Today still shows at about 375 ms).
- **Units**: drinks are per 100 ml (1 ml counted as 1 g, said on the sheet); serving labels that already carry grams or ml aren't doubled.
- **Independent review** (subagent) found 13 issues in the first pack version. Fixed: slow typo search, a store product named "Eggs" outranking eggs, doubled serving labels and wrong units for drinks, rebuilt packs never offered as updates (the version is now a content hash), update check against the synced setting instead of the loaded data, newest-record choice made after filtering, dead ends in the pack screen (Remove always offered), orphaned pack after a restore, re-download during boot, a misleading backup warning, memory per product, prototype keys crashing search ("constructor"), and null kcal slipping through. Also: IndexedDB timeout and blocked handling, the checksum computed on raw bytes, the checksum in the file name so the manifest can't point at another file's bytes, and stricter brand matching (exact match for short or ambiguous names such as SIMPLY and MISSION; brand owner only when the brand name is empty).
- Tests: `tests/run.js` 136 passed (a made-up pack covers loading, units, ranking, missing macros, removal and backup warnings; the real pack is checked against its manifest, plus brand ranking and speed). `tests/sw-sim.js` 16 passed. Browser: add pack → search → drink portion sheet → reload (loaded from IndexedDB) → remove; restore without `packs` → adopted.

### iPhone checklist for v2.6 (needs the user's phone; not testable here)
1. Open the live app after the deploy. Within a minute (or on the next open) it should switch to 2.6.0 (Profile footer) without losing data.
2. Start a workout, close the app, deploy or wait for an update, then reopen: the workout is still there, and there's no reload until you finish it.
3. Airplane mode: open from the home screen, search foods, log a meal, start a workout, and open Eat Out, Progress and Profile.
4. Export a backup to Files, then import it: the preview shows the right counts, and Undo last import puts the data back.
5. Rest timer: lock the phone during rest, then unlock. The timer is correct (it is timestamp-based). iOS does not play sound in the background.

## Status
Tested in a 375×812 phone viewport, with no console errors:
- Onboarding, Today, Add (search, typed meal, portion sheet with oil adjuster), Eat Out, Progress, Profile
- Workout logger: add exercises, log sets, auto-fill from previous, rest timer, finish → PR summary, save as routine
- Exercise detail: chart, history, records, rep maxes. Key lifts with % since cut start.
- v2.2/2.3: Apple Health import (5 sample workouts, and re-importing adds 0); location check-in with a simulated position; coach stall and deload; plate calculator (225 and 315 lb); typed grams logged on the first tap; unit conversion; Profile edits kept on refresh; rest bar and workout bar stable.
- Service worker logic simulated in Node: offline, a 3 s slow network, a 404, and a failed install. The built-in test browser can't register service workers.
- v2.4.1: check-in parser (run-together entries, bad times, UTC, p.m.), mark-days mode (Undo, Health/lift days, resets on tab change), one-tap re-add, Undo (double tap restores once), typo search, Indian category chips, backup card, workout start → set → finish with a PR, taps during the sheet animation.
- Not tested on a real iPhone yet: the rest-end sound with the silent switch on, the location permission flow, Health export import on the phone's file picker, the haptic tick, and the Planet Fitness Shortcut.

## Next steps
1. User tries v2.4 on the phone (check-in Shortcut + import, haptics, Mark past days) and reports anything that feels off. Fix it.
2. Possible additions, **only if the user asks**: bodyweight-relative strength standards, a superset UI, more Indian dishes or chains. A native wrapper (Capacitor + sideload) would allow real background geofencing and a direct HealthKit read.
3. Retry an Antigravity or Codex review (Codex usage resets 2026-12-19).
4. `app.js` is an unused v1 leftover. Delete it (`git rm app.js`).

## Notes
- No personal data in the repo. Everything lives in the phone's localStorage (key `fitplate.v1`, schema v2; v1 data migrates automatically).
- Workout model: `{id,date,start,end,name,ex:[{eid,rest,note,sets:[{w,r,t,d,done,kind}]}]}`. `kind` is n/w/d/f. Exercise ids are `slug(name-equipment)` from `exercises.js`. **Don't rename exercises** or old history loses its link.
