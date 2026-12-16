# FitPlate: handoff (last updated 2026-12-15, v2.0)

**Live app:** https://angry512.github.io/fitplate/
**Repo:** https://github.com/Angry512/fitplate (public; GitHub Pages serves `main` /root)
**Source of truth:** the GitHub repo. The Google Drive zip is a snapshot.

## Pick up from any laptop
```
git clone https://github.com/Angry512/fitplate.git
cd fitplate
python -m http.server 8765    # open http://localhost:8765 in phone-size dev tools
```
After editing: bump `VERSION` in `sw.js`, then commit and push. Any AI assistant (or Antigravity, Cursor, VS Code) can continue from this file + README.md.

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

## Status
Tested in a 375×812 phone viewport, with no console errors:
- Onboarding, Today, Add (search, typed meal, portion sheet with oil adjuster), Eat Out, Progress, Profile
- Workout logger: add exercises, log sets, auto-fill from previous, rest timer, finish → PR summary, save as routine
- Exercise detail: chart, history, records, rep maxes. Key lifts with % since cut start.
- Not tested on a real phone yet: vibration/beep on rest end, and the iOS add-to-home-screen flow.

## Next steps
1. User installs from the live URL on their phone and reports anything that feels off. Fix it.
2. Possible additions, **only if the user asks**: plate calculator, bodyweight-relative strength standards, a superset UI, more Indian dishes or chains.
3. `app.js` is an unused v1 leftover. Delete it (`git rm app.js`).

## Notes
- No personal data in the repo. Everything lives in the phone's localStorage (key `fitplate.v1`, schema v2; v1 data migrates automatically).
- Workout model: `{id,date,start,end,name,ex:[{eid,rest,note,sets:[{w,r,t,d,done,kind}]}]}`. `kind` is n/w/d/f. Exercise ids are `slug(name-equipment)` from `exercises.js`. **Don't rename exercises** or old history loses its link.
