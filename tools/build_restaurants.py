"""Build restaurants.js from the official restaurant nutrition files in tools/restaurants/<id>.json.

Usage:
  python -I tools/build_restaurants.py [out.js] [report.json]

Each file holds one chain's US menu copied from the chain's own published nutrition document (the source URL, the date
printed on it and the date it was checked are in the file). A value the chain does not publish is null and stays
missing in the app (never 0). A printed "<1" g counts as 0.5 g. Checks: unique item names per chain, numbers in range, calories present, and a 4/4/9
energy check that only warns (chains round their numbers, and drinks with alcohol sugar alcohols or fibre can differ).
"""
import json, os, re, sys, glob, hashlib

HERE = os.path.dirname(os.path.abspath(__file__))
TAGS = set('msdxtbc')


def lt1(it):  # labels print "<1" (less than 1 g): counted as 0.5 g, the midpoint
    for k in ('kcal', 'p', 'c', 'f'):
        if isinstance(it.get(k), str) and it[k].strip() in ('<1', '< 1'): it[k] = 0.5
    m = re.search(r'Published as (?:less than 1 g|<1 g) for: ([pcf, ]+)', it.get('note') or '')
    if m:
        for k in m.group(1).replace(' ', '').split(','):
            if it.get(k) is None: it[k] = 0.5
    return it


def num(v):
    return v is None or (isinstance(v, (int, float)) and 0 <= v <= 5000)


def main(out_js, out_rep):
    errors, warns, chains, rep = [], [], [], {}
    for path in sorted(glob.glob(os.path.join(HERE, 'restaurants', '*.json'))):
        d = json.load(open(path, encoding='utf-8'))
        cid = d['id']
        if os.path.basename(path) != cid + '.json': errors.append(f'{path}: id {cid} does not match the file name')
        src = d['source']
        for k in ('url', 'checked'):
            if not src.get(k): errors.append(f'{cid}: source.{k} missing')
        if d.get('market') != 'US': errors.append(f'{cid}: market must be US')
        names, items, dropped = set(), [], 0
        cnt = {}
        for it in d['items']: cnt[it['name'].strip().lower()] = cnt.get(it['name'].strip().lower(), 0) + 1
        for it in d['items']:  # one drink in two sizes: the size goes into the name
            if cnt[it['name'].strip().lower()] > 1 and it.get('serving'): it['name'] = f"{it['name'].strip()}, {it['serving']}"
        lt_null = bool(re.search(r'<1[^.]*stored as null', d.get('notes') or ''))  # the file says its nulls are "<1 g" values
        def fix(it):
            it = lt1(it)
            if lt_null:
                for k in ('p', 'c', 'f'):
                    if it.get(k) is None and it.get('kcal') is not None: it[k] = 0.5
            return it
        if b0 := d.get('builder'):
            for s0 in b0['steps']: s0['items'] = [fix(c) for c in s0['items']]
        for it in map(fix, d['items']):
            n = it['name'].strip()
            if n.lower() in names: warns.append(f'{cid}: duplicate item "{n}" dropped'); dropped += 1; continue
            if it.get('kcal') is None: warns.append(f'{cid}: "{n}" has no calories, dropped'); dropped += 1; continue
            if not all(num(it.get(k)) for k in ('kcal', 'p', 'c', 'f')): errors.append(f'{cid}: "{n}" has a value out of range'); continue
            tags = it.get('tags') or ''
            if tags and not set(tags) <= TAGS: errors.append(f'{cid}: "{n}" has unknown tags {tags}')
            if None not in (it.get('p'), it.get('c'), it.get('f')) and it['kcal'] >= 50:
                atw = it['p'] * 4 + it['c'] * 4 + it['f'] * 9
                if abs(atw - it['kcal']) / it['kcal'] > 0.25: warns.append(f'{cid}: "{n}" {it["kcal"]} kcal vs 4/4/9 {atw:.0f}')
            names.add(n.lower())
            items.append([n, it.get('cat') or '', it.get('serving') or '', it['kcal'], it.get('p'), it.get('c'), it.get('f'), tags])
        b = d.get('builder')
        steps = []
        if b:
            for s in b['steps']:
                if s['pick'] not in ('one', 'many'): errors.append(f'{cid}: builder step {s["name"]} pick must be one or many')
                comps = []
                for c in map(lt1, s['items']):
                    if c.get('kcal') is None or not all(num(c.get(k)) for k in ('kcal', 'p', 'c', 'f')): errors.append(f'{cid}: builder "{c["name"]}" bad values'); continue
                    if None not in (c.get('p'), c.get('c'), c.get('f')) and c['kcal'] >= 50:  # same 4/4/9 check as menu items
                        atw = c['p'] * 4 + c['c'] * 4 + c['f'] * 9
                        if abs(atw - c['kcal']) / c['kcal'] > 0.25: warns.append(f'{cid}: builder "{c["name"]}" {c["kcal"]} kcal vs 4/4/9 {atw:.0f}')
                    comps.append([c['name'], c.get('serving') or '', c['kcal'], c.get('p'), c.get('c'), c.get('f'), 1 if c.get('double') else 0])
                steps.append([s['name'], s['pick'], s.get('max') or 0, comps])
        chains.append({'id': cid, 'name': d['name'], 'market': 'US', 'src': {'url': src['url'], 'title': src.get('title') or '', 'published': src.get('published') or '', 'checked': src['checked']},
                       'notes': d.get('notes') or '', 'items': items, 'builder': {'name': b['name'], 'steps': steps} if b else None})
        rep[cid] = {'items': len(items), 'dropped': dropped, 'builder_components': sum(len(s[3]) for s in steps), 'missing_values': sum(1 for i in items for v in i[4:7] if v is None),
                    'source': src['url'], 'published': src.get('published'), 'checked': src['checked']}
    if errors: print('\n'.join('ERROR ' + e for e in errors)); sys.exit(1)
    body = json.dumps(chains, ensure_ascii=False, separators=(',', ':'))
    js = ('// GENERATED by tools/build_restaurants.py from tools/restaurants/*.json (each chain\'s official US nutrition document). Do not edit by hand.\n'
          '// item: [name, category, serving, kcal, protein, carbs, fat (null = not published), tags]; builder step: [name, "one"|"many", max (0 = any), [[name, serving, kcal, p, c, f, double allowed]]]\n'
          'window.REST_OFFICIAL = ' + body + ';\n')
    open(out_js, 'w', encoding='utf-8', newline='\n').write(js)
    json.dump({'chains': rep, 'items': sum(r['items'] for r in rep.values()), 'builder_components': sum(r['builder_components'] for r in rep.values()),
               'warnings': warns, 'sha256': hashlib.sha256(js.encode()).hexdigest()}, open(out_rep, 'w', encoding='utf-8', newline='\n'), indent=1, ensure_ascii=False)
    print(f'{len(chains)} chains, {sum(r["items"] for r in rep.values())} items, {sum(r["builder_components"] for r in rep.values())} builder components, {len(warns)} warnings -> {out_js} ({len(js.encode())} bytes)')


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0] if a else os.path.join(HERE, '..', 'restaurants.js'), a[1] if len(a) > 1 else os.path.join(HERE, 'reports', 'restaurants-build.json'))
