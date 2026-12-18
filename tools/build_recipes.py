"""Build foods-recipes.js from documented recipes and USDA SR Legacy ingredient data.

Usage:
  python -I tools/build_recipes.py <FoodData_Central_sr_legacy_food_json_2018-04.zip> [recipes.json[,more.json...]] [out.js] [report.json]

With no recipe file given it reads tools/recipes/regional.json, then every tools/recipes/batch_*.json in name order,
then tools/recipes/replacements.json. A recipe may say "replaces": an older undocumented FitPlate dish (data.js)
it rebuilds; the app then serves the documented values under the old dish's id, so diary history, favorites and
saved meals keep working. replacements.json points other old dishes at a documented recipe or at an SR Legacy
food ("sr:<fdc id>").

Download the SR Legacy JSON zip (about 13 MB, CC0 public domain) from https://fdc.nal.usda.gov/download-datasets/.
Each recipe lists raw ingredient grams for the whole pot and the cooked weight of the finished pot. Values per 100 g
of the cooked dish = sum of ingredient nutrients / cooked weight * 100. Nutrient losses during cooking are not modelled
(calories, protein, carbs and fat change little; water is what changes, and the cooked weight accounts for it).

Checks (the build fails on any of them):
  - every fdc id exists in SR Legacy and its description matches the one written in the recipe (catches typos)
  - every ingredient has kcal, protein, carbs and fat in SR Legacy (missing is never treated as 0)
  - the cooked weight is between 50% and 110% of the raw total (including water)
  - kcal per 100 g agrees with 4/4/9 Atwater factors within 15%
  - names are unique, portions are positive
  - an old dish is replaced at most once, and every replacement target exists
"""
import json, sys, zipfile, os, hashlib

E, P, C, F = '208', '203', '205', '204'  # SR Legacy nutrient numbers: energy kcal, protein, carbohydrate (by difference), total fat


def load_sr(path):
    z = zipfile.ZipFile(path)
    data = json.load(z.open(z.namelist()[0]))
    foods = data[next(iter(data))]
    out = {}
    for f in foods:
        n = {x['nutrient']['number']: x.get('amount') for x in f.get('foodNutrients', []) if 'nutrient' in x}
        out[f['fdcId']] = (f['description'], n.get(E), n.get(P), n.get(C), n.get(F))
    return out


def r1(x):
    return round(x + 1e-9, 1)


