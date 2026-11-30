"""Recompute every sampled generator answer independently from its inputs.
Run after tools/check.js, which writes tools/gen_samples.json."""
import json, math, pathlib, sys

S = json.loads((pathlib.Path(__file__).parent / 'gen_samples.json').read_text())
G = 9.81

def solve(gid, p):
    v = p.get('v')
    if gid == 'g-ohm':      return p['V'] / p['R'] * 1e3 if v == 'I' else p['V'] / p['I']
    if gid == 'g-power':    return p['I'] ** 2 * p['R'] if v == 'IR' else p['V'] ** 2 / p['R']
    if gid == 'g-divider':  return p['Vin'] * p['R2'] / (p['R1'] + p['R2'])
    if gid == 'g-battdiv':  return (p['R2'] * (p['Vmax'] - 3.3) / 3.3) / 1e3
    if gid == 'g-led':      return (p['Vs'] - p['Vf']) / (p['I'] / 1e3)
    if gid == 'g-rc':       return (p['R'] * 1e3) * (p['C'] * 1e-6) * 1e3 * (5 if v == '5tau' else 1)
    if gid == 'g-capi':     return (p['I'] * 1e-3) * (p['t'] * 1e-3) / (p['C'] * 1e-6)
    if gid == 'g-adc':      return p['Vref'] / 2 ** p['n'] * 1e3 if v == 'lsb' else p['code'] * p['Vref'] / 2 ** p['n']
    if gid == 'g-pwm':      return p['Vs'] * p['D'] / 100
    if gid == 'g-alias':
        f, fs = p['f'], p['fs']
        return abs(f - round(f / fs) * fs)
    if gid == 'g-uart':     return p['N'] * 10 / p['baud'] * 1e3
    if gid == 'g-parallel': return 1 / (1 / p['R1'] + 1 / p['R2'])
    if gid == 'g-opamp':    return -p['Rf'] / p['Rin'] * p['Vin'] if v == 'inv' else (1 + p['Rf'] / p['Rg']) * p['Vin']
    if gid == 'g-buck':     return p['Vout'] / p['Vin'] * 100
    if gid == 'g-shunt':    return p['I'] * p['R'] if v == 'V' else p['I'] ** 2 * p['R'] / 1e3
    if gid == 'g-gear':     return p['T'] * p['n'] if v == 'T' else p['rpm'] / p['n']
    if gid == 'g-lift':     return p['m'] * G * p['r'] / 100
    if gid == 'g-wheel':    return math.pi * p['d'] / 100 * p['rpm'] / 60
    if gid == 'g-encoder':  return math.pi * p['d'] / (4 * p['ppr'])
    if gid == 'g-cant':     return p['F'] * p['L']
    if gid == 'g-beamh':    return p['k'] ** 3
    if gid == 'g-stress':   return p['F'] * 1e3 / (math.pi * (p['d'] / 2) ** 2)
    if gid == 'g-powtorque':return p['T'] * p['rpm'] * 2 * math.pi / 60
    if gid == 'g-energy':   return p['P'] * p['t'] * 60 / 1e3
    if gid == 'g-pack':     return p['S'] * 3.6 if v == 'V' else p['S'] * 3.6 * p['Pn'] * p['Ah']
    if gid == 'g-crate':    return p['I'] / p['Ah'] if v == 'C' else p['Ah'] / p['I'] * 60
    if gid == 'g-diffdrive':return (p['vR'] - p['vL']) / p['W'] if v == 'w' else (p['vR'] + p['vL']) / 2
    if gid == 'g-frame':
        c, s = math.cos(math.radians(p['th'])), math.sin(math.radians(p['th']))
        return p['X'] + p['x'] * c - p['y'] * s if p['ask'] == 'x' else p['Y'] + p['x'] * s + p['y'] * c
    if gid == 'g-bitop':
        m = 1 << p['n']
        return {'set': p['v'] | m, 'clear': p['v'] & ~m & 0xFF, 'toggle': p['v'] ^ m}[p['op']]
    if gid == 'g-twos':     return (-p['k']) & 0xFF if v == 'enc' else (p['b'] if p['b'] < 128 else p['b'] - 256)
    if gid == 'g-hex':      return p['b']
    raise KeyError(gid)

bad = checks = 0
for gid, rows in S.items():
    for r in rows:
        want = solve(gid, r['p'])
        checks += 1
        if not math.isclose(want, r['ans'], rel_tol=1e-9, abs_tol=1e-9):
            bad += 1
            if bad < 10: print('MISMATCH', gid, r['p'], r['ans'], want)
print(f'{checks} generated answers recomputed independently: {"all match" if not bad else str(bad) + " mismatches"}')
sys.exit(1 if bad else 0)
