"""Build the optional US packaged-food pack (packs/us-brands.json) from USDA FoodData Central Branded Foods.

Usage:
  python -I tools/build_brands.py [config.json] [--zip <url or local path>] [--out <folder, default packs/>] [--cache <file.json.gz>]

--cache: after streaming, the matched products (with descriptions and nutrients) are saved to this file; if the file
already exists it is read instead of streaming. Narrowing the categories, brands or caps in the config can then be
rebuilt in seconds. Widening them needs a fresh stream (delete the cache).

The Branded Foods CSV zip is about 450 MB. By default it is read over HTTP range requests, one CSV at a time,
without saving the archive (about 410 MB is transferred). A local copy of the zip can be given with --zip.
Data: USDA FoodData Central, CC0 1.0 public domain. The values are what manufacturers submitted from their labels.

Steps: select products by category and brand (tools/packs/us-brands.config.json) -> newest record per barcode ->
descriptions from food.csv -> kcal/protein/carbs/fat from food_nutrient.csv -> checks -> merge identical products
(same brand, name and nutrition in several package sizes) -> pack + packs/manifest.json + tools/reports/us-brands-build.json.

Checks: kcal is required (no kcal -> skipped); a missing protein/carbs/fat stays null, never 0; values must be within
0-100 g and 0-900 kcal per 100 g; kcal must agree with 4/4/9 within 25% or 20 kcal (labels round, and fibre and sugar
alcohols count less). Rejected rows are counted in the report.
"""
import gzip, csv, io, json, re, sys, os, time, hashlib, zipfile, urllib.request, collections, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
KCAL, PROT, CARB, FAT = '1008', '1003', '1005', '1004'


class HttpFile(io.RawIOBase):
    """Seekable read-only file over HTTP Range requests (only the current block is held in memory)."""
    def __init__(self, url, block=8 << 20):
        self.url, self.block, self.pos, self.buf_start, self.buf, self.fetched = url, block, 0, -1, b'', 0
        self.size = int(urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=60).headers['Content-Length'])
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos
    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else self.pos + off if whence == 1 else self.size + off
        return self.pos
    def _fill(self, start):
        end = min(self.size, start + self.block) - 1
        for attempt in range(12):  # a dropped connection or DNS hiccup: wait and retry (up to ~17 minutes in all)
            try:
                buf = urllib.request.urlopen(urllib.request.Request(self.url, headers={'Range': f'bytes={start}-{end}'}), timeout=180).read()
                if len(buf) != end - start + 1: raise IOError(f'short read {len(buf)} of {end - start + 1}')
                self.buf = buf
                break
            except Exception as e:
                if attempt == 11: raise
                wait = min(180, 5 * 2 ** attempt)
                print(f'network problem at byte {start} ({e}); retrying in {wait}s', file=sys.stderr, flush=True)
                time.sleep(wait)
        self.buf_start = start; self.fetched += len(self.buf)
    def readinto(self, b):
        if self.pos >= self.size: return 0
        if not (self.buf_start <= self.pos < self.buf_start + len(self.buf)): self._fill(self.pos)
        o = self.pos - self.buf_start; n = min(len(b), len(self.buf) - o)
        b[:n] = self.buf[o:o + n]; self.pos += n
        return n


def open_zip(src):
    if re.match(r'https?://', src):
        f = HttpFile(src)
        return zipfile.ZipFile(io.BufferedReader(f, buffer_size=1 << 20)), f
    return zipfile.ZipFile(src), None


def rows(z, name):
    member = [n for n in z.namelist() if n.endswith('/' + name) or n == name][0]
    csv.field_size_limit(1 << 30)
    r = csv.reader(io.TextIOWrapper(z.open(member), encoding='utf-8', errors='replace', newline=''))
    hdr = next(r)
    return {h: i for i, h in enumerate(hdr)}, r