def build(sr_path, rec_path, out_path, report_path):
    sr = load_sr(sr_path)
    paths = rec_path.split(',') if isinstance(rec_path, str) else rec_path
    specs = [json.load(open(p, encoding='utf-8')) for p in paths if not p.endswith('replacements.json')]
    spec = specs[0]
    recipes = [r for sp in specs for r in sp['recipes']]
    errors, rows, report = [], [], []
    names, replaced = set(), {}
    for r in recipes:
        nm = r['name']
        if nm.lower() in names: errors.append(f'{nm}: duplicate name')
        names.add(nm.lower())
        tot, raw = [0.0, 0.0, 0.0, 0.0], 0.0
        ing = []
        for it in r['ing']:
            label, g, fdc, desc = it[0], it[1], it[2], it[3]
            raw += g
            if fdc is None:
                if label.lower().split(' ')[0] != 'water': errors.append(f'{nm}: {label} has no USDA id (only water may)')
                ing.append([label, g, 0])
                continue
            s = sr.get(fdc)
            if not s: errors.append(f'{nm}: fdc {fdc} not found in SR Legacy'); continue
            if s[0] != desc: errors.append(f'{nm}: fdc {fdc} is "{s[0]}", recipe says "{desc}"')
            if any(v is None for v in s[1:]): errors.append(f'{nm}: fdc {fdc} is missing a macro in SR Legacy'); continue
            for i in range(4): tot[i] += s[1 + i] * g / 100
            ing.append([label, g, fdc])
        y = r['yield']
        if not (0.5 * raw <= y <= 1.1 * raw): errors.append(f'{nm}: cooked weight {y} g is outside 50-110% of the raw {raw:.0f} g')
        per = [v / y * 100 for v in tot]
        atw = per[1] * 4 + per[2] * 4 + per[3] * 9
        if per[0] and abs(atw - per[0]) / per[0] > 0.15: errors.append(f'{nm}: kcal {per[0]:.0f} vs 4/4/9 estimate {atw:.0f}')
        if not r['portions'] or any(g <= 0 for _, g in r['portions']): errors.append(f'{nm}: bad portions')
        portions = '|'.join(f'{d}~{g}' for d, g in r['portions'])
        rp = r.get('replaces') or []
        rp = [rp] if isinstance(rp, str) else rp
        for o in rp:
            if o in replaced: errors.append(f'{nm}: old dish "{o}" is already replaced by {replaced[o]}')
            replaced[o] = nm
        rows.append([nm, r1(per[0]), r1(per[1]), r1(per[2]), r1(per[3]), r['cat'], portions, r['al'], y, r['notes'], ing] + ([rp] if rp else []))
        first = r['portions'][0]
        report.append({'name': nm, 'raw_g': raw, 'yield_g': y, 'per100': [r1(v) for v in per],
                       'first_portion': [first[0], first[1], [r1(v * first[1] / 100) for v in per]]})
    pantry = []
    for it in spec.get('ingredients', []):
        nm, fdc, desc, portions, al = it[:5]
        note = it[5] if len(it) > 5 else ''
        s = sr.get(fdc)
        if not s: errors.append(f'ingredient {nm}: fdc {fdc} not found'); continue
        if s[0] != desc: errors.append(f'ingredient {nm}: fdc {fdc} is "{s[0]}", file says "{desc}"')
        if any(v is None for v in s[1:]): errors.append(f'ingredient {nm}: missing a macro'); continue
        if nm.lower() in names: errors.append(f'ingredient {nm}: duplicate name')
        names.add(nm.lower())
        pantry.append([nm, r1(s[1]), r1(s[2]), r1(s[3]), r1(s[4]), '|'.join(f'{d}~{g}' for d, g in portions), al, fdc, note])
    pointers = {}
    for p in paths:
        if not p.endswith('replacements.json'): continue
        for o, tgt in json.load(open(p, encoding='utf-8'))['point'].items():
            if o in replaced or o in pointers: errors.append(f'replacements: old dish "{o}" is already replaced')
            if tgt.startswith('sr:'):
                if int(tgt[3:]) not in sr: errors.append(f'replacements: {tgt} not in SR Legacy')
            elif tgt.lower() not in names: errors.append(f'replacements: "{o}" points at unknown recipe "{tgt}"')
            pointers[o] = tgt
    if errors:
        print('\n'.join('ERROR ' + e for e in errors)); sys.exit(1)
    src = ('Documented home-style recipes calculated from USDA FoodData Central SR Legacy (April 2018, CC0 public domain) '
           'ingredient data. Values are per 100 g of the cooked dish. See tools/recipes/regional.json.')
    body = json.dumps({'source': src, 'version': spec['version'], 'checked': spec['checked'], 'rows': rows, 'ingredients': pantry, 'point': pointers}, ensure_ascii=False, separators=(',', ':'))
    js = ('// GENERATED by tools/build_recipes.py from tools/recipes/*.json. Do not edit by hand.\n'
          '// Row: [name, kcal, protein, carbs, fat (per 100 g cooked), category, portions, aliases, cooked yield g, notes, [[ingredient, raw g, fdc id]], [old dishes it replaces]?]\n'
          '// point: older dish name -> documented recipe name or "sr:<fdc id>"\n'
          '// ingredients: [name, kcal, protein, carbs, fat (per 100 g raw), portions, aliases, fdc id, note]\n'
          'window.RECIPES_DOC = ' + body + ';\n')
    open(out_path, 'w', encoding='utf-8', newline='\n').write(js)
    if report_path:
        json.dump({'sr_legacy': os.path.basename(sr_path), 'recipes': len(rows), 'ingredients': len(pantry), 'replaced': len(replaced), 'pointed': len(pointers), 'sha256': hashlib.sha256(js.encode()).hexdigest(), 'dishes': report},
                  open(report_path, 'w', encoding='utf-8', newline='\n'), indent=1, ensure_ascii=False)
    print(f'{len(rows)} recipes, {len(pantry)} ingredients -> {out_path} ({len(js.encode())} bytes)')


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: print(__doc__); sys.exit(2)
    here = os.path.dirname(os.path.abspath(__file__))
    rd = os.path.join(here, 'recipes')
    default = [os.path.join(rd, 'regional.json')] + sorted(os.path.join(rd, f) for f in os.listdir(rd) if f.startswith('batch_') and f.endswith('.json'))
    if os.path.exists(os.path.join(rd, 'replacements.json')): default.append(os.path.join(rd, 'replacements.json'))
    build(a[0], a[1] if len(a) > 1 else default,
          a[2] if len(a) > 2 else os.path.join(here, '..', 'foods-recipes.js'),
          a[3] if len(a) > 3 else os.path.join(here, 'reports', 'recipes-build.json'))
