# FitPlate

A free, private calorie tracker, eat-out planner and lift tracker, built for one person who eats mostly Indian home food, sometimes eats out at US chains, and lifts. It needs no API keys and no account, and has no backend. It's a no-build web app (plain HTML/CSS/JS + the Ionic UI library, served from this site with its MIT license; no third-party requests) that installs to the phone's home screen and runs full-screen like a native app. It's hosted free on GitHub Pages.

**Live:** https://angry512.github.io/fitplate/

## Install on your phone
1. Open the live URL in **Safari** (iPhone) or **Chrome** (Android).
2. iPhone: Share → **Add to Home Screen**. Android: ⋮ → **Install app**.
3. Open it from the home-screen icon and fill in the one-time setup.

Data lives only on the phone. Profile → **Export backup** saves a JSON file with a checksum. **Import backup** checks the file, shows what it contains, then either **adds** it to what is on the phone (nothing here is changed or removed) or **replaces** everything; either way it keeps a recovery copy and offers **Undo last import**. **Export as spreadsheet (CSV)** saves the food log, weigh-ins or done workout sets; text cells that a spreadsheet could run as a formula are prefixed with an apostrophe. Personal stats are deliberately **not** in this public repo.

## Features
- **Today**: calorie ring and macro bars against personal targets. Meals have swipe-to-delete (with Undo) and tap-to-edit. Copy yesterday, saved meals, a date picker for back-filling, a "Log today's weight" card until you weigh in, and a backup reminder every 2 weeks.
- **Add food**: search 11,368 foods, all offline (40,000+ with the optional brands pack). Tabs: Recent, Favorites (star any food), Frequent, My meals, Indian, Mine. Spelling mistakes and regional names still match ("croisant", "panner", "chapathi", "begun", "doi", "chingri", "chick fil a"). If nothing fits: create it, build it as a recipe, or **note it as missing** (a private list under Profile › Foods not found that you can share to request additions). The portion sheet shows where each food's numbers come from (USDA with its FDC id, restaurant published data, home-style estimate, your recipe).
  - 406 documented Indian dishes in household units (roti, katori, cup), each calculated from USDA ingredients with a "How this is calculated" panel: Bengali, North and South Indian, Kerala, Tamil, Andhra/Telangana, Karnataka, Maharashtrian, Gujarati, Odia, Assamese, Goan, Bihari, Punjabi, Rajasthani, Kashmiri, Naga, breads, dals, sabzis, meat and fish, snacks and sweets. 41 older dishes without a documented recipe stay, labelled "typical home-style estimate"
  - 2,761 restaurant items from 20 US chains' own published nutrition information, each chain with its source link and check date
  - 5,285 everyday foods from USDA FNDDS (public domain), with their real portions (1 medium, 1 cup, 1 oz) plus 100 g and exact grams
  - 2,600 raw and basic foods from USDA SR Legacy with FDC ids and Indian names (atta, toor dal, rui, ilish, jeera), per 100 g with kitchen measures. A nutrient the source does not publish shows as "?", never as 0
  - **My katori** (Profile › Household measures): set how many grams your katori holds and every katori portion follows
  - optional **US grocery brands pack** (Profile › Food packs): 32,160 packaged foods from 433 brands (store brands, yogurt and protein brands, Indian brands sold in the US) with label values from USDA Branded Foods. Downloaded once (3.6 MB), then offline. Name a brand ("chobani", "kirkland") to see its products first, or use the Brands filter

  Also: a **recipe builder** (add every ingredient in the pot, set how many servings it makes and optionally the cooked weight, then log a serving, grams, or a fraction of the pot; old logs keep their numbers when you edit it), **saved meals** you can edit item by item before logging to any day, moving a logged entry to another day, quick calories, custom foods you can edit or delete, an oil/ghee adjuster on curries and sabzi, and a **+** on each recent food that re-adds the exact amount you logged last time.
