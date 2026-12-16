# FitPlate

A free, private calorie tracker, eat-out planner and lift tracker, built for one person: someone on a cut who eats mostly Indian home food, sometimes eats out at US chains, and lifts. It needs no API keys and no account, and has no backend. It's a no-build web app (plain HTML/CSS/JS + the Ionic UI library from a CDN) that installs to the phone's home screen and runs full-screen like a native app. It's hosted free on GitHub Pages.

**Live:** https://angry512.github.io/fitplate/

## Install on your phone
1. Open the live URL in **Safari** (iPhone) or **Chrome** (Android).
2. iPhone: Share → **Add to Home Screen**. Android: ⋮ → **Install app**.
3. Open it from the home-screen icon and fill in the one-time setup.

Data lives only on the phone. Profile → **Export backup** saves a JSON file, and **Import backup** restores it. Personal stats are deliberately **not** in this public repo.

## Features
- **Today**: calorie ring and macro bars against personal targets. Meals have swipe-to-delete and tap-to-edit. Copy yesterday, saved meals, and a date picker for back-filling.
- **Add food**: search about 120 Indian dishes in household units (roti, katori, cup) plus about 180 restaurant items. **Type what you ate** ("3 roti, 1 katori rajma, half cup rice, chaas") is matched offline with editable quantities. Quick calories, custom foods, and an oil/ghee adjuster on curries and sabzi.
- **Eat Out**: 16 chains. Shows the best order at each place for the calories you have left (budget slider), top combos ranked by protein, the full menu sorted by protein per calorie, and a Chipotle builder.
- **Lifts**: 221 exercises across 13 muscle groups, plus custom exercises.
  - Live workout logger with a Previous column, auto-fill, warm-up/drop/failure sets, and a rest timer with vibration and a beep.
  - Minimize the workout and resume it later. Log past workouts.
  - Routines, a PR summary when you finish, and a workout history you can edit, repeat or save as a routine.
- **Strength analytics**: per-exercise charts (est. 1RM, heaviest, volume, reps) over 1M to All, a history table, a records table, a rep-max table (1-12RM, actual vs Epley estimate), key-lift cards with sparklines and % strength since the cut started, weekly volume, and sets per muscle against a 10-20 set band.
- **Progress**: weigh-ins with a trend line and a plan line, adaptive TDEE, projected goal date, and a 14-day calorie chart.

## How targets are computed
Mifflin-St Jeor BMR × activity = TDEE. The deficit is (lb to lose × 3500) ÷ days to the goal, capped at 25% of TDEE and 1,000 kcal, and never going below BMR. Protein is about 1 g/lb of goal weight. Fat is at least 25% of calories. Carbs fill the rest. After about 3 weeks of logging and weigh-ins, TDEE blends toward intake − weight-trend × 3500 (adaptive).

## Files
| File | What |
|---|---|
| `index.html` | shell: Ionic tabs + nav stacks |
| `styles.css` | theme + all custom styling |
| `core.js` | state/storage, UI helpers (modals, sheets, alerts, toasts), charts, event delegation, nutrition math |
| `food.js` | food database/search/parser, Today, Add, portion sheet, Eat Out, Progress |
| `lifts.js` | exercise library, workout logger, rest timer, routines, history, exercise analytics |
| `main.js` | Profile tab, onboarding, install guide, boot |
| `data.js` | Indian dishes + restaurant menus |
| `exercises.js` | exercise list (name, muscle, equipment, tracking type) |
| `sw.js` | offline cache. **Bump `VERSION` after every change** |
| `app.js` | obsolete v1 file, no longer loaded. Safe to delete |

## Work on it from any laptop
```
git clone https://github.com/Angry512/fitplate.git
cd fitplate
python -m http.server 8765      # open http://localhost:8765 (use browser dev tools' phone mode)
```
Edit, bump `VERSION` in `sw.js`, then commit and push. Pages redeploys in about a minute.