def norm(s):
    s = s.upper().replace("'", '').replace('’', '')
    s = re.sub(r'[^A-Z0-9]+', ' ', s.encode('ascii', 'ignore').decode())
    return ' '.join(s.split())


SMALL = {'and', 'or', 'of', 'with', 'in', 'a', 'the', 'for', 'to', 'on', 'oz', 'fl', 'g', 'ml', 'lb'}
KEEP_UPPER = {'BBQ', 'USA', 'PB', 'PB2', 'XL', 'IPA', 'II', 'III', 'MTR', 'KIND', 'RXBAR', 'TV', 'B12', 'C4', 'G2', 'V8', 'GF'}


def tidy(s):
    """Branded descriptions are often all caps: 'GREEK NONFAT YOGURT, VANILLA' -> 'Greek nonfat yogurt, vanilla'."""
    s = ' '.join((s or '').split()).strip(' ,')
    if not s: return s
    letters = [c for c in s if c.isalpha()]
    if letters and sum(c.isupper() for c in letters) / len(letters) > 0.6:
        words = []
        for i, w in enumerate(s.lower().split(' ')):
            core = re.sub(r'[^A-Za-z0-9]', '', w).upper()
            if core in KEEP_UPPER: w = w.upper()
            elif i == 0: w = w[:1].upper() + w[1:]
            words.append(w)
        s = ' '.join(words)
    return s


CORP = re.compile(r"(?i)[\s,]+(inc\.?|incorporated|llc|l\.l\.c\.|ltd\.?|pvt\.?|co\.?|company|corporation|corp\.?|sales|brand owner|multiple brands|international|usa|u\.s\.a\.|us)$")
SIZE = re.compile(r"(?i)[\s,\-]*\(?\b(\d+(\.\d+)?\s*(x|-)\s*)?\d+(\.\d+)?\s*-?\s*(fl\.?\s*oz|fluid\s+ounces?|oz|ounces?|lbs?|pounds?|kg|g|grams?|ml|l|liters?|ct|count|pk|pack|pc|pcs|z)\b(?!\s*(of\s+)?(protein|fib|sugar|carb|net|fat|whole grain))(?!-)(?!\s*%).*$")


JUNK_TAIL = re.compile(r"[\s,]*(\d*x\d+(\.\d+)?|\d+\s*/|-\s*\d+)\s*$")  # "gluten free1x3.500", "Ocean spray 8/", "Ct - 4"
DRINK_CATS = {'Soda', 'Fruit & Vegetable Juice, Nectars & Fruit Drinks', 'Iced & Bottle Tea', 'Other Drinks', 'Sport Drinks', 'Coffee',
              'Non Alcoholic Beverages  Ready to Drink', 'Non Alcoholic Beverages - Ready to Drink', 'Energy, Protein & Muscle Recovery Drinks'}
NOT_RTD = re.compile(r"(?i)concentrat|\bmix\b|creamer|syrup|\bpods?\b|\bshot\b|powder|enhancer|frozen|shake|smoothie|protein|nectar|carb energy")
THIN_DRINK = re.compile(r"(?i)\b(tea|water|black coffee|cold brew|diet|zero|unsweetened|seltzer|sparkling)\b")


def implausible_drink(cat, name, k, ml):
    """Ready-to-drink values about 10x too high are usually a per-serving number entered as per 100 ml (sweet tea at 280 kcal/100 ml)."""
    if not ml or cat not in DRINK_CATS or NOT_RTD.search(name): return False
    return k > 110 or (k > 60 and bool(THIN_DRINK.search(name)))


def fit_label(label, ss, unit):
    """At most 40 characters, never cut inside the grams: '1 cup prepared with milk and butter (187 g)'."""
    if len(label) <= 40: return label
    tail = f" ({ss:g} {unit})" if ss else ''
    head = re.sub(r'\s*\([^)]*\)?\s*$', '', label) if tail else label
    head = head[:40 - len(tail)].rsplit(' ', 1)[0].rstrip(' ,(-') if len(head) > 40 - len(tail) else head
    return (head + tail) if head else tail.strip()


