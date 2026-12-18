"""Build foods-ingredients.js: raw and cooked ingredients from USDA SR Legacy (April 2018, CC0 public domain).

Usage:
  python -I tools/build_ingredients.py <FoodData_Central_sr_legacy_food_json_2018-04.zip> [out.js] [report.json]

Selection is by food group with filters that keep generic, recognizable ingredients and drop brand-name products,
baby foods, fast-food and restaurant items, regional subsistence foods, salted duplicates of unsalted forms and very
fine meat-cut variants. Every row keeps its FDC id and exact SR description. Values are per 100 g as published; a
missing nutrient stays missing (null), never 0. Portions are SR Legacy household measures with their gram weights.
Indian and other everyday names come from tools/ingredients/aliases.json.
"""
import json, os, re, sys, zipfile, hashlib, collections

E, P, C, F = '208', '203', '205', '204'
HERE = os.path.dirname(os.path.abspath(__file__))

FULL = {'Vegetables and Vegetable Products', 'Fruits and Fruit Juices', 'Legumes and Legume Products', 'Dairy and Egg Products',
        'Finfish and Shellfish Products', 'Nut and Seed Products', 'Fats and Oils', 'Spices and Herbs', 'Cereal Grains and Pasta'}
SKIP_ANY = re.compile(r"(?i)babyfood|infant|toddler|formula|restaurant|fast food|usda commodity|school lunch|military|industrial|"
                      r"alaska native|navajo|hopi|apache|shoshone|ojibwe|inupiat|yup'ik|eskimo|by-product|mechanically separated|"
                      r"\bwith salt\b|salt added|frozen dinner|denny's|applebee|imitation|meatless|nfs\b|not further specified")
BRAND = re.compile(r"\b[A-Z][A-Z'&.]{2,}\b")  # SR writes brand names in capitals (KELLOGG'S, GERBER)
OK_CAPS = {'USDA', 'NFS', 'II', 'III', 'UHT', 'DHA', 'EPA'}


def group_ok(d, grp):
    if grp in FULL: return True
    dl = d.lower()
    if grp == 'Poultry Products':
        return bool(re.search(r'broilers? or fryers|chicken, ground|turkey, (whole|ground|breast)|duck, domesticated', dl)) and 'giblets' not in dl and 'back,' not in dl
    if grp == 'Beef Products':
        return bool(re.search(r'ground|composite of trimmed retail cuts', dl)) or bool(
            re.search(r'tenderloin|top sirloin|rib eye|ribeye|brisket|flank|skirt steak|chuck|eye of round', dl) and 'separable lean only' in dl
            and 'trimmed to 0" fat' in dl and 'choice' in dl)
    if grp == 'Lamb, Veal, and Game Products':
        return bool(re.search(r'game meat, goat|lamb, ground|lamb, domestic, composite of trimmed retail cuts|lamb, domestic, leg, whole|lamb, domestic, shoulder, whole', dl)) and 'new zealand' not in dl and 'australian' not in dl
    if grp == 'Pork Products':
        return bool(re.search(r'pork, fresh, ground|pork, fresh, composite of trimmed retail cuts|pork, fresh, loin, tenderloin, separable lean only|pork, cured, bacon|pork, cured, ham, boneless, extra lean|pork, fresh, loin, center loin \(chops\), bone-in, separable lean only', dl))
    if grp == 'Baked Products':
        return bool(re.match(r'(bread, |tortillas|rolls, (dinner|hamburger)|english muffins|bagels|pita|crackers, (whole-wheat|saltines|standard snack)|croutons)', dl))
    if grp == 'Breakfast Cereals':
        return bool(re.search(r'oats|oatmeal|cream of wheat|farina|grits|muesli|granola, homemade', dl))
    if grp == 'Sweets':
        return bool(re.match(r'(sugars?, |honey|syrups?, (maple|corn|table)|molasses|jams and preserves|jellies|cocoa, dry powder|chocolate, dark|baking chocolate|candies, semisweet chocolate|candies, milk chocolate$|gelatin desserts, dry mix$)', dl))
    if grp == 'Beverages':
        return bool(re.search(r'coffee, brewed|tea, (black|green|herb).*brewed|coconut water|almond milk|rice milk|soy milk|water, (tap|bottled)|beverages, (cocoa|chocolate) .*mix', dl))
    if grp == 'Soups, Sauces, and Gravies':
        return bool(re.search(r'soy sauce|sauce, (tomato|pesto|hoisin|oyster|fish|ready-to-serve, pepper|salsa|worcestershire|teriyaki)|tomato sauce|salsa|gravy, (chicken|beef|brown).*canned|soup, (stock|broth)', dl))
    if grp == 'Sausages and Luncheon Meats':
        return bool(re.search(r'^(chicken|turkey) breast, (sliced|deli)|^ham, sliced', dl))
    if grp == 'Snacks':
        return bool(re.search(r'popcorn, air-popped|rice cakes, brown rice, plain|trail mix, regular$|pretzels, hard, plain', dl))
    return False


