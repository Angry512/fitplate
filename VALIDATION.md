# FitPlate v3.0.0: validation report (2026-12-19)

How each of the 88 test scenarios in the master brief (§44) was checked for this release, what the realistic journeys found, and what still needs a real iPhone.

**Honest scope.** All interface testing ran in the built-in browser of the Claude desktop app (Chromium) with emulated phone sizes. That is not a physical iPhone: Safari, the home-screen app, VoiceOver, Dynamic Type, the silent switch, background suspension and the real service worker on iOS were not tested. The checklist in HANDOFF.md covers those. All test data was synthetic and lived in an isolated localhost profile, never in the user's own app data.

Key: **Auto** = `tests/run.js` (170 checks) or `tests/sw-sim.js` (17 checks). **Browser** = real taps and typing in the browser this release. **Earlier** = tested in an earlier release, code unchanged since. **Review** = code reading only. **Phone** = needs the user's iPhone.

## Realistic journeys (real taps, 375×812 unless noted)
| | Journey | Result | Found and fixed |
|---|---|---|---|
| A | Breakfast from recents and favorites | Pass | Selected chip text had low contrast |
| B | Bengali dinner (machher jhol, rice, shukto), saved as a meal, logged again | Pass | |
| C | Family recipe with a cooked yield, logged by weight, reused next day | Pass after fix | **Entries logged in grams lost most of their carbs and fat to rounding (since v2).** Now kept to 4 decimals; older entries are repaired at load when the food still matches. The portion sheet's Add button could be pushed off screen; it is now a fixed footer |
| D | Grocery pack: download, search, log, reload from IndexedDB | Pass | Progress used the compressed size; error after a stored pack said "nothing was changed" |
| E | Chipotle bowl: build, check totals, log, save the order, log it again | Pass after fix | The running total scrolled out of view (now sticky); "Top orders" was empty with no explanation for build-your-own menus |
| F | Workout: previous numbers, sets, rest timer, replace an exercise, finish, history | Pass after fix | The replace picker opened on all muscles instead of the exercise's group |
| G | Interrupted workout: reload mid-rest, resume, finish | Pass | Closed sheets and toasts stayed in the page (memory leak over a long session) |
| H | Offline day | Live site, 2026-12-19: service worker active and controlling, cache `fitplate-v3.0.0` holds all 17 app files and the start page, `ionic-8.8.21-local` holds all 97 listed library files, no request leaves angry512.github.io. The browser here cannot cut the network, so airplane mode itself is on the iPhone checklist | Pass (cache complete); **Phone** for airplane mode |
| I | Export, delete an entry, import as "Add", preview, Undo last import | Pass after fix | The merge preview said "no records" when it only added entries to existing days |
| J | Upgrade from an older version | Auto (older backup shapes, v2.5.3 cache carry-over, gram-entry repair) | |

Also from this round: damaged records in saved data or a backup are now left out instead of breaking pages; a second open tab reloads when the other one saves; the date moves on at midnight while the app stays open; a page that fails to draw no longer blocks the app at the splash screen; storage-full saves warn once instead of on every keystroke; own foods and recipes get Edit, Copy and Delete on their sheet (before, only by swiping); desktop pages keep a centered 720 px column.

## Food logging
| # | Scenario | How | Result |
|---|---|---|---|
| 1 | Breakfast from recent foods | Browser (A) | Pass |
| 2 | Log a saved meal | Browser (B) | Pass |
| 3 | Misspelled Indian dish | Auto (typo search, 88 typed spellings) | Pass |
| 4 | Bengali dish by transliteration | Auto (27 spellings) + Browser (B) | Pass |
| 5 | Branded grocery product | Auto (pack brand searches) + Browser (D) | Pass |
| 6 | Raw vs cooked rice | Auto | Pass |
| 7 | Half a katori of dal | Browser (B) + Auto (katori scaling) | Pass |
| 8 | Exact grams | Auto + Browser (C) | Pass after the precision fix |
| 9 | Change quantity before adding | Browser | Pass |
| 10 | Edit a logged food | Browser | Pass |
| 11 | Delete and undo | Browser | Pass |
| 12 | Copy yesterday's meals | Earlier | Pass |
| 13 | Log on a past date | Browser | Pass |
| 14 | Build a family recipe | Browser (C) | Pass |
| 15 | Change cooked yield | Browser (C) | Pass |
| 16 | Edit a recipe | Browser (C) | Pass |
| 17 | Old recipe logs unchanged | Auto (snapshot test) + Browser (C) | Pass |
| 18 | Unsuccessful search | Browser ("Note as missing", "Build it as a recipe") | Pass |
| 19 | Create a custom food | Browser | Pass |
| 20 | Re-add an edited custom food | Earlier (v2.5.3 fix) | Pass |

## Restaurants
| # | Scenario | How | Result |
|---|---|---|---|
| 21 | Search for a restaurant | Browser (E) | Pass |
| 22 | Browse official menu data | Browser (E) + Auto (source and check date on every item) | Pass |
| 23 | Build a custom bowl | Browser (E) | Pass |
| 24 | Add or remove a component | Browser (E) | Pass |
| 25 | Double an ingredient | Browser (E) + Auto (capped at 2) | Pass |
| 26 | Save a favorite order | Browser (E) | Pass |
| 27 | Re-log a saved order | Browser (E) | Pass |
| 28 | Component totals | Auto (builder totals) + Browser against Chipotle's published numbers; build script checks each component with 4/4/9 | Pass. Five Guys and Sweetgreen publish some values that fail 4/4/9; they are kept as published and reported by the build |
| 29 | Unavailable or outdated data | Auto (missing stays "?") + Review (warning after a year) | Pass |