def display_brand(raw, key, cfg):
    """The brand as shown: a configured name for the matched key, else the label's brand without company suffixes."""
    d = cfg.get('display', {})
    if key in d: return d[key]
    s = brand_title(raw).replace('\ufffd', '')
    s = re.sub(r'\s+-\s+', '-', s).strip(' .:;,')  # "Cold - Brew", "Utz.", ":ratio"
    while True:
        t = CORP.sub('', s).strip(' ,.')
        if t == s or not t: break
        s = t
    return s


def clean_name(name, brand, raw):
    """'KIRKLAND SIGNATURE, CHOCOLATE CHUNK COOKIES, 32 OZ' -> 'Chocolate chunk cookies'. The brand is shown beside the name."""
    name = re.sub(r"(\w)- (?=[A-Za-z])", r"\1-", name)  # "Non- Fat" -> "Non-Fat"
    for b in sorted({brand, raw} - {''}, key=len, reverse=True):
        nb = norm(b)
        if not nb or not norm(name).startswith(nb + ' '): continue
        if ',' in name[:len(b) + 3]: rest = name.split(',', 1)[1]  # "Brand, rest": the label put its brand first
        else:  # "Great Value Fat Free Evaporated Milk": drop as many words as the brand has
            ws = name.split(); i = 0
            while i < len(ws) and norm(' '.join(ws[:i + 1])) != nb and len(norm(' '.join(ws[:i + 1]))) < len(nb): i += 1
            rest = ' '.join(ws[i + 1:]) if norm(' '.join(ws[:i + 1])) == nb else ''
        rest = rest.strip(' ,-')
        if sum(c.isalpha() for c in rest) >= 3: name = rest[:1].upper() + rest[1:]
        break
    m = SIZE.search(name)
    if m and m.start() >= 6 and len(name[:m.start()].split()) >= 2: name = name[:m.start()].strip(' ,-(')  # package sizes don't belong in the name
    j = JUNK_TAIL.search(name)
    if j and j.start() >= 3: name = name[:j.start()].strip(' ,-(')
    ws = name.split()
    if len(ws) >= 3 and sum(w[:1].isupper() for w in ws if w[:1].isalpha()) >= 0.7 * sum(1 for w in ws if w[:1].isalpha()):  # Title Case -> Sentence case
        name = ' '.join(w if k == 0 or (w.isupper() and len(re.sub(r'[^A-Z]', '', w)) <= 4 and len(w) > 1) else w.lower() for k, w in enumerate(ws))
    parts = [x.strip() for x in name.split(',')]
    out = []
    for x in parts:  # "bar, dark chocolate mint, dark chocolate mint" -> once
        if x and not (out and x.lower() == out[-1].lower()) and not (len(out) > 1 and x.lower() in (y.lower() for y in out[1:])): out.append(x)
    if len(out) > 1 and out[-1].lower() in ', '.join(out[:-1]).lower(): out.pop()  # "Coconut bar, coconut": the flavor is already in the name
    name = ', '.join(out)
    if len(name) > 90: name = name[:91].rsplit(' ', 1)[0].rstrip(' ,-(&')  # at a word boundary
    name = name.rstrip(' .,;:-')
    if re.search(r'(?i)\btest\b', name) or sum(c.isalpha() for c in name) < 3: return ''  # "Test flavor: 855"
    return name


def brand_title(s):
    s = ' '.join((s or '').split())
    if s.isupper() or s.islower():
        s = ' '.join(w.upper() if norm(w) in KEEP_UPPER else w.capitalize() for w in s.lower().split(' '))
        s = re.sub(r"'S\b", "'s", s)
        s = re.sub(r'([&-])([a-z])', lambda m: m.group(1) + m.group(2).upper(), s)
    return s[:40]