def brandish(d):
    return any(w not in OK_CAPS for w in BRAND.findall(d))


def main(src, out_js, out_rep):
    z = zipfile.ZipFile(src)
    data = json.load(z.open(z.namelist()[0]))
    foods = data[next(iter(data))]
    aliases = json.load(open(os.path.join(HERE, 'ingredients', 'aliases.json'), encoding='utf-8'))
    al_by_id = {int(k): v for k, v in aliases['by_fdc'].items()}
    old = aliases.get('old_ig', {})
    forced = set(al_by_id) | {v[0] for v in old.values()}
    rep = collections.Counter()
    descs = {f['description'] for f in foods}
    rows = []
    for f in foods:
        d, grp = f['description'], (f.get('foodCategory') or {}).get('description', '')
        if SKIP_ANY.search(d) and f['fdcId'] not in forced: rep['skip_kind'] += 1; continue
        if brandish(d) and f['fdcId'] not in forced: rep['skip_brand'] += 1; continue
        if not group_ok(d, grp) and f['fdcId'] not in forced: rep['skip_group'] += 1; continue
        n = {x['nutrient']['number']: x.get('amount') for x in f.get('foodNutrients', []) if 'nutrient' in x}
        k, p, c, fat = (n.get(x) for x in (E, P, C, F))
        if k is None: rep['skip_no_kcal'] += 1; continue
        ps = []
        for po in f.get('foodPortions', []):
            g = po.get('gramWeight'); mu = (po.get('measureUnit') or {}).get('name', '')
            if not g or g <= 0: continue
            lab = ' '.join(x for x in (f"{po.get('amount'):g}" if po.get('amount') else '', po.get('modifier') or '', mu if mu and mu != 'undetermined' else '') if x)
            lab = re.sub(r'\s+', ' ', lab).strip()
            if lab and len(ps) < 6 and all(lab != q[0] for q in ps): ps.append((lab[:40], round(g, 1)))
        r = lambda x: None if x is None else round(x + 1e-9, 2)
        rows.append([f['fdcId'], d, r(k), r(p), r(c), r(fat), grp, '|'.join(f'{a}~{g:g}' for a, g in ps), al_by_id.get(f['fdcId'], '')])
        rep['kept_' + grp] += 1
    missing_alias = [i for i in forced if i not in {x[0] for x in rows}]
    if missing_alias: print('ERROR alias ids not found or filtered:', missing_alias); sys.exit(1)
    rows.sort(key=lambda x: (x[6], x[1]))
    groups = sorted({x[6] for x in rows}); gi = {g: i for i, g in enumerate(groups)}
    out = [[x[0], x[1], *x[2:6], gi[x[6]], x[7], x[8]] for x in rows]
    body = json.dumps({'source': 'USDA FoodData Central SR Legacy (April 2018), CC0 1.0 public domain. Values per 100 g as published.',
                       'version': 'sr-legacy-2018-04', 'groups': groups, 'rows': out, 'old': old}, ensure_ascii=False, separators=(',', ':'))
    js = ('// GENERATED by tools/build_ingredients.py from USDA SR Legacy. Do not edit by hand.\n'
          '// Row: [fdc id, SR description, kcal, protein, carbs, fat (per 100 g; null = not in SR), group index, portions "label~grams|...", aliases]\n'
          'window.SR_INGREDIENTS = ' + body + ';\n')
    open(out_js, 'w', encoding='utf-8', newline='\n').write(js)
    json.dump({'source': os.path.basename(src), 'rows': len(out), 'counts': dict(rep), 'with_aliases': sum(1 for x in out if x[-1]),
               'missing_macro': sum(1 for x in out if None in x[2:6]), 'sha256': hashlib.sha256(js.encode()).hexdigest()},
              open(out_rep, 'w', encoding='utf-8', newline='\n'), indent=1)
    print(f'{len(out)} ingredients -> {out_js} ({len(js.encode())} bytes)')


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a: print(__doc__); sys.exit(2)
    main(a[0], a[1] if len(a) > 1 else os.path.join(HERE, '..', 'foods-ingredients.js'),
         a[2] if len(a) > 2 else os.path.join(HERE, 'reports', 'ingredients-build.json'))
