"""Convert USDA FNDDS 2021-2023 (FoodData Central "Survey Foods", public domain / CC0) into foods-usda.js for FitPlate.

Usage:
  python -I tools/build_usda.py <FoodData_Central_survey_food_json_*.zip | surveyDownload.json | extracted FNDDS csv dir> foods-usda.js [report.json]

The JSON download (about 4 MB zipped) is preferred over the CSV bundle (about 200 MB zipped).

Output row: [name, kcal/100g, protein, carbs, fat, category index, "portion~grams|...", default portion index, fdcId]
  - kcal is rounded to 1 kcal and macros to 0.1 g per 100 g (well below label precision); the app scales these by portion.
  - A missing macro is written as null, never 0. A food with no energy value is skipped and listed in the report.
  - fdcId is the USDA FoodData Central id, kept for provenance and future updates. App ids stay 'us-' + slug(name),
    so existing logs, recents and saved meals keep their links.
  - Two USDA foods whose cleaned names collide keep only the first; the report lists every collision and how much
    the dropped food's nutrition differs, so a real distinction is never silently merged.
"""
import csv, json, re, sys, zipfile, io
from collections import defaultdict

src, out = sys.argv[1], sys.argv[2]
report_path = sys.argv[3] if len(sys.argv) > 3 else None
SKIP_CAT = re.compile(r'^(baby|infant|human milk)', re.I)
SKIP_NAME = re.compile(r'\b(infant|baby food|human milk)\b', re.I)
NUT = {'208': 'k', '203': 'p', '205': 'c', '204': 'f', '1008': 'k', '1003': 'p', '1005': 'c', '1004': 'f'}

def load_json(path):
    if path.lower().endswith('.zip'):
        z = zipfile.ZipFile(path); name = next(n for n in z.namelist() if n.lower().endswith('.json'))
        data = json.load(io.TextIOWrapper(z.open(name), encoding='utf-8'))
    else:
        data = json.load(open(path, encoding='utf-8'))
    foods = []
    for x in data['SurveyFoods']:
        cat = (x.get('wweiaFoodCategory') or {}).get('wweiaFoodCategoryDescription', '')
        nut = {}
        for n in x.get('foodNutrients', []):
            k = NUT.get(str(n['nutrient'].get('number', ''))) or NUT.get(str(n['nutrient'].get('id', '')))
            if k and n.get('amount') is not None: nut[k] = float(n['amount'])
        ports = [(int(p.get('sequenceNumber') or 99), p.get('portionDescription', '').strip(), float(p.get('gramWeight') or 0)) for p in x.get('foodPortions', [])]
        foods.append({'fdc': int(x['fdcId']), 'name': x['description'], 'cat': cat, **nut, 'ports': ports})
    return foods

def load_csv(d):
    rd = lambda n: csv.DictReader(open(f'{d}/{n}', encoding='utf-8'))
    cats = {r['wweia_food_category']: r['wweia_food_category_description'] for r in rd('wweia_food_category.csv')}
    foods = {}
    for r in rd('food.csv'): foods[r['fdc_id']] = {'fdc': int(r['fdc_id']), 'name': r['description'], 'cat': cats.get(r['food_category_id'], ''), 'ports': []}
    for r in rd('food_nutrient.csv'):
        k = NUT.get(r['nutrient_id'])
        if k and r['fdc_id'] in foods and r['amount'] != '': foods[r['fdc_id']][k] = float(r['amount'])
    for r in rd('food_portion.csv'):
        if r['fdc_id'] in foods: foods[r['fdc_id']]['ports'].append((int(r['seq_num'] or 99), r['portion_description'].strip(), float(r['gram_weight'] or 0)))
    return list(foods.values())

foods = load_csv(src) if not (src.lower().endswith('.zip') or src.lower().endswith('.json')) else load_json(src)