def num(x):
    try:
        v = float(x)
        return v if v == v else None
    except (TypeError, ValueError):
        return None


def r1(x):
    return None if x is None else round(x + 1e-9, 1)


def main():
    a = sys.argv[1:]
    cfg_path = a[0] if a and not a[0].startswith('--') else os.path.join(HERE, 'packs', 'us-brands.config.json')
    with open(cfg_path, encoding='utf-8') as fh: cfg = json.load(fh)
    src = a[a.index('--zip') + 1] if '--zip' in a else cfg['source_zip']
    out = a[a.index('--out') + 1] if '--out' in a else os.path.join(ROOT, 'packs')  # folder: <id>.<sha12>.json + manifest.json
    cats = set(cfg['categories']); skip = set(cfg['skip_categories_for_any_brand'])
    keys = {}  # normalized brand key -> group
    for g, lst in cfg['brands'].items():
        for k in lst: keys[norm(k)] = g
    exact = {norm(k) for k in cfg.get('exact_only', [])}
    multi = sorted((k for k in keys if (' ' in k or len(k) >= 7) and k not in exact), key=len, reverse=True)

    def group_of(name):
        n = norm(name)
        if not n: return None, n
        if n in keys: return keys[n], n
        for k in multi:  # "KIRKLAND SIGNATURE ORGANIC" -> Kirkland; short or ambiguous keys ("ONE", "SIMPLY", "MISSION") must match exactly
            if n.startswith(k + ' '): return keys[k], k
        return None, n

    hints = {norm(k): [norm(x) for x in v] for k, v in cfg.get('owner_hint', {}).items()}

    def match_row(brand, owner):  # -> (group, matched key). The brand name decides; the company name only when no brand name was given
        g, key = group_of(brand) if brand.strip() else group_of(owner)
        if g and key in hints and brand.strip() and owner.strip():  # a common word used as a brand by several companies: check the company
            o = norm(owner)
            if o != norm(brand) and not any(h in o for h in hints[key]): return None, key
        return g, key

    def group_of_row(brand, owner):
        return match_row(brand, owner)[0]

    cache = a[a.index('--cache') + 1] if '--cache' in a else None
    hf = None
    if cache and os.path.exists(cache):
        with gzip.open(cache, 'rt', encoding='utf-8') as fh: cached = json.load(fh)
        best, rep = cached['best'], collections.Counter(cached['counts'])
        print('read', len(best), 'matched products from cache', cache, file=sys.stderr)
    else:
        best, rep = stream_select(src, cfg, cats, skip, group_of_row)
        if cache:
            with gzip.open(cache, 'wt', encoding='utf-8') as fh: json.dump({'source': src, 'counts': rep, 'best': best}, fh)
    return finish(cfg, cfg_path, src, out, cats, skip, match_row, best, rep, hf)


def keep(v, cfg, cats, skip, g):
    """The filters, applied to the newest record of a barcode (so a product whose newest record is discontinued stays out)."""
    if v['country'] not in ('United States', 'US', ''): return 'skip_country'
    if v['disc']: return 'skip_discontinued'
    if v['cat'] in skip or (v['cat'] not in cats and g != cfg['indian_group']): return 'skip_category'
    return None


