# Food data sources and licenses

Checked 2026-12-17/18. "Verified" means read on the source's own page on those dates. Anything not verified is marked.
Rule for this repo: only redistribute data whose license allows it, and keep each source attributable.

| Source | Used in FitPlate | License / terms | Can we ship it in the public repo? |
|---|---|---|---|
| **USDA FoodData Central, FNDDS 2021-2023** (Survey Foods, released 2024-10-31) | `foods-usda.js`: 5,285 foods, each row keeps its FDC id | Public domain, CC0 1.0. The FDC API guide states the data "are in the public domain". USDA asks users to cite FoodData Central. **Verified.** | Yes. Attribution is in the file header and on the portion sheet |
| USDA Foundation Foods (Oct 2026) | not yet | CC0, same as above. **Verified.** Download is 4.1 MB zipped CSV or 681 KB zipped JSON | Yes. Best source for raw-ingredient accuracy (next step) |
| USDA SR Legacy (Apr 2018, final) | not yet | CC0. **Verified.** 6.7 MB zipped CSV | Yes. Broad raw-ingredient coverage |
| USDA Branded Foods (Oct 2026) | not yet | CC0. **Verified.** 432 MB zipped CSV or 187 MB zipped JSON (3 GB unzipped) | Yes, but only a filtered extract (US grocery staples). Stream the zip and never unzip the whole file on the laptop |
| **Indian Nutrient Databank (INDB)**, anuvaad.org.in | **not used** | **No license found** on the databank or methodology pages. It holds 1,014 recipes, and its items draw on IFCT 2017 (528), IFCT 2004 (369), UK FCT (144) and USDA (54). The download is an Excel file (`Anuvaad_INDB_2024.11.xlsx`) | **No, until permission is given.** Ask the authors (contact on the methodology page). A possible alternative: a user-local import that never enters the repo |
| **Indian Food Composition Tables 2017** (ICMR-NIN) | **not used** | The site and book page say "All rights reserved". No reuse license found. **Verified (absence of license)** | **No.** Values can't be copied in bulk. Ask ICMR-NIN |
| **Open Food Facts** | not yet | Database ODbL, contents DbCL, images CC BY-SA. **Verified.** Asks for prominent attribution in the app. Full CSV dump is about 0.9 GB gzipped (9 GB unzipped); Parquet is on Hugging Face | Yes, as a **separate attributed pack** (ODbL share-alike applies to that pack, not to the rest of the app). Filter by country (US, India) and completeness. No barcode scanning (the user rejected it) |
| UK CoFID 2021 | not used | Open Government Licence v3.0. **Verified.** 4.4 MB XLSX | Yes. Low priority: little coverage beyond USDA for this user |
| US Dietary Guidelines 2020-2025, Tables A1-2 and A2-2 | teen calorie and protein references in `core.js` | US government publication (public domain). **Verified** by extracting the values from the official PDF | Yes (a small table of reference numbers with a citation) |
| Indian dishes in `data.js` (350) and raw ingredients (70) | yes | Written for this app as typical home-style values "in IFCT/INDB style". **Per-food sources were never recorded** | Kept, and now labelled in the app as "typical home-style estimate". They should be rebuilt as documented recipes from CC0 ingredient data (see BACKLOG) |
| Restaurant items in `data.js` (about 180) | yes | Compiled from the chains' published nutrition pages. Dates and URLs were not recorded per item | Kept, and labelled "published nutrition · portions vary". Needs per-chain source URLs and check dates |

## Notes
- A newer FNDDS than 2021-2023 was **not** listed on the FDC download page on 2026-12-17.
- `tools/build_usda.py` reads the 4 MB JSON zip, not the 200 MB CSV. The 2024-10-31 JSON adds beverage portions ("1 fl oz (with ice)") to every "as ingredient" food. The importer drops them, which matches the CSV release.
- The rebuild matched the previously shipped file in names, order and portions. 203 of 21,140 macro values differ by at most 0.1 g per 100 g (rounding). No USDA food has a missing macro, and 2 name collisions have identical nutrition. Full report: `tools/reports/usda-build.json`.
