# FitPlate: handoff (last updated 2026-12-15)

**Live app:** https://angry512.github.io/fitplate/
**Repo:** https://github.com/Angry512/fitplate (public; GitHub Pages serves `main` /root)
**Source of truth:** the GitHub repo. The Google Drive copy is a snapshot for convenience.

## Pick up from any laptop
```
git clone https://github.com/Angry512/fitplate.git
cd fitplate
python -m http.server 8765    # open http://localhost:8765
```
After editing: bump `VERSION` in `sw.js`, then commit and push. Pages redeploys in about a minute.
Any AI coding assistant can continue from this file + README.md + RESEARCH.md.

## Status
Done and tested in a mobile viewport:
- Onboarding → personal targets (with 6'0", 185 lb → 175 lb by mid-March, moderate activity: ≈2,560 kcal / 175 g protein to start)
- Today log, Add/search, Indian database with oil adjuster, saved meals, copy yesterday
- Offline "Describe" matcher; Gemini photo/text estimation (needs the user's free key; not yet tested with a real key)
- Barcode via photo → Open Food Facts (not yet tested on a real phone)
- Eat out recommender for 16 chains, Chipotle builder
- Progress chart, adaptive TDEE, goal projection, backup export/import

## Next steps (in order)
1. On the phone: install to home screen, set up the profile, add a Gemini key, and test Snap meal on a real Indian plate and a barcode.
2. Log for 2-3 weeks with daily morning weigh-ins, so the adaptive TDEE kicks in.
3. Ideas: more chains near the user, more regional Indian dishes, "my recipes" builder (ingredients → per-katori values), weekly average view, reminders.
4. Optional native app: wrap with Capacitor (`npx cap add ios|android`) and sideload, the same way the user's earlier sideloaded app was installed. This isn't needed: the home-screen web app already works offline.

## Notes
- No personal data is in the repo (public). Stats live only in the phone's storage.
- Restaurant numbers come from the chains' published nutrition info (approximate, 2025-26). Check before relying on any single item.