def stream_select(src, cfg, cats, skip, group_of_row):
    z, hf = open_zip(src)
    rep = collections.Counter()
    # 1) branded_food.csv: the newest record of every barcode from a listed brand, whatever its status; then the filters
    ix, r = rows(z, 'branded_food.csv')
    newest = {}
    for row in r:
        rep['branded_rows'] += 1
        if rep['branded_rows'] % 500000 == 0: print('branded rows', rep['branded_rows'], 'brand-matched barcodes so far', len(newest), file=sys.stderr, flush=True)
        brand, owner = row[ix['brand_name']].strip(), row[ix['brand_owner']].strip()
        g = group_of_row(brand, owner)
        if not g: continue
        gtin = row[ix['gtin_upc']].strip().lstrip('0')
        if not gtin.isdigit(): rep['skip_no_barcode'] += 1; continue
        date = row[ix['available_date']] or row[ix['modified_date']] or ''
        fdc = int(row[ix['fdc_id']])
        prev = newest.get(gtin)
        if prev and (prev['date'], prev['fdc']) >= (date, fdc): continue
        unit = row[ix['serving_size_unit']].strip().upper()
        newest[gtin] = {'fdc': fdc, 'date': date, 'brand': brand or owner, 'owner': owner, 'cat': row[ix['branded_food_category']].strip(),
                        'country': row[ix['market_country']].strip(), 'disc': row[ix['discontinued_date']].strip(), 'ss': num(row[ix['serving_size']]),
                        'unit': 'ml' if unit in ('ML', 'MLT') else 'g' if unit in ('G', 'GRM', 'GM') else '', 'hh': row[ix['household_serving_fulltext']].strip(),
                        'short': row[ix['short_description']].strip()}
    rep['brand_matched_barcodes'] = len(newest)
    best = {}
    for gtin, v in newest.items():
        why = keep(v, cfg, cats, skip, group_of_row(v['brand'] if v['brand'] != v['owner'] else '', v['owner']))
        if why: rep[why] += 1
        else: best[gtin] = v
    del newest
    rep['selected_barcodes'] = len(best)
    print('selected', len(best), dict(rep), file=sys.stderr, flush=True)
    want = {v['fdc']: k for k, v in best.items()}
    # 2) descriptions
    ix, r = rows(z, 'food.csv')
    for row in r:
        g = want.get(int(row[ix['fdc_id']]) if row[ix['fdc_id']].isdigit() else -1)
        if g is not None: best[g]['desc'] = row[ix['description']]
    # 3) nutrients
    ix, r = rows(z, 'food_nutrient.csv')
    need = {KCAL, PROT, CARB, FAT}
    fi, ni, ai = ix['fdc_id'], ix['nutrient_id'], ix['amount']
    for row in r:
        if row[ni] not in need: continue
        g = want.get(int(row[fi]) if row[fi].isdigit() else -1)
        if g is not None: best[g].setdefault('n', {})[row[ni]] = num(row[ai])
    print('nutrients done', round(hf.fetched / 1e6, 1) if hf else '', 'MB transferred', file=sys.stderr, flush=True)
    rep['transferred_mb'] = round(hf.fetched / 1e6, 1) if hf else 0
    return best, rep


