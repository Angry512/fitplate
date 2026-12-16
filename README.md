# FitPlate

A free, private calorie tracker and eat-out planner, built for one person: someone on a cut who eats mostly Indian home food and sometimes eats out at US chains. It's a no-build web app: plain HTML, CSS and JS, installable to the phone's home screen, hosted free on GitHub Pages.

## Use it on your phone
1. Open the GitHub Pages URL (see "Live URL" below) in **Safari** (iPhone) or **Chrome** (Android).
2. iPhone: Share → **Add to Home Screen**. Android: ⋮ → **Install app** / **Add to Home screen**.
3. Open it from the home-screen icon and fill in the one-time profile (age, height, weight, goal, date, activity).
4. Optional photo AI: Settings → paste a free Google Gemini API key from https://aistudio.google.com (Get API key). The key is stored only on the phone.

Your data lives on the phone (localStorage). Settings → **Export backup** saves a JSON file, and **Import** restores it on a new phone. Personal stats are deliberately **not** in this repo, because the repo is public.

## Features
- **Today**: calorie ring and protein/carbs/fat bars against personal targets. Meals are grouped by time of day. "Copy yesterday" and "Save as meal" make repeat home meals one tap.
- **Add**: search about 120 Indian dishes in household units (roti, katori, cup) plus about 180 restaurant items. An oil/ghee adjuster on home curries and sabzi fixes the biggest hidden-calorie error.
- **Snap meal** (photo → Gemini, free tier): the prompt is tuned for Indian food and hidden oil. Every item is shown for review with portion multipliers before logging.
- **Describe**: "2 roti, 1 katori dal, aloo gobi". Matches offline against the local database with no key needed, or asks the AI.
- **Barcode**: photo of the barcode → decoded (native BarcodeDetector, or the ZXing library on iPhone) → looked up in Open Food Facts (free) → saved to My foods.
- **Eat out**: 16 restaurants. Shows the best order at each place for your remaining calories, the top combos per restaurant ranked by protein within the budget, a full menu sorted by protein per calorie, a build-your-own for Chipotle, and cut tips.
- **Progress**: weigh-ins, a trend line and a plan line. An adaptive TDEE (MacroFactor-style, using your real intake and weight change) takes over from the formula after about 2-3 weeks. Shows a projected goal date.

## How targets are computed
Mifflin-St Jeor BMR × activity factor = TDEE. The deficit is (lb to lose × 3500) ÷ days to the goal date, capped at 25% of TDEE and never going below BMR. Protein is about 1 g per lb of goal weight. Fat is at least 25% of calories (and at least 0.3 g/lb). Carbs fill the rest. Once there are 7+ logged days and 5+ weigh-ins over 10+ days in the last 4 weeks, TDEE blends toward intake − (weight slope × 3500).

## Files
| File | What |
|---|---|
| `index.html` | markup + all CSS |
| `app.js` | all app logic (state, targets, views, AI, barcode, recommender) |
| `data.js` | Indian dish database + restaurant menus (edit here to add foods/chains) |
| `sw.js` | offline cache. **Bump `VERSION` after every change** so phones update |
| `manifest.webmanifest`, `icons/` | install-to-home-screen metadata |
| `RESEARCH.md` | market research behind the design |
| `HANDOFF.md` | where things stand and what's next |

## Work on it from any laptop
```
git clone https://github.com/<account>/fitplate.git
cd fitplate
python -m http.server 8765      # then open http://localhost:8765
```
Edit, bump `VERSION` in `sw.js`, then `git commit` and `git push`. GitHub Pages redeploys in about a minute, and the phone picks it up on its next launch.
