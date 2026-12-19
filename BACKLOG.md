# FitPlate backlog (prioritized 2026-12-19, after v3.0.0)

P0 = reliability, safety, accuracy or everyday usability. P1 = high-value work on core flows. P2 = useful. P3 = optional.
"Done" items say what was verified and how.

## Done in v2.6.0
| | Item | Verified by |
|---|---|---|
| P0 | Under-18 profiles: no deficit, goal or adult formula. DGA reference calories, RDA protein, neutral Today/Progress, no "cut" wording | `tests/run.js` (10 checks) + browser walk-through at 390×844 |
| P0 | Backup import: validation, checksum, preview, recovery copy, Undo last import. Unreadable saved data is never overwritten | `tests/run.js` (about 25 checks: tampered, malformed and non-JSON files, repair of single bad entries, expiry, erase) |
| P0 | Service worker: atomic versioned updates, no mixing of old and new files, switches only at safe moments, Ionic cache kept across updates | `tests/sw-sim.js` (16 checks, including the v2.5.3 → v2.6 cache carry-over; simulation only, **not yet on an iPhone**) |
| P1 | Search: regional spellings, restaurant names, no duplicate results | 55-query benchmark: 90.9% → 100% useful top-3 (the new queries were partly written for these fixes) |
| P1 | Missing-food list (private, exportable), "Build it as a recipe" from a failed search | browser walk-through |
| P1 | USDA importer: FDC ids, missing ≠ 0, collision report, JSON source; food source labels on the portion sheet | rebuild diff + tests |

## Done in v2.6.1
| | Item | Verified by |
|---|---|---|
| P1 | 17 documented regional dishes (14 Bengali, puttu, khichu, dal dhokli) and 12 USDA raw ingredients (mustard oil, posto, green banana, hilsa…), with a "How this is calculated" panel and a Bengali browse chip | Build checks (ids match SR Legacy descriptions, yield 50-110% of raw weight, 4/4/9 kcal within 15%, reproducible output). `tests/run.js`: 27 transliterated searches ("alu posto", "kosha mangso", "hilsa", "rohu curry"…) all find the dish in the top 3; logged entries keep their snapshot. Browser: search → sheet → add at 390×844 |

## Done in v2.7.0
| | Item | Verified by |
|---|---|---|
| P1 | 47 more documented regional dishes (64 in total): Kerala, Tamil, Andhra/Telangana, Karnataka, Maharashtrian, Gujarati, Odia, Assamese, Goan, Bihari, Punjabi, Rajasthani, Kashmiri, Naga, more Bengali; 4 more raw ingredients | Build checks as in v2.6.1. `tests/run.js`: 88 typed spellings find their dish in the top 3; generic words (dal, rice, dosa, fish curry, saag, rajma) unchanged |
| P2 | Search popularity prior for one-word searches (chicken → breast, tea → black tea/chai, peas → green peas, coffee → brewed, tuna → canned) | `tests/run.js` checks the first result for 6 words, that every boosted id exists, and that longer searches are unaffected |
| P2 | Optional US branded pack (USDA Branded, filtered: 32,160 products, 433 brands), downloaded on demand into IndexedDB, versioned by content hash, sha256-checked, removable, offline after download | `tests/run.js` (made-up pack: units, ranking, missing macros, removal; real pack: checksum, brand searches, everyday words not taken over, typo speed). Browser: add, search, drink sheet, reload, remove, restore-adoption. Independent review: 13 issues found and fixed |

## Done in v3.0.0
| | Item | Verified by |
|---|---|---|
| P1 | 342 more documented recipes (406 in all); 281 older dishes rebuilt and 41 pointed at USDA foods, ids kept | Build checks (FDC match, yield, 4/4/9, unique, replaced once); tests for ids, provenance and snapshots |
| P1 | 2,600 USDA SR Legacy ingredients with FDC ids and Indian aliases | `tools/reports/ingredients-build.json`; search tests |
| P1 | Household measures (my katori) | Backup validation range test; browser |
| P1 | Recipe yield, saved meal sheet, favorites, frequent foods, move entry to another date | Tests and browser |
| P1 | Exercise substitution without merging histories; routine duplicate and reorder | Browser and code review |
| P1 | Official restaurant data for 20 chains with source and check date; general builder; restaurant search, favorites, recents, saved orders | 13 restaurant tests (sources, missing values, old ids, builder totals, choose-one, doubles, suggestions, speed); browser |
| P2 | Vendored Ionic, every screen offline | sw-sim 17 checks |
| P2 | Pinch zoom allowed | index.html viewport |
| P2 | Merge import, CSV export with formula escaping | Tests |
| P2 | Pack download progress, Cancel, Try again | Browser (streamed bytes match the sha256; Cancel aborts) |
| P3 | `app.js` deleted | No references left |
| P0 | Validation round: 88 brief scenarios, 10 journeys, 3 independent reviews; gram precision, sheet footer, DOM leak, damaged records, two tabs, midnight, swipe-only actions fixed | `VALIDATION.md`; `tests/run.js` 170, `tests/sw-sim.js` 17; browser at 300 px to 1280 px |

## Next
| P | Item | Why | Acceptance |
|---|---|---|---|
| P0 | Real-iPhone check of v3.0.0 (HANDOFF checklist) | Service worker and update flow can't be tested in the built-in browser | Update arrives safely; offline launch works |
| P1 | Remaining 41 estimated Indian dishes, and more regional dishes toward 1,000 | Coverage | Same documented-recipe method |
| P1 | Indian Open Food Facts pack (ODbL, separate attribution) | Indian packaged foods | See DATA_SOURCES.md notes: 12,150 complete Indian products reported by the OFF API |
| P2 | Pizza Hut, CAVA, Dunkin' official data | Sources were not reachable from this network | Confirm the official link, then add a `tools/restaurants/<id>.json` |
| P2 | Time zone travel and a large real Health export | Not tested (VALIDATION.md 53, 60) | Logs land on the local day; a large export imports without freezing |
| P3 | Light appearance | The app is dark only | Only if the user asks |
| P2 | Dynamic Type (iOS larger text) | Pinch zoom works; text size setting does not yet scale the UI | Tested with larger text |
| P2 | IndexedDB migration for logs, only when localStorage size is measured as a problem | Brief §41: migrate only with a measured need | Current backup size measured first |

## Measured baseline (2026-12-19, v3.0.0, Node on the laptop; not iPhone numbers)
- Search over 11,368 foods: 55/55 benchmark queries useful in the top 3, median 12.3 ms, p95 36.7 ms.
- With the US brands pack (43,528 foods): median 19.5 ms, slowest 82.6 ms. Typo searches 28-50 ms (under the 150 ms target).
- Order suggestions for all 20 chains: under 1.5 s in total uncached (test limit), cached afterwards.
- Data files: foods-usda.js 755 KB, foods-recipes.js 232 KB, foods-ingredients.js 292 KB, restaurants.js 237 KB, data.js 44 KB. Vendored Ionic 1.4 MB (precached once, kept across updates).
