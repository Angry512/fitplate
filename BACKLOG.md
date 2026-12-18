# FitPlate backlog (prioritized 2026-12-18, after v2.7.0)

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

## Next
| P | Item | Why | Acceptance |
|---|---|---|---|
| P0 | **Real-iPhone check of v2.6** (see the checklist in HANDOFF.md) | The service worker and update flow can't be tested in the built-in browser | Update arrives without a reload during a workout. Offline launch works |
| P1 | **Rebuild the 350 undocumented `data.js` dishes as documented recipes** (64 regional dishes are done), starting with the most logged; then the remaining regional gaps (North-East, more sweets and snacks) | Coverage of §12 | Same method as `tools/recipes/regional.json`: every ingredient has an SR Legacy id, cooked weight checked, stand-ins named |
| P1 | **Raw ingredients from USDA Foundation/SR Legacy** (CC0), with Indian aliases (atta, toor, masoor, rui, ilish) | The 70 current ingredients have no recorded sources | 300+ ingredients with FDC ids. Recipe builder ranks them first |
| P1 | **Household measures**: user-calibrated katori/bowl/spoon (grams per measure, per food type) | Katori volume ≠ grams across foods | Calibrate once. Every food with a katori portion uses it |
| P1 | **Recipe 2.0**: cooked yield weight, log by grams / fraction of pot | Family pot cooking | Changing a recipe never alters old logs (snapshot test) |
| P1 | **Saved meals**: edit components before logging, log to a past date, Undo | Everyday speed | Repeat meal in ≤ 2 taps, with Undo |
| P1 | **Exercise substitution** (same muscle and movement pattern, different equipment) without merging histories | Occupied machines at PF | Swap keeps the routine. Histories stay separate |
| P1 | **Restaurant provenance**: source URL and check date per chain. Re-verify items | Menus change | Each chain lists its source page and date |
| P2 | Open Food Facts pack (ODbL, separate attribution, US + India, completeness filter), using the same pack loader | Indian packaged foods and products USDA lacks | Attribution shown in the app. ODbL applies to that pack only. Search stays fast with both packs |
| P2 | Vendor Ionic locally (all lazily loaded chunks precached) | Rare screens offline after an update | Every screen opens in airplane mode |
| P2 | Accessibility: allow zoom/Dynamic Type without breaking layout, VoiceOver labels, 44 pt targets | Brief §26 | Tested with iOS larger text |
| P2 | Merge-import option for backups, CSV export | Portability | |
| P2 | IndexedDB migration for logs, only when localStorage size is measured as a problem | Brief §41: migrate only with a measured need | Current backup size measured first |
| P3 | Reusable restaurant builder engine (generalize Chipotle) | Needs official per-component data first | |
| P3 | Delete `app.js` (unused v1) | Tidiness | |

## Measured baseline (2026-12-18, Node on the laptop; not iPhone numbers)
- Search: median 3 ms, p95 about 25 ms over 55 queries, across 5,874 foods.
- `foods-usda.js` 773 KB on disk (was 731 KB: +42 KB for the FDC id column and source note).
