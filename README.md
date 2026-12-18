# FitPlate

A free, private calorie tracker, eat-out planner and lift tracker, built for one person who eats mostly Indian home food, sometimes eats out at US chains, and lifts. It needs no API keys and no account, and has no backend. It's a no-build web app (plain HTML/CSS/JS + the Ionic UI library from a CDN) that installs to the phone's home screen and runs full-screen like a native app. It's hosted free on GitHub Pages.

**Live:** https://angry512.github.io/fitplate/

## Install on your phone
1. Open the live URL in **Safari** (iPhone) or **Chrome** (Android).
2. iPhone: Share → **Add to Home Screen**. Android: ⋮ → **Install app**.
3. Open it from the home-screen icon and fill in the one-time setup.

Data lives only on the phone. Profile → **Export backup** saves a JSON file with a checksum. **Import backup** checks the file, shows what it contains, keeps a recovery copy of the current data, and offers **Undo last import**. Personal stats are deliberately **not** in this public repo.

## Features
- **Today**: calorie ring and macro bars against personal targets. Meals have swipe-to-delete (with Undo) and tap-to-edit. Copy yesterday, saved meals, a date picker for back-filling, a "Log today's weight" card until you weigh in, and a backup reminder every 2 weeks.
- **Add food**: search about 5,900 foods, all offline. Spelling mistakes and regional names still match ("croisant", "panner", "chapathi", "begun", "doi", "chingri", "chick fil a"). If nothing fits: create it, build it as a recipe, or **note it as missing** (a private list under Profile › Foods not found that you can share to request additions). The portion sheet shows where each food's numbers come from (USDA with its FDC id, restaurant published data, home-style estimate, your recipe).
  - 350 Indian dishes in household units (roti, katori, cup): North and South Indian, Gujarati, Bengali, Maharashtrian, street food, Indo-Chinese, sweets and common packaged brands
  - about 180 restaurant items
  - 5,285 everyday foods from USDA FNDDS (public domain), with their real portions (1 medium, 1 cup, 1 oz) plus 100 g and exact grams

  - 70 raw cooking ingredients (dry dals, atta, rice, oil, ghee, vegetables, raw chicken) per 100 g with kitchen measures
  - 64 documented regional dishes, each calculated from USDA ingredients with a "How this is calculated" panel
  - optional **US grocery brands pack** (Profile › Food packs): 32,160 packaged foods from 433 brands (store brands, yogurt and protein brands, Indian brands sold in the US) with label values from USDA Branded Foods. Downloaded once (3.6 MB), then offline. Name a brand ("chobani", "kirkland") to see its products first, or use the Brands filter

  Also: a **recipe builder** (add every ingredient in the pot, set how many servings it makes, and it saves as one food you can edit later), quick calories, custom foods you can edit or delete, an oil/ghee adjuster on curries and sabzi, and a **+** on each recent food that re-adds the exact amount you logged last time.
- **Eat Out**: 16 chains. Shows the best order at each place for the calories you have left (budget slider), top combos ranked by protein, the full menu sorted by protein per calorie, and a Chipotle builder.
- **Lifts**: 246 exercises across 13 muscle groups (including Planet Fitness-style Smith machine and selectorized machines), an equipment filter, and custom exercises.
  - Ready-made splits built from PF equipment: Push/Pull/Legs, Upper/Lower, Full body.
  - Live workout logger with a Previous column, auto-fill, warm-up/drop/failure sets, and a rest timer with vibration and a beep.
  - Minimize the workout and resume it later. Log past workouts.
  - Routines, a PR summary when you finish, and a workout history you can edit, repeat or save as a routine.
- **Strength analytics**: per-exercise charts (est. 1RM, heaviest, volume, reps) over 1M to All, a history table, a records table, a rep-max table (1-12RM, actual vs Epley estimate), key-lift cards with sparklines and % strength since the cut started, weekly volume, and sets per muscle against a 10-20 set band.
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
| `foods-recipes.js` | 64 documented regional dishes (Bengali, Kerala, Tamil, Andhra/Telangana, Karnataka, Maharashtrian, Gujarati, Odia, Assamese, Goan, Bihari, Punjabi, Rajasthani, Kashmiri, Naga) and 16 raw ingredients, generated by `tools/build_recipes.py` from `tools/recipes/regional.json` + USDA SR Legacy. Each dish lists its whole-pot ingredients and cooked weight |
| `packs/` | optional food packs, downloaded only when the user adds one in Profile › Food packs and kept in the phone's IndexedDB (not precached, not in backups). `us-brands.<sha>.json` is 32,160 US packaged foods built by `tools/build_brands.py` from USDA Branded Foods; `manifest.json` lists each pack's version, size and sha256 |
| `data.js` | Indian dishes, raw ingredients (`window.INGREDIENTS`) + restaurant menus |
| `exercises.js` | exercise list (name, muscle, equipment, tracking type) |
| `sw.js` | offline cache. Each version downloads all files into its own cache and waits; the app switches at a safe moment (never during a workout). **Bump `VERSION` after every change** |
| `app.js` | obsolete v1 file, no longer loaded. Safe to delete |
| `tests/` | `node tests/run.js` (logic: targets, backups, search benchmark, data provenance) and `node tests/sw-sim.js` (service worker simulation). No dependencies |
| `DATA_SOURCES.md` | every food data source, its license and what is allowed |
| `BACKLOG.md` | prioritized work list |

## Work on it from any laptop
```
git clone https://github.com/Angry512/fitplate.git
cd fitplate
python tools/devserver.py        # http://localhost:8765, sends no-store so reloads pick up edits
node tests/run.js && node tests/sw-sim.js
```
The service worker only registers over https (or on localhost after `localStorage.setItem('fp.devsw', 1)`). Edit, run the tests, bump `VERSION` in `sw.js` and `APP_VERSION` in `main.js`, then commit and push. Pages redeploys in about a minute.