## Strength
| # | Scenario | How | Result |
|---|---|---|---|
| 30 | Start a workout | Browser (F) | Pass |
| 31 | Resume an unfinished workout | Browser (G) | Pass |
| 32 | First set | Browser (F) | Pass |
| 33 | Previous performance | Browser (F) | Pass |
| 34 | Add a set | Browser (F, 320 px too) | Pass |
| 35 | Warm-up sets | Earlier | Pass |
| 36 | Drop set | Earlier | Pass |
| 37 | Adjust rest timer | Browser (F) | Pass |
| 38 | Lock the phone during rest | Review (timestamp based) | **Phone** |
| 39 | Reopen the app | Browser (G) | Pass |
| 40 | Substitute an exercise | Browser (F) | Pass after the picker fix |
| 41 | Machine settings | Earlier (notes carry over) | Pass |
| 42 | Finish a workout | Browser (F) | Pass |
| 43 | Personal records | Browser (F) + fix for bodyweight PRs | Pass |
| 44 | Edit a past workout | Earlier | Pass |
| 45 | Compare equal workouts | Earlier (previous column, exercise history) | Pass |
| 46 | Backdate a workout | Review (`woDate`) | Not re-run |
| 47 | Deload | Earlier (coach: "Stalled 3 sessions", 90% session) | Pass |
| 48 | Progression stall | Earlier | Pass |
| 49 | Equipment increments | Earlier (plate calculator 225 and 315 lb, per-exercise jump) | Pass |

## Apple Health and gym visits
| # | Scenario | How | Result |
|---|---|---|---|
| 50 | Import a Health export | Earlier (5 sample workouts) | Pass |
| 51 | Import it again | Earlier (adds 0) | Pass |
| 52 | No duplicates | Earlier | Pass |
| 53 | Large valid export | Not tested with a real large export | **Phone** |
| 54 | Malformed export | Earlier + Auto (damaged Health records left out) | Pass |
| 55 | Planet Fitness check-ins | Earlier (parser: run-together entries, bad times, UTC, p.m.) | Pass |
| 56 | Fix a missing visit | Earlier (Mark past days, Undo) | Pass |
| 57 | Open near the gym | Earlier (simulated position) | **Phone** for the real permission flow |
| 58 | Location denied | Review (code 1 handled) | **Phone** |
| 59 | Inaccurate location | Review (accuracy considered) | **Phone** |
| 60 | Travel between time zones | Review (dates use local time) | Not tested |

## Offline, updates and data safety
| # | Scenario | How | Result |
|---|---|---|---|
| 61-64 | Offline open, search, log, workout | Auto (sw-sim: every file precached, offline lazy parts) + live site after deploy | **Phone** for airplane mode |
| 65-66 | Close during a workout, restore | Browser (G) | Pass |
| 67 | Service worker update | Auto (sw-sim) + live site after deploy | **Phone** |
| 68 | Failed update | Auto (404, failed install, slow network) | Pass in simulation |
| 69 | Older data still usable | Auto (older backups, gram repair, cleaning) | Pass |
| 70 | Export | Browser (I) | Pass |
| 71 | Import on another device | Browser (I, same browser profile) | Pass |
| 72 | Corrupted backup | Auto (tampered, damaged, non-JSON, all-damaged) | Pass |
| 73 | No records lost | Auto (merge across days) + Browser (I) | Pass |
| 74 | Storage quota | Auto + Review (warning, recovery copy freed first) | Pass |
| 75 | Interrupted migration | Auto (unreadable data kept under another key) | Pass |

## Accessibility and fit
| # | Scenario | How | Result |
|---|---|---|---|
| 76 | Larger text | Pinch zoom allowed; iOS Dynamic Type is not followed | **Limitation** |
| 77 | VoiceOver | Review (labels on icon buttons, pressed state on favorites) | **Phone** |
| 78 | One hand | Browser (main actions in the lower half, sheet buttons in a footer) | Pass |
| 79 | Small iPhone | Browser 320×568 and 300×650: no element past the right edge on any tab, portion sheet, builder or logger | Pass |
| 80 | Keyboard open | Browser (sheet footer stays above content) | **Phone** for the iOS keyboard |
| 81 | Safe areas | Review (`safe-area-inset` in CSS) | **Phone** |
| 82 | Not color alone | Review (missing values say "?", over-goal says it in words) | Pass |
| 83 | Not swipe only | Browser: entries (sheet Delete), own foods (sheet Edit, Copy, Delete, added this round) | Pass after fix |

Also checked at 390×844, 430×932, 844×390 landscape and 1280×800 desktop: no overflow, the portion sheet's Add button visible in landscape. The app is dark only: with the phone in light mode it stays consistently dark (by design).

## Safety
| # | Scenario | How | Result |
|---|---|---|---|
| 84 | Under-18 profile | Auto (10 checks) | Pass |
| 85 | Age-appropriate nutrition | Auto (DGA and RDA tables) | Pass |
| 86 | Missing values not zero | Auto (USDA, packs, restaurants) + Browser ("?") | Pass |
| 87 | Estimates labelled | Auto + Browser ("Recipe estimate", "How this is calculated") | Pass |
| 88 | No misleading precision | Review (calories whole, grams to 1 decimal on screen; extra precision kept only internally) | Pass |

## Independent reviews (three read-only subagents covering six areas)
1. Interface, accessibility and workouts. 2. Nutrition data, search and restaurants. 3. Storage, privacy, offline and deploy. Every finding that held up was fixed and retested: commits `5ae3b57`, `376a611`, `2ed99b7` and `4e632ef`. Findings that did not hold up were checked against the code and left as is.