def clean(n):
    n = re.sub(r',\s*NFS\b', '', n)
    n = re.sub(r'\bNFS\b', '', n)
    n = re.sub(r'\bns as to\b', 'unspecified', n, flags=re.I)
    return re.sub(r'\s+', ' ', n).strip(' ,')

rep = {'source': src, 'input_foods': len(foods), 'skipped_infant': 0, 'skipped_no_energy': [], 'missing_macro': [], 'collisions': []}
cat_list, cat_idx, rows, seen = [], {}, [], {}
for f in foods:
    if SKIP_CAT.search(f['cat']) or SKIP_NAME.search(f['name']): rep['skipped_infant'] += 1; continue
    if 'k' not in f: rep['skipped_no_energy'].append([f['fdc'], f['name']]); continue
    name = clean(f['name'])
    key = name.lower()
    if key in seen:
        a = seen[key]; diff = max(abs(a.get(m, 0) - f.get(m, 0)) / max(abs(a.get(m, 0)), 1) for m in 'kpcf')
        rep['collisions'].append({'name': name, 'kept_fdc': a['fdc'], 'dropped_fdc': f['fdc'], 'dropped_name': f['name'], 'max_rel_diff': round(diff, 3),
                                  'kept': [a.get(m) for m in 'kpcf'], 'dropped': [f.get(m) for m in 'kpcf']})
        continue
    seen[key] = f
    miss = [m for m in 'pcf' if m not in f]
    if miss: rep['missing_macro'].append([f['fdc'], name, miss])
    pl, ds = [], set()
    # the 2024-10-31 JSON export attaches beverage portions ("1 fl oz (with ice)", 248 g) to every "as ingredient" food;
    # the CSV release has none for them, and they are meaningless for beef or broccoli, so they are dropped
    ports = [] if re.search(r'as ingredient', f['name'], re.I) else f['ports']
    for _, d, g in sorted(ports):
        if g <= 0: continue
        if d == 'Quantity not specified': d = 'typical serving'
        if d.lower() in ds: continue
        ds.add(d.lower()); pl.append((d, round(g, 1)))
    pl = pl[:7]
    dflt = next((i for i, (d, _) in enumerate(pl) if d == 'typical serving'), 0) if pl else -1
    c = f['cat'] or 'Other'
    if c not in cat_idx: cat_idx[c] = len(cat_list); cat_list.append(c)
    r1 = lambda m: round(f[m], 1) if m in f else None
    rows.append([name, round(f['k']), r1('p'), r1('c'), r1('f'), cat_idx[c], '|'.join(f'{d}~{g:g}' for d, g in pl), dflt, f['fdc']])

rows.sort(key=lambda r: r[0].lower())
js = ('/* Generic foods from USDA FoodData Central, FNDDS 2021-2023 (public domain, CC0; source: fdc.nal.usda.gov). '
      'Row: [name, kcal/100g, protein, carbs, fat (g/100g, null = not reported), category index, "portion~grams|...", default portion index, FDC id]. '
      'Built by tools/build_usda.py. */\n'
      'window.USDA={source:"USDA FoodData Central, FNDDS 2021-2023 (released 2024-10-31)",cats:' + json.dumps(cat_list, separators=(',', ':')) + ',rows:' + json.dumps(rows, separators=(',', ':'), ensure_ascii=False) + '};\n')
open(out, 'w', encoding='utf-8').write(js)
rep.update(output_rows=len(rows), categories=len(cat_list), kb=round(len(js.encode()) / 1024),
           collisions_over_10pct=sum(1 for c in rep['collisions'] if c['max_rel_diff'] > 0.10))
if report_path: json.dump(rep, open(report_path, 'w', encoding='utf-8'), indent=1)
print(len(rows), 'foods,', len(cat_list), 'categories,', rep['kb'], 'KB;', len(rep['skipped_no_energy']), 'without energy skipped;',
      len(rep['missing_macro']), 'with a missing macro;', len(rep['collisions']), 'name collisions (', rep['collisions_over_10pct'], 'differ >10%)')
