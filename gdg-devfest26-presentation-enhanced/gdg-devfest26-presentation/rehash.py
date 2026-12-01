"""Give the patched chunks fresh names so browsers never reuse a cached copy. Run after editing any of them."""
import glob, hashlib, re
names = [re.search(r'assets/((slides|App|ExportStageApp|index)-p[0-9a-f]{7}\.js)$', f) for f in glob.glob('assets/*.js')]
names = [m.group(1) for m in names if m]
tag = hashlib.sha256(b''.join(open('assets/' + n, 'rb').read() for n in sorted(names))).hexdigest()[:7]
ren = {n: re.sub(r'-p[0-9a-f]{7}\.js$', f'-p{tag}.js', n) for n in names}
for f in glob.glob('assets/*.js') + ['index.html']:
    s = open(f).read()
    t = s
    for o, n in ren.items(): t = t.replace(o, n)
    if t != s: open(f, 'w').write(t)
import os
for o, n in ren.items():
    if o != n: os.rename('assets/' + o, 'assets/' + n)
print(ren)
