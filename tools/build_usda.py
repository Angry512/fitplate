"""Convert USDA FNDDS 2021-2023 (FoodData Central survey foods, public domain) into foods-usda.js for FitPlate.
Usage: python -I build_usda.py <extracted FNDDS csv dir> <output js path>"""
import csv, json, re, sys
from collections import defaultdict

src, out = sys.argv[1], sys.argv[2]
rd = lambda n: csv.DictReader(open(f'{src}/{n}', encoding='utf-8'))

cats = {r['wweia_food_category']: r['wweia_food_category_description'] for r in rd('wweia_food_category.csv')}
SKIP_CAT = re.compile(r'^(baby|infant|human milk)', re.I)
foods = {}
for r in rd('food.csv'):
    c = cats.get(r['food_category_id'], '')
    if SKIP_CAT.search(c) or re.search(r'\b(infant|baby food|human milk)\b', r['description'], re.I):
        continue
    foods[r['fdc_id']] = {'name': r['description'], 'cat': c}

NUT = {'1008': 'k', '1003': 'p', '1005': 'c', '1004': 'f', '208': 'k', '203': 'p', '205': 'c', '204': 'f'}
for r in rd('food_nutrient.csv'):
    k = NUT.get(r['nutrient_id'])
    if k and r['fdc_id'] in foods:
        foods[r['fdc_id']][k] = float(r['amount'] or 0)

portions = defaultdict(list)
for r in rd('food_portion.csv'):
    if r['fdc_id'] not in foods: continue
    g = float(r['gram_weight'] or 0)
    if g <= 0: continue
    d = r['portion_description'].strip()
    if d == 'Quantity not specified': d = 'typical serving'
    portions[r['fdc_id']].append((int(r['seq_num'] or 99), d, g))

def clean(n):
    n = re.sub(r',\s*NFS\b', '', n)
    n = re.sub(r'\bNFS\b', '', n)
    n = re.sub(r'\bns as to\b', 'unspecified', n, flags=re.I)
    return re.sub(r'\s+', ' ', n).strip(' ,')

cat_list, cat_idx, rows, seen = [], {}, [], set()
for fid, f in foods.items():
    if 'k' not in f: continue
    name = clean(f['name'])
    if name.lower() in seen: continue
    seen.add(name.lower())
    ps = sorted(portions[fid])
    # de-duplicate descriptions, keep the first 7
    pl, ds = [], set()
    for _, d, g in ps:
        if d.lower() in ds: continue
        ds.add(d.lower()); pl.append((d, round(g, 1)))
    pl = pl[:7]
    # default unit: the typical serving if present, otherwise the first listed portion, otherwise 100 g
    dflt = next((i for i, (d, _) in enumerate(pl) if d == 'typical serving'), 0) if pl else -1
    c = f['cat'] or 'Other'
    if c not in cat_idx: cat_idx[c] = len(cat_list); cat_list.append(c)
    rows.append([name, round(f['k']), round(f.get('p', 0), 1), round(f.get('c', 0), 1), round(f.get('f', 0), 1), cat_idx[c],
                 '|'.join(f'{d}~{g:g}' for d, g in pl), dflt])

rows.sort(key=lambda r: r[0].lower())
js = ('/* Generic foods from USDA FoodData Central, FNDDS 2021-2023 (public domain, CC0). '
      'Row: [name, kcal/100g, protein, carbs, fat, category index, "portion~grams|...", default portion index]. '
      'Built by tools/build_usda.py. */\n'
      'window.USDA={cats:' + json.dumps(cat_list, separators=(',', ':')) + ',rows:' + json.dumps(rows, separators=(',', ':'), ensure_ascii=False) + '};\n')
open(out, 'w', encoding='utf-8').write(js)
print(len(rows), 'foods,', len(cat_list), 'categories,', round(len(js.encode()) / 1024), 'KB')
