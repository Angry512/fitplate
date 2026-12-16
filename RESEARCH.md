# Market research (Dec 2026)

## What exists
| App | What it does | Gap for this user |
|---|---|---|
| **MenuFit** (Kosco Digital) | Picks restaurant orders that fit your goal (cut/bulk, weight, activity). | Core features are paywalled (about $10-48 tiers). **No food log**, so it can't account for what you already ate today. |
| **Cal AI** | Photo → calories using vision AI + portion estimate. | Subscription. Independent and NIH-linked 2026 testing found photo apps **underestimate by about a third**. Hidden oil and portion size are the weak points. |
| **HealthifyMe Snap** | Photo recognition trained on Indian food. | Company-claimed 60-75% recognition. Portion estimation is still weak. Paid. |
| **MacroFactor** | Adaptive TDEE from logged intake + weight trend. | Paid. No Indian-specific database. |

## Free data sources
- **Indian dishes**: IFCT 2017 (ICMR-NIN) covers about 528 raw ingredients but **no cooked dishes**. The open **Indian Nutrient Databank (INDB)** adds about 1,014 recipes. Values here are typical home-recipe numbers in household units, in that style.
- **Packaged food**: Open Food Facts. A free, keyless barcode API: `GET /api/v2/product/<code>.json`, and you check `status`, not the HTTP code.
- **Restaurant menus**: there's no free official API (third-party APIs are trials or scrapers). The data is curated from the chains' own published nutrition pages into `data.js`.
- **Vision AI**: the Gemini API has a free tier (no card). Daily caps vary by project and change often (reports range from about 20 to 1,500/day), so you check AI Studio. The image-generation free tier was cut, but that doesn't affect image *input*.

## Phone platform facts
- iPhone Safari still has **no BarcodeDetector**, so the app falls back to the ZXing library loaded on demand.
- `<input type="file" capture>` is the most reliable camera path in home-screen web apps on iOS and Android, so it's used here instead of live `getUserMedia`.
- iOS can clear storage for sites you rarely open. A home-screen install, `navigator.storage.persist()` and Export backup reduce the risk.

## Design decisions that came from this
1. **Log + recommend in one app.** That's MenuFit's missing piece: Eat out uses the calories you have left today.
2. **Indian home food first.** Household units (roti, katori), plate dishes, and an **oil/ghee adjuster**, because hidden fat is the #1 error source.
3. **AI as an assistant, not an oracle.** The AI prompt tells it to correct the known ~30% underestimate, and every AI item gets a portion multiplier before logging.
4. **Offline-first, free forever.** No backend and no paid API. The AI key is optional and owned by the user.
5. **Adaptive TDEE.** Formulas are off by ±10-15% for individuals. Your own weight trend fixes that after about 2-3 weeks.

## Sources
- MenuFit pricing/review: https://nutriscan.app/blog/posts/is-menufit-free-pricing-trial-refund-b1b6450e59 , https://apps.apple.com/us/app/6746144481
- Photo-app accuracy: https://www.healio.com/news/primary-care/20260804/ai-photobased-calorietracking-tools-underestimate-them-by-33 , https://www.medicinenet.com/how_accurate_are_photo_based_calorie_apps/news.htm
- HealthifyMe Snap: https://techcrunch.com/2023/09/21/khosla-backed-healthifyme-introduces-ai-powered-image-recognition-for-indian-food
- IFCT/INDB: https://pmc.ncbi.nlm.nih.gov/articles/PMC11277795 , https://www.fao.org/food-composition/tables-and-databases/detail/(country--date)-title-9/en
- MacroFactor algorithm: https://macrofactor.com/macrofactors-algorithms-and-core-philosophy/
- Gemini free tier: https://ai.google.dev/gemini-api/docs/rate-limits
- iOS PWA / barcode: https://firt.dev/notes/pwa-ios/ , https://progressier.com/pwa-capabilities/qr-code-and-barcode-reader
- Open Food Facts API: https://dev.to/0012303/8-free-food-nutrition-apis-no-key-tested-2026-3doh

## v2 update (2026-12-15): keyless AI and app feel
**Constraint from the user:** no API keys of any kind.
- **Google Antigravity** is a free agent-first IDE for individuals, so it's a good tool for *developing* FitPlate. It doesn't give an app a free model endpoint to call. Calling Gemini from an app still needs a Gemini API key.
- **Puter.js** ("user pays" AI) needs no developer key, but every user must sign in to a Puter account, and its usage caps aren't published. It would break the "no accounts" rule.
- **On-device vision** (CLIP-style models in the browser via transformers.js) is free and private. It's a roughly 100 MB download, though, and it can only guess *which dish*, not the portion or the oil, and those are where calorie error comes from.
- **Decision:** remove photo AI. Make typed and tapped logging fast instead: an offline natural-language matcher tuned for Indian meals, recents, saved meals, copy yesterday, and an oil adjuster.

**App feel:** v1 was a styled web page. v2 uses the Ionic Framework (free, MIT) components in iOS mode: native tab bar, stack navigation with swipe-back, sheet modals with breakpoints, swipe-to-delete lists, action sheets and alerts. Zoom gestures are disabled and inputs are 16 px so iOS doesn't auto-zoom.

**Lift tracking reference points** (Strong, Hevy): a Previous column, rest timer, routines, PRs, and e1RM charts. On a cut, the useful extras are *strength retained since the cut started* and weekly *sets per muscle* (about 10-20 hard sets).