- **Eat Out**: 20 chains plus typical Indian restaurant dishes. Find a restaurant by name, star favorites, see recent ones and your saved orders. Shows the best order at each place for the calories you have left (budget slider; family sizes, kids' meals and items missing a macro are never suggested), the full menu sorted by protein per calorie, and a **build-your-own** builder for Chipotle, Domino's, Five Guys, Olive Garden, Panda Express, Subway and Sweetgreen (choose-one and choose-any steps, doubles where the chain sells them) that logs or saves the order. Each restaurant page shows its source, the date it was checked, and a warning after a year.
- **Lifts**: 246 exercises across 13 muscle groups (including Planet Fitness-style Smith machine and selectorized machines), an equipment filter, and custom exercises.
  - Ready-made splits built from PF equipment: Push/Pull/Legs, Upper/Lower, Full body.
  - Live workout logger with a Previous column, auto-fill, warm-up/drop/failure sets, and a rest timer with vibration and a beep.
  - Minimize the workout and resume it later. Log past workouts.
  - Edit a live workout: add, remove, reorder or replace exercises. Replacing an exercise after some sets keeps those sets on the original exercise, so two exercises' histories never mix. Machine notes ("seat 4") carry over to next time.
  - Routines you can duplicate and reorder, a PR summary when you finish, and a workout history you can edit, repeat or save as a routine.
- **Strength analytics**: per-exercise charts (est. 1RM, heaviest, volume, reps) over 1M to All, a history table, a records table, a rep-max table (1-12RM, actual vs Epley estimate), key-lift cards with sparklines and % strength since the cut started, weekly volume, an 8-week sets-per-week strip, and sets per muscle against a 10-20 set band. No streaks.
- **Progress**: weigh-ins with a trend line and a plan line, adaptive TDEE, projected goal date, a 14-day calorie chart, and **weekly averages** (8 weeks: kcal/day, protein/day, days logged, average weight and its change).
- **Gym**:
  - **Automatic check-in**: FitPlate saves your gym's location and checks you in (optionally starting a workout) when you open it there.
  - **Gym calendar**: lift days, gym visits and other workouts, with per-week counts. No streaks, so rest days don't hurt. **Mark past days** lets you tap in old visits quickly.
  - **Planet Fitness check-in file**: an iPhone Shortcut automation (when the PF app opens → Append to Text File with the current date) builds PF-checkins.txt; **Import check-ins** reads the dates from it (or from any text list of dates) and adds the missing gym days.
  - **Apple Health import**: reads export.zip from the Health app and pulls in every workout. Re-importing skips duplicates.
  - **Plate calculator.**
- **Progressive overload coach**: a double-progression target on every exercise (add a rep, add weight, or hold), stall detection, rep ranges you can change, and an explainer.

## How targets are computed
**Under 18:** no weight goal, no deficit and no adult formula. Calories are a reference from the US Dietary Guidelines 2020-2025 (Table A2-2, by age, sex and activity), shown as "kcal eaten" with no red "over" state. Protein is the RDA for the age (Table A1-2) as a minimum. Numbers from a doctor or dietitian can be entered as overrides. Age counts up from the date it was entered, so the profile becomes adult on its own.

**18 and over:** the weight goal is optional (blank = maintain). Mifflin-St Jeor BMR × activity = TDEE. The deficit is (lb to lose × 3500) ÷ days to the goal, capped at 25% of TDEE and 1,000 kcal, and never going below BMR. Protein is about 1 g/lb of goal weight. Fat is at least 25% of calories. Carbs fill the rest. After about 3 weeks of logging and weigh-ins, TDEE blends toward intake − weight-trend × 3500 (adaptive).

## Files
| File | What |
|---|---|
| `index.html` | shell: Ionic tabs + nav stacks |
| `styles.css` | theme + all custom styling |
| `core.js` | state/storage, UI helpers (modals, sheets, alerts, toasts), charts, event delegation, nutrition math |
| `food.js` | food database/search/parser, Today, Add, portion sheet, Eat Out, Progress |
| `lifts.js` | exercise library, workout logger, rest timer, routines, history, exercise analytics |
| `gym.js` | gym check-in (location), Apple Health import, gym calendar, plate calculator |
| `main.js` | Profile tab, onboarding, install guide, boot |
| `foods-usda.js` | 5,285 USDA FNDDS foods with FoodData Central ids, generated by `tools/build_usda.py` (build report in `tools/reports/`) |
| `foods-recipes.js` | 406 documented dishes and 16 raw ingredients, generated by `tools/build_recipes.py` from `tools/recipes/*.json` + USDA SR Legacy. Each dish lists its whole-pot ingredients and cooked weight. `replacements.json` maps older `data.js` dishes to their rebuilds |
| `foods-ingredients.js` | 2,514 USDA SR Legacy foods plus SR values for the older ingredients, generated by `tools/build_ingredients.py` (`python -I tools/build_ingredients.py <sr_legacy.zip>`) |
| `restaurants.js` | official US nutrition for 20 chains, generated by `tools/build_restaurants.py` from `tools/restaurants/<chain>.json` (one file per chain with its source URL and check date) |
| `vendor/ionic-8.8.21/` | the Ionic UI library (MIT, license included), served from this site |
| `packs/` | optional food packs, downloaded only when the user adds one in Profile › Food packs and kept in the phone's IndexedDB (not precached, not in backups). `us-brands.<sha>.json` is 32,160 US packaged foods built by `tools/build_brands.py` from USDA Branded Foods; `manifest.json` lists each pack's version, size and sha256 |
| `data.js` | the original Indian dishes (most now replaced by documented recipes under the same ids), raw ingredient names and household units, the typical Indian restaurant list, and the older chain lists kept only so old ids resolve |
| `exercises.js` | exercise list (name, muscle, equipment, tracking type) |
| `sw.js` | offline cache. Each version downloads all app files into its own cache and waits; the app switches at a safe moment (never during a workout). The whole Ionic library is precached once from `vendor/ionic-8.8.21/files.json`, so every screen works offline. **Bump `VERSION` after every change** |
| `tests/` | `node tests/run.js` (170 checks: targets, age protections, backups, merge import, CSV escaping, search benchmark, data provenance, recipes, restaurants, builder, packs) and `node tests/sw-sim.js` (17 checks: service worker simulation). No dependencies |
| `DATA_SOURCES.md` | every food data source, its license and what is allowed |
| `BACKLOG.md` | prioritized work list |
| `VALIDATION.md` | how each brief test scenario was checked for the current release, and what still needs a real iPhone |
| `HANDOFF.md` | state, decisions and the iPhone checklist for whoever works on it next |

## Work on it from any laptop
```
git clone https://github.com/Angry512/fitplate.git
cd fitplate
python tools/devserver.py        # http://localhost:8765, sends no-store so reloads pick up edits
node tests/run.js && node tests/sw-sim.js
```
The service worker only registers over https (or on localhost after `localStorage.setItem('fp.devsw', 1)`). Edit, run the tests, bump `VERSION` in `sw.js` and `APP_VERSION` in `main.js`, then commit and push. Pages redeploys in about a minute.
