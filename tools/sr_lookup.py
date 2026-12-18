"""Find USDA SR Legacy foods by words, to write documented recipes.

Usage:
  python -I tools/sr_lookup.py <sr_legacy_json.zip> word [word ...]     every word must appear in the description
  python -I tools/sr_lookup.py <sr_legacy_json.zip> --id 170026 171330   look up ids

Prints: fdc id | description | kcal, protein, carbs, fat per 100 g | food group | household portions (grams).
The zip is "FoodData_Central_sr_legacy_food_json_2018-04.zip" from https://fdc.nal.usda.gov/download-datasets/ (CC0).
A pickle next to the zip caches the parsed data so repeated lookups are fast.
"""
import json, os, pickle, sys, zipfile

E, P, C, F = '208', '203', '205', '204'


def load(path):
    cache = path + '.lookup.pkl'
    if os.path.exists(cache) and os.path.getmtime(cache) >= os.path.getmtime(path):
        with open(cache, 'rb') as fh: return pickle.load(fh)
    z = zipfile.ZipFile(path)
    data = json.load(z.open(z.namelist()[0]))
    out = {}
    for f in data[next(iter(data))]:
        n = {x['nutrient']['number']: x.get('amount') for x in f.get('foodNutrients', []) if 'nutrient' in x}
        ps = []
        for p in f.get('foodPortions', []):
            g = p.get('gramWeight')
            d = ' '.join(str(x) for x in (p.get('amount') or '', p.get('modifier') or '', (p.get('measureUnit') or {}).get('name', '') if (p.get('measureUnit') or {}).get('name') != 'undetermined' else '') if x).strip()
            if g: ps.append((d, g))
        out[f['fdcId']] = (f['description'], n.get(E), n.get(P), n.get(C), n.get(F), (f.get('foodCategory') or {}).get('description', ''), ps)
    with open(cache, 'wb') as fh: pickle.dump(out, fh)
    return out


def show(i, v):
    d, k, p, c, f, grp, ps = v
    fmt = lambda x: '-' if x is None else f'{x:g}'
    print(f"{i} | {d} | {fmt(k)} kcal, P {fmt(p)}, C {fmt(c)}, F {fmt(f)} | {grp} | " + '; '.join(f'{a} = {g:g} g' for a, g in ps[:6]))


if __name__ == '__main__':
    a = sys.argv[1:]
    if len(a) < 2: print(__doc__); sys.exit(2)
    sr = load(a[0])
    if a[1] == '--id':
        for x in a[2:]:
            v = sr.get(int(x)); show(int(x), v) if v else print(x, 'not found')
    else:
        words = [w.lower() for w in a[1:]]
        hits = [(i, v) for i, v in sr.items() if all(w in v[0].lower() for w in words)]
        for i, v in sorted(hits, key=lambda t: len(t[1][0]))[:40]: show(i, v)
        if len(hits) > 40: print(f'... {len(hits) - 40} more; add a word to narrow')