def finish(cfg, cfg_path, src, out, cats, skip, match_row, best, rep, hf):
    # 4) the config may have been narrowed since the cache was made: apply it again
    rep = collections.Counter({k: v for k, v in rep.items() if not k.startswith(('reject_', 'kept_', 'merged_', 'dropped_', 'skip_narrowed'))})
    items, merged = [], {}
    for gtin in sorted(best, key=lambda g: (best[g]['date'], best[g]['fdc']), reverse=True):  # newest first, so merging keeps the newest record
        v = best[gtin]
        raw = v['brand'] if v['brand'] != v['owner'] else ''
        g, key = match_row(raw, v['owner'])
        if not g or keep(v, cfg, cats, skip, g): rep['skip_narrowed_config'] += 1; continue
        brand = display_brand(v['brand'], key, cfg)
        v['group'] = g
        n = v.get('n', {})
        k, p, c, f = (n.get(x) for x in (KCAL, PROT, CARB, FAT))
        name = clean_name(tidy(v.get('desc') or v.get('short')), brand, brand_title(v['brand']))
        if name and norm(name) in (norm(brand), norm(brand_title(v['brand']))): name = v['cat'] if v['cat'] else ''  # the label gave only the brand
        if not name: rep['reject_no_name'] += 1; continue
        if k is None: rep['reject_no_kcal'] += 1; continue
        if not (0 <= k <= 900) or any(x is not None and not (0 <= x <= 100) for x in (p, c, f)): rep['reject_out_of_range'] += 1; continue
        if implausible_drink(v['cat'], name, k, v['unit'] == 'ml'): rep['reject_implausible_drink'] += 1; continue
        if None not in (p, c, f):
            if p + c + f > 105: rep['reject_macros_over_100g'] += 1; continue
            atw = 4 * p + 4 * c + 9 * f
            if abs(atw - k) > max(20, 0.25 * max(k, atw)): rep['reject_kcal_mismatch'] += 1; continue
        else:
            rep['kept_with_missing_macro'] += 1
        ss = v['ss'] if v['ss'] and v['unit'] and 0 < v['ss'] <= 2000 else None
        hh = v['hh'] if v['hh'] and not re.match(r'(?i)^(amount per serving|serving|none|n/?a)$', v['hh']) else ''
        if hh:  # "1 ONZ" -> "1 oz", "1 POUCH" -> "1 pouch" (labels arrive in capitals and GS1 unit codes)
            if sum(c.isupper() for c in hh) > sum(c.islower() for c in hh): hh = hh.lower()
            for code, unit in (('onz', 'oz'), ('oza', 'fl oz'), ('grm', 'g'), ('mlt', 'ml'), ('fop', 'fl oz'), ('ozw', 'oz'), ('lbr', 'lb'), ('h87', 'piece')):
                hh = re.sub(r'(?i)\b' + code + r'\b', unit, hh)
            hh = ' '.join(hh.replace('|', ' ').split())
        label = (f"{hh} ({ss:g} {v['unit']})" if hh and ss and not re.search(r'\d+\s*(g|ml)\b', hh, re.I) else hh) if hh else (f"1 serving ({ss:g} {v['unit']})" if ss else '')
        it = {'gtin': gtin, 'fdc': v['fdc'], 'brand': brand, 'group': v['group'], 'cat': v['cat'], 'name': name,
              'per': [r1(k), r1(p), r1(c), r1(f)], 'ml': 1 if v['unit'] == 'ml' else 0, 'ss': ss, 'label': fit_label(label, ss, v['unit']), 'date': v['date']}
        mk = (norm(brand), norm(name))  # the same product in other package sizes or with rounding differences: keep the newest
        P = it['per']
        if any(abs(P[0] - q[0]) <= max(5, 0.05 * q[0]) and all((a is None) == (b is None) and (a is None or abs(a - b) <= 1) for a, b in zip(P[1:], q[1:])) for q in merged.get(mk, [])):
            rep['merged_same_product'] += 1; continue
        merged.setdefault(mk, []).append(P); items.append(it)
    # one display name per brand however the labels spell it ("Angies"/"Angie's", "Cheez It"/"Cheez-It"): the punctuated form, else the most common
    spell = collections.defaultdict(collections.Counter)
    bkey = lambda b: re.sub(r'[^a-z0-9]', '', b.lower()).rstrip('s')
    for it in items: spell[bkey(it['brand'])][it['brand']] += 1
    canon = {k: max(c, key=lambda b: (any(ch in b for ch in "'’-!&+") and c[b] * 5 >= sum(c.values()), c[b], b)) for k, c in spell.items()}
    for it in items: it['brand'] = canon[bkey(it['brand'])]
    rep['brand_spellings_merged'] = sum(len(c) - 1 for c in spell.values())
    # cap very large store brands so one retailer can't fill the pack
    by = collections.defaultdict(list)
    for it in items: by[norm(it['brand'])].append(it)
    capped = []
    for b, lst in by.items():
        cap = cfg['max_per_brand']
        if len(lst) > cap:  # round-robin over the brand's categories, newest first within each (ties by barcode, so the result is stable)
            rep['dropped_over_brand_cap'] += len(lst) - cap
            bycat = collections.defaultdict(list)
            for it in sorted(lst, key=lambda x: (x['date'], x['gtin']), reverse=True): bycat[it['cat']].append(it)
            queues = [bycat[c] for c in sorted(bycat, key=lambda c: (-len(bycat[c]), c))]
            lst, i = [], 0
            while len(lst) < cap:
                q = queues[i % len(queues)]
                if q: lst.append(q.pop(0))
                i += 1
                if i % len(queues) == 0: queues = [q for q in queues if q]
        capped += lst
    capped.sort(key=lambda x: (x['brand'].lower(), x['name'].lower()))
    brands = sorted({x['brand'] for x in capped}); bi = {b: i for i, b in enumerate(brands)}
    catl = sorted({x['cat'] for x in capped}); ci = {c: i for i, c in enumerate(catl)}
    rows_out = [[x['name'], bi[x['brand']], ci[x['cat']], *x['per'], x['ml'], x['ss'] or 0, x['label'], x['gtin'], x['fdc']] for x in capped]
    content = hashlib.sha256(json.dumps([brands, catl, rows_out], ensure_ascii=False, separators=(',', ':')).encode('utf-8')).hexdigest()
    pack = {'id': cfg['id'], 'version': f"{cfg['release']}.{content[:8]}", 'title': cfg['title'],  # any change to the data gives a new version, so phones are offered the update
            'source': f"USDA FoodData Central Branded Foods, {cfg['release']} release (CC0 1.0 public domain). Values per 100 g or 100 ml as submitted by manufacturers from their labels.",
            'brands': brands, 'cats': catl, 'rows': rows_out}
    data = json.dumps(pack, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    sha = hashlib.sha256(data).hexdigest()
    os.makedirs(out, exist_ok=True)
    fname = f"{cfg['id']}.{sha[:12]}.json"  # the checksum is in the name: the manifest can never point at a different file's bytes
    for old in os.listdir(out):
        if re.fullmatch(re.escape(cfg['id']) + r'(\.[0-9a-f]{12})?\.json', old) and old != fname: os.remove(os.path.join(out, old))
    with open(os.path.join(out, fname), 'wb') as fh: fh.write(data)
    man_path = os.path.join(out, 'manifest.json')
    man = {'packs': []}
    if os.path.exists(man_path):
        with open(man_path, encoding='utf-8') as fh: man = json.load(fh)
    entry = {'id': pack['id'], 'title': pack['title'], 'file': fname, 'version': pack['version'], 'count': len(capped), 'bytes': len(data), 'sha256': sha,
             'license': 'CC0 1.0 (public domain)', 'attribution': 'USDA FoodData Central, Branded Foods', 'about': f"{len(capped):,} US packaged foods from {len(brands):,} brands"}
    man['packs'] = [p for p in man['packs'] if p['id'] != pack['id']] + [entry]
    with open(man_path, 'w', encoding='utf-8', newline='\n') as fh: json.dump(man, fh, indent=1, ensure_ascii=False); fh.write('\n')
    groups = collections.Counter(x['group'] for x in capped)
    report = {'built': datetime.date.today().isoformat(), 'source': src, 'counts': dict(rep), 'products': len(capped),
              'brands': len(brands), 'by_group': dict(groups.most_common()), 'by_category': dict(collections.Counter(x['cat'] for x in capped).most_common()),
              'top_brands': collections.Counter(x['brand'] for x in capped).most_common(60), 'pack_bytes': entry['bytes'], 'sha256': sha}
    with open(os.path.join(HERE, 'reports', cfg['id'] + '-build.json'), 'w', encoding='utf-8', newline='\n') as fh: json.dump(report, fh, indent=1, ensure_ascii=False)
    print(f"{len(capped)} products, {len(brands)} brands -> {os.path.join(out, fname)} ({entry['bytes']} bytes)")


if __name__ == '__main__':
    main()
