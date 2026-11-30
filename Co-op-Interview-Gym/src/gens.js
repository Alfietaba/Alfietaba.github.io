/* Calculation generators. Each make(rng) returns a fresh problem:
   q (prompt), ans (number), unit, tol (relative), kind ('num' or 'int'),
   work (worked answer), hint (formula), p (inputs, for tools/check_gens.py). */
(function () {
  const pick = (rng, a) => a[Math.floor(rng() * a.length)];
  const sig = (x, s = 3) => {
    if (!isFinite(x)) return String(x);
    if (x === 0) return '0';
    const v = Number(x.toPrecision(s));
    return Math.abs(v) >= 1e6 || Math.abs(v) < 1e-3 ? v.toExponential(s - 1).replace('e+', 'E').replace('e', 'E') : String(v);
  };
  const ohms = r => r >= 1e6 ? sig(r / 1e6) + ' MΩ' : r >= 1000 ? sig(r / 1000) + ' kΩ' : sig(r) + ' Ω';
  const hex = (v, w = 2) => '0x' + v.toString(16).toUpperCase().padStart(w, '0');
  const bin = v => '0b' + v.toString(2).padStart(8, '0');
  const E = [100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 6800, 10000, 22000, 47000];
  const G = 9.81;

  const GENS = [
    { id: 'g-ohm', track: 'hw', title: "Ohm's law", src: ['uwarg', 'gd-ee'],
      make(rng) {
        if (rng() < 0.5) {
          const V = pick(rng, [3.3, 5, 9, 12, 24]), R = pick(rng, E.slice(0, 13));
          const I = V / R * 1000;
          return { q: `${V} V is applied across a ${ohms(R)} resistor. What current flows?`, ans: I, unit: 'mA',
            work: `I = V / R = ${V} / ${R} = ${sig(I / 1000)} A = ${sig(I)} mA`, hint: 'V = I·R', p: { v: 'I', V, R } };
        }
        const V = pick(rng, [5, 10, 12, 24, 48]), I = pick(rng, [0.1, 0.25, 0.5, 1, 2]);
        return { q: `A resistor draws ${I} A when ${V} V is across it. What is its resistance?`, ans: V / I, unit: 'Ω',
          work: `R = V / I = ${V} / ${I} = ${sig(V / I)} Ω`, hint: 'V = I·R', p: { v: 'R', V, I } };
      } },

    { id: 'g-power', track: 'hw', title: 'Resistor power', src: ['uwarg'],
      make(rng) {
        if (rng() < 0.5) {
          const I = pick(rng, [0.05, 0.1, 0.2, 0.5, 1]), R = pick(rng, [10, 22, 47, 100, 220]);
          const P = I * I * R;
          return { q: `${I} A flows through a ${R} Ω resistor. How much power does it dissipate?`, ans: P, unit: 'W',
            work: `P = I²R = ${I}² × ${R} = ${sig(P)} W. Check it against the resistor's rating: most small through-hole parts are 0.25 W.`,
            hint: 'P = I²R = V²/R = VI', p: { v: 'IR', I, R } };
        }
        const V = pick(rng, [3.3, 5, 12, 24]), R = pick(rng, [47, 100, 220, 470, 1000]);
        const P = V * V / R;
        return { q: `${V} V sits across a ${ohms(R)} resistor. How much power does it dissipate?`, ans: P, unit: 'W',
          work: `P = V²/R = ${V}² / ${R} = ${sig(P)} W`, hint: 'P = I²R = V²/R = VI', p: { v: 'VR', V, R } };
      } },

    { id: 'g-divider', track: 'hw', title: 'Voltage divider',
      make(rng) {
        const Vin = pick(rng, [3.3, 5, 9, 12, 24]);
        const R1 = pick(rng, E.slice(4)), R2 = pick(rng, E.slice(4));
        const Vout = Vin * R2 / (R1 + R2);
        return { q: `A divider has R1 = ${ohms(R1)} on top and R2 = ${ohms(R2)} to ground, fed from ${Vin} V. What is Vout with no load?`,
          ans: Vout, unit: 'V', work: `Vout = Vin · R2/(R1 + R2) = ${Vin} × ${R2}/(${R1} + ${R2}) = ${sig(Vout)} V`,
          hint: 'Vout = Vin · R2 / (R1 + R2)', p: { Vin, R1, R2 } };
      } },

    { id: 'g-battdiv', track: 'hw', title: 'Battery sense divider', src: ['uwarg'],
      make(rng) {
        const Vmax = pick(rng, [12.6, 16.8, 24, 25.2, 29.4]), R2 = pick(rng, [4700, 10000, 22000]);
        const R1 = R2 * (Vmax / 3.3 - 1);
        return { q: `You want a battery that peaks at ${Vmax} V to read at most 3.3 V on an ADC pin. R2 (bottom) is ${ohms(R2)}. What is the smallest R1 (top) that works?`,
          ans: R1 / 1000, unit: 'kΩ',
          work: `Set ${Vmax} × R2/(R1 + R2) = 3.3, so R1 = R2 × (${Vmax}/3.3 − 1) = ${sig(R1 / 1000)} kΩ. In practice pick the next standard value up for margin.`,
          hint: 'Solve Vout = Vin · R2/(R1 + R2) for R1', p: { Vmax, R2 } };
      } },

    { id: 'g-led', track: 'hw', title: 'LED resistor', src: ['gd-fw'],
      make(rng) {
        const [col, Vf] = pick(rng, [['red', 1.8], ['green', 2.1], ['blue', 3.0], ['white', 3.1]]);
        const Vs = pick(rng, Vf > 2.5 ? [5, 12] : [3.3, 5, 12]), I = pick(rng, [5, 10, 15, 20]);
        const R = (Vs - Vf) / (I / 1000);
        return { q: `Drive a ${col} LED (Vf ≈ ${Vf} V) at ${I} mA from ${Vs} V. What series resistor do you need?`,
          ans: R, unit: 'Ω', work: `R = (Vs − Vf)/I = (${Vs} − ${Vf}) / ${I / 1000} = ${sig(R)} Ω. Round up to the next standard value.`,
          hint: 'The resistor drops whatever the LED doesn\'t: R = (Vs − Vf)/I', p: { Vs, Vf, I } };
      } },

    { id: 'g-rc', track: 'hw', title: 'RC time constant',
      make(rng) {
        const R = pick(rng, [1, 2.2, 4.7, 10, 22, 47, 100]), C = pick(rng, [0.1, 1, 10, 47, 100]);
        const tau = R * C; // kΩ × µF = ms
        if (rng() < 0.5) return { q: `R = ${R} kΩ, C = ${C} µF. What is the time constant τ?`, ans: tau, unit: 'ms',
          work: `τ = RC = ${R} kΩ × ${C} µF = ${sig(tau)} ms. After one τ the cap is at about 63% of the final voltage.`,
          hint: 'τ = RC (kΩ × µF gives ms)', p: { v: 'tau', R, C } };
        return { q: `An RC circuit has R = ${R} kΩ and C = ${C} µF. Roughly how long until the cap is fully charged (5τ, over 99%)?`,
          ans: 5 * tau, unit: 'ms', work: `τ = RC = ${sig(tau)} ms, so 5τ = ${sig(5 * tau)} ms.`, hint: 'τ = RC, and 5τ ≈ fully charged', p: { v: '5tau', R, C } };
      } },

    { id: 'g-capi', track: 'hw', title: 'Cap charged by a current source', src: ['uwarg'],
      make(rng) {
        const I = pick(rng, [0.5, 1, 2, 5]), C = pick(rng, [10, 47, 100, 220]), t = pick(rng, [10, 20, 50, 100]), R = pick(rng, [100, 1000, 4700]);
        const dV = (I / 1000) * (t / 1000) / (C * 1e-6);
        return { q: `A ${I} mA constant-current source charges a ${C} µF capacitor through a ${ohms(R)} series resistor, starting at 0 V. What is the cap voltage after ${t} ms?`,
          ans: dV, unit: 'V', work: `i = C·dv/dt, so the voltage ramps linearly: ΔV = I·t/C = ${I / 1000} × ${t / 1000} / ${C}e-6 = ${sig(dV)} V. The series resistor doesn't change it: the source forces the current regardless.`,
          hint: 'i = C · dv/dt', p: { I, C, t } };
      } },

    { id: 'g-adc', track: 'emb', title: 'ADC resolution and readings', src: ['pistek'],
      make(rng) {
        const n = pick(rng, [8, 10, 12]), Vref = pick(rng, [3.3, 5]);
        if (rng() < 0.4) {
          const lsb = Vref / 2 ** n * 1000;
          return { q: `A ${n}-bit ADC has a ${Vref} V reference. What voltage does one count (1 LSB) represent? Use LSB = Vref/2ⁿ.`,
            ans: lsb, unit: 'mV', work: `LSB = ${Vref} / 2^${n} = ${Vref} / ${2 ** n} = ${sig(lsb)} mV`, hint: 'LSB = Vref / 2ⁿ', p: { v: 'lsb', n, Vref } };
        }
        const code = Math.floor((0.1 + 0.8 * rng()) * 2 ** n);
        const V = code * Vref / 2 ** n;
        return { q: `A ${n}-bit ADC with a ${Vref} V reference reads ${code}. What is the input voltage? Use V = code × Vref/2ⁿ.`,
          ans: V, unit: 'V', work: `V = ${code} × ${Vref} / ${2 ** n} = ${sig(V)} V`, hint: 'V = code × Vref / 2ⁿ', p: { v: 'code', n, Vref, code } };
      } },

    { id: 'g-pwm', track: 'emb', title: 'PWM average voltage',
      make(rng) {
        const Vs = pick(rng, [5, 7.4, 12, 24]), D = pick(rng, [10, 25, 33, 40, 60, 75, 90]);
        return { q: `A motor driver switches ${Vs} V at ${D}% duty cycle. What average voltage does the motor see (ideal switch)?`,
          ans: Vs * D / 100, unit: 'V', work: `Vavg = D × Vs = ${D / 100} × ${Vs} = ${sig(Vs * D / 100)} V`, hint: 'Vavg = duty × supply', p: { Vs, D } };
      } },

    { id: 'g-alias', track: 'emb', title: 'Sampling and aliasing', src: ['gd-ee'],
      make(rng) {
        const fs = pick(rng, [10, 20, 40, 48, 100]);
        const f = Math.round(fs * (0.55 + 0.4 * rng()));
        return { q: `A ${f} kHz sine is sampled at ${fs} kHz with no anti-alias filter. At what frequency does it show up in the samples?`,
          ans: fs - f, unit: 'kHz', work: `Nyquist is fs/2 = ${fs / 2} kHz, and ${f} kHz is above it, so it folds back to fs − f = ${fs} − ${f} = ${fs - f} kHz. You'd need fs > ${2 * f} kHz, or a low-pass filter before the ADC.`,
          hint: 'Anything above fs/2 folds back: f_alias = |f − k·fs|', p: { f, fs } };
      } },

    { id: 'g-uart', track: 'emb', title: 'UART transfer time',
      make(rng) {
        const baud = pick(rng, [9600, 19200, 57600, 115200]), N = pick(rng, [16, 64, 100, 256, 1000]);
        const ms = N * 10 / baud * 1000;
        return { q: `How long does it take to send ${N} bytes over UART at ${baud} baud, 8N1, with no gaps?`, ans: ms, unit: 'ms',
          work: `8N1 = 1 start + 8 data + 1 stop = 10 bits per byte. t = ${N} × 10 / ${baud} = ${sig(ms)} ms`, hint: '8N1 sends 10 bits per byte', p: { baud, N } };
      } },

    { id: 'g-parallel', track: 'hw', title: 'Resistors in parallel',
      make(rng) {
        const R1 = pick(rng, E.slice(3, 13)), R2 = pick(rng, E.slice(3, 13));
        const R = R1 * R2 / (R1 + R2);
        return { q: `What is ${ohms(R1)} in parallel with ${ohms(R2)}?`, ans: R, unit: 'Ω',
          work: `R = R1·R2/(R1 + R2) = ${R1} × ${R2} / ${R1 + R2} = ${sig(R)} Ω. Sanity check: it must be smaller than the smaller resistor.`,
          hint: 'R = R1·R2 / (R1 + R2)', p: { R1, R2 } };
      } },

    { id: 'g-opamp', track: 'hw', title: 'Op-amp gain', src: ['gd-hw'],
      make(rng) {
        if (rng() < 0.5) {
          const Rin = pick(rng, [1, 2.2, 4.7, 10]), Rf = pick(rng, [10, 22, 47]), Vin = pick(rng, [0.1, 0.2, 0.25, 0.5]);
          const Vout = -Rf / Rin * Vin;
          if (Math.abs(Vout) > 13) return GENS_BY_ID['g-opamp'].make(rng);
          return { q: `Ideal inverting amplifier on ±15 V: Rin = ${Rin} kΩ, Rf = ${Rf} kΩ, Vin = ${Vin} V DC. What is Vout?`, ans: Vout, unit: 'V',
            work: `Gain = −Rf/Rin = −${Rf}/${Rin} = ${sig(-Rf / Rin)}. Vout = ${sig(-Rf / Rin)} × ${Vin} = ${sig(Vout)} V. Mind the sign.`,
            hint: 'Inverting: Vout = −(Rf/Rin)·Vin', p: { v: 'inv', Rin, Rf, Vin } };
        }
        const Rg = pick(rng, [1, 2.2, 4.7, 10]), Rf = pick(rng, [4.7, 10, 22]), Vin = pick(rng, [0.1, 0.3, 0.5, 1]);
        const Vout = (1 + Rf / Rg) * Vin;
        if (Math.abs(Vout) > 13) return GENS_BY_ID['g-opamp'].make(rng);
        return { q: `Ideal non-inverting amplifier on ±15 V: Rf = ${Rf} kΩ, Rg = ${Rg} kΩ to ground, Vin = ${Vin} V DC. What is Vout?`, ans: Vout, unit: 'V',
          work: `Gain = 1 + Rf/Rg = 1 + ${Rf}/${Rg} = ${sig(1 + Rf / Rg)}. Vout = ${sig(Vout)} V.`, hint: 'Non-inverting: Vout = (1 + Rf/Rg)·Vin', p: { v: 'non', Rg, Rf, Vin } };
      } },

    { id: 'g-buck', track: 'hw', title: 'Buck converter duty cycle', src: ['uwarg'],
      make(rng) {
        const [Vin, Vout] = pick(rng, [[24, 12], [24, 5], [12, 5], [12, 3.3], [48, 12], [24, 3.3], [5, 3.3]]);
        return { q: `An ideal buck converter steps ${Vin} V down to ${Vout} V in continuous conduction. What duty cycle does the switch run at?`,
          ans: Vout / Vin * 100, unit: '%', work: `D = Vout/Vin = ${Vout}/${Vin} = ${sig(Vout / Vin * 100)}%. Real converters run a little higher to cover losses.`,
          hint: 'Ideal buck in CCM: Vout = D·Vin', p: { Vin, Vout } };
      } },

    { id: 'g-shunt', track: 'hw', title: 'Shunt resistor current sensing', src: ['uwarg'],
      make(rng) {
        const I = pick(rng, [2, 5, 10, 20, 30]), R = pick(rng, [1, 2, 5, 10]);
        if (rng() < 0.5) return { q: `${I} A flows through a ${R} mΩ shunt. What voltage appears across it?`, ans: I * R, unit: 'mV',
          work: `V = IR = ${I} × ${R} mΩ = ${sig(I * R)} mV. That's small, so an op-amp or current-sense amp scales it up for the ADC.`, hint: 'V = I·R, watch the milli', p: { v: 'V', I, R } };
        const P = I * I * R / 1000;
        return { q: `${I} A flows through a ${R} mΩ shunt. How much power does the shunt dissipate?`, ans: P, unit: 'W',
          work: `P = I²R = ${I}² × ${R / 1000} = ${sig(P)} W. This is why shunts are milliohms: a bigger one wastes power and heats up.`, hint: 'P = I²R', p: { v: 'P', I, R } };
      } },

    { id: 'g-gear', track: 'mech', title: 'Gear ratio', src: ['gd-me'],
      make(rng) {
        const T = pick(rng, [0.1, 0.2, 0.5, 1.2, 2]), rpm = pick(rng, [1500, 3000, 4500, 6000]), n = pick(rng, [3, 5, 10, 20, 36]);
        if (rng() < 0.5) return { q: `A motor gives ${T} N·m at ${rpm} rpm into a ${n}:1 reduction gearbox. What is the output torque, ignoring losses?`,
          ans: T * n, unit: 'N·m', work: `A reduction multiplies torque and divides speed by the ratio. T_out = ${T} × ${n} = ${sig(T * n)} N·m (and ${sig(rpm / n)} rpm).`,
          hint: 'Power is conserved: torque × ratio, speed ÷ ratio', p: { v: 'T', T, n } };
        return { q: `A motor spins at ${rpm} rpm into a ${n}:1 reduction gearbox. What is the output speed?`, ans: rpm / n, unit: 'rpm',
          work: `n_out = ${rpm} / ${n} = ${sig(rpm / n)} rpm. Torque goes up by the same factor.`, hint: 'Speed ÷ ratio', p: { v: 'rpm', rpm, n } };
      } },

    { id: 'g-lift', track: 'mech', title: 'Torque to hold a load',
      make(rng) {
        const m = pick(rng, [0.5, 1, 2, 5, 10]), r = pick(rng, [1, 2, 2.5, 4, 5]);
        const T = m * G * r / 100;
        return { q: `A winch drum of radius ${r} cm holds a ${m} kg mass on a cable. What torque does the drum need just to hold it still? (g = 9.81)`,
          ans: T, unit: 'N·m', work: `T = F·r = m·g·r = ${m} × 9.81 × ${r / 100} = ${sig(T)} N·m. Size the motor with margin for acceleration and friction.`,
          hint: 'T = F × r, with F = mg', p: { m, r } };
      } },

    { id: 'g-wheel', track: 'ctl', title: 'Wheel speed',
      make(rng) {
        const d = pick(rng, [5, 7.5, 10, 15, 20]), rpm = pick(rng, [60, 120, 200, 300, 600]);
        const v = Math.PI * d / 100 * rpm / 60;
        return { q: `A ${d} cm diameter wheel turns at ${rpm} rpm with no slip. How fast does the robot move?`, ans: v, unit: 'm/s',
          work: `v = π·d·rpm/60 = π × ${d / 100} × ${rpm} / 60 = ${sig(v)} m/s`, hint: 'One rev moves π·d; divide rpm by 60 for rev/s', p: { d, rpm } };
      } },

    { id: 'g-encoder', track: 'ctl', title: 'Encoder resolution', src: ['gd-ctl'],
      make(rng) {
        const ppr = pick(rng, [100, 256, 360, 500, 1024]), d = pick(rng, [50, 60, 80, 100]);
        const counts = 4 * ppr, mm = Math.PI * d / counts;
        return { q: `A quadrature encoder with ${ppr} pulses per rev (per channel) is decoded ×4 on a ${d} mm wheel. How far does the wheel travel per count?`,
          ans: mm, unit: 'mm', work: `×4 decoding counts every edge on A and B: ${counts} counts/rev. Distance per count = π × ${d} / ${counts} = ${sig(mm)} mm`,
          hint: '×4 decoding gives 4 × PPR counts per revolution', p: { ppr, d } };
      } },

    { id: 'g-cant', track: 'mech', title: 'Cantilever bending moment', src: ['tesla', 'gd-me'],
      make(rng) {
        const F = pick(rng, [50, 100, 200, 500, 1000]), L = pick(rng, [0.2, 0.3, 0.5, 0.75, 1.2]);
        return { q: `A ${L} m cantilever has a ${F} N load at its free end. What is the largest bending moment, and where?`, ans: F * L, unit: 'N·m',
          work: `The moment grows linearly from 0 at the tip to F·L at the wall: M_max = ${F} × ${L} = ${sig(F * L)} N·m, at the fixed end. Shear is a constant ${F} N along the whole beam.`,
          hint: 'M = F × distance from the load; it peaks at the support', p: { F, L } };
      } },

    { id: 'g-beamh', track: 'mech', title: 'Deeper beam, less deflection', src: ['tesla'],
      make(rng) {
        const k = pick(rng, [1.5, 2, 2.5, 3]);
        return { q: `A rectangular beam is made ${k}× deeper (same width, material, length and load). By what factor does its deflection drop?`,
          ans: k ** 3, unit: '×', work: `Deflection ∝ 1/(E·I) and I = b·h³/12, so I grows by ${k}³ = ${sig(k ** 3)}. Deflection drops by ${sig(k ** 3)}×. Depth is the cheapest way to add stiffness.`,
          hint: 'I = b·h³/12 for a rectangle', p: { k } };
      } },

    { id: 'g-stress', track: 'mech', title: 'Axial stress in a rod',
      make(rng) {
        const F = pick(rng, [1, 2, 5, 10, 20]), d = pick(rng, [5, 6, 8, 10, 12]);
        const A = Math.PI * d * d / 4, s = F * 1000 / A;
        return { q: `A ${d} mm diameter rod carries ${F} kN in tension. What is the stress?`, ans: s, unit: 'MPa',
          work: `A = π·d²/4 = ${sig(A)} mm². σ = F/A = ${F * 1000} N / ${sig(A)} mm² = ${sig(s)} MPa (N/mm² = MPa). Compare with yield: 6061-T6 aluminum is about 275 MPa.`,
          hint: 'σ = F/A; N/mm² is MPa', p: { F, d } };
      } },

    { id: 'g-powtorque', track: 'mech', title: 'Power from torque and speed', src: ['gd-me'],
      make(rng) {
        const T = pick(rng, [0.5, 2, 5, 10, 25]), rpm = pick(rng, [300, 1000, 1500, 3000]);
        const P = T * rpm * 2 * Math.PI / 60;
        return { q: `A shaft delivers ${T} N·m at ${rpm} rpm. How much mechanical power is that?`, ans: P, unit: 'W',
          work: `P = T·ω, ω = ${rpm} × 2π/60 = ${sig(rpm * 2 * Math.PI / 60)} rad/s. P = ${T} × ${sig(rpm * 2 * Math.PI / 60)} = ${sig(P)} W`,
          hint: 'P = T·ω, with ω in rad/s', p: { T, rpm } };
      } },

    { id: 'g-energy', track: 'bat', title: 'Power vs energy', src: ['gd-me'],
      make(rng) {
        const P = pick(rng, [50, 200, 500, 1500]), t = pick(rng, [2, 5, 10, 30]);
        const kJ = P * t * 60 / 1000;
        return { q: `A ${P} W motor runs flat out for ${t} minutes. How much energy does it use?`, ans: kJ, unit: 'kJ',
          work: `Energy = power × time = ${P} × ${t * 60} s = ${sig(kJ)} kJ (${sig(P * t / 60)} Wh). Power is the rate; energy is the total.`,
          hint: 'E = P × t, with t in seconds for joules', p: { P, t } };
      } },

    { id: 'g-pack', track: 'bat', title: 'Battery pack sizing',
      make(rng) {
        const S = pick(rng, [4, 6, 10, 12, 24, 36]), Pn = pick(rng, [1, 2, 3, 4]), Ah = pick(rng, [2.5, 3, 3.5, 5]);
        if (rng() < 0.4) return { q: `A pack is ${S}s${Pn}p of 3.6 V nominal cells. What is its nominal voltage?`, ans: S * 3.6, unit: 'V',
          work: `Series adds voltage: ${S} × 3.6 = ${sig(S * 3.6)} V. Parallel adds capacity, not voltage.`, hint: 'Series adds voltage, parallel adds capacity', p: { v: 'V', S } };
        const Wh = S * 3.6 * Pn * Ah;
        return { q: `A pack is ${S}s${Pn}p of 3.6 V, ${Ah} Ah cells. How much energy does it store (nominal)?`, ans: Wh, unit: 'Wh',
          work: `V = ${S} × 3.6 = ${sig(S * 3.6)} V. Capacity = ${Pn} × ${Ah} = ${sig(Pn * Ah)} Ah. Energy = ${sig(S * 3.6)} × ${sig(Pn * Ah)} = ${sig(Wh)} Wh (same as cells × energy per cell).`,
          hint: 'Wh = pack V × pack Ah', p: { v: 'Wh', S, Pn, Ah } };
      } },

    { id: 'g-crate', track: 'bat', title: 'C-rate and runtime',
      make(rng) {
        const Ah = pick(rng, [2, 3, 5, 10, 20]), I = pick(rng, [1, 2, 5, 10, 15, 40]);
        if (rng() < 0.5) return { q: `A ${Ah} Ah pack supplies ${I} A. What C-rate is that?`, ans: I / Ah, unit: 'C',
          work: `C-rate = I / capacity = ${I} / ${Ah} = ${sig(I / Ah)}C. 1C empties the pack in about an hour.`, hint: 'C-rate = current ÷ capacity in Ah', p: { v: 'C', Ah, I } };
        return { q: `About how long can a ${Ah} Ah pack supply a steady ${I} A? (Ignore voltage sag and usable-capacity limits.)`, ans: Ah / I * 60, unit: 'min',
          work: `t = ${Ah} Ah / ${I} A = ${sig(Ah / I)} h = ${sig(Ah / I * 60)} min. Real runtime is shorter at high C-rates.`, hint: 't = Ah ÷ A', p: { v: 't', Ah, I } };
      } },

    { id: 'g-diffdrive', track: 'ctl', title: 'Differential drive turning',
      make(rng) {
        const W = pick(rng, [0.3, 0.4, 0.5, 0.6]), vL = pick(rng, [0.2, 0.4, 0.5, 0.8]), vR = pick(rng, [0.6, 1.0, 1.2, 1.5]);
        if (rng() < 0.5) return { q: `A differential-drive robot has a ${W} m track width. Left wheel ${vL} m/s, right wheel ${vR} m/s. What is its turn rate?`,
          ans: (vR - vL) / W, unit: 'rad/s', work: `ω = (vR − vL)/W = (${vR} − ${vL}) / ${W} = ${sig((vR - vL) / W)} rad/s, turning left (counter-clockwise).`,
          hint: 'ω = (vR − vL) / track width', p: { v: 'w', W, vL, vR } };
        return { q: `A differential-drive robot's left wheel moves at ${vL} m/s and right at ${vR} m/s. What is its forward speed at the centre?`,
          ans: (vR + vL) / 2, unit: 'm/s', work: `v = (vR + vL)/2 = ${sig((vR + vL) / 2)} m/s`, hint: 'v = average of the wheel speeds', p: { v: 'v', vL, vR } };
      } },

    { id: 'g-frame', track: 'ctl', title: 'Robot frame to world frame',
      make(rng) {
        const X = pick(rng, [0, 1, 2, 3]), Y = pick(rng, [0, 1, 2, -1]), th = pick(rng, [30, 45, 90, 135, 180, -90]);
        const x = pick(rng, [1, 2, 0.5]), y = pick(rng, [0, 0.5, -0.5, 1]);
        const t = th * Math.PI / 180;
        const xw = X + x * Math.cos(t) - y * Math.sin(t), yw = Y + x * Math.sin(t) + y * Math.cos(t);
        const askX = rng() < 0.5;
        return { q: `A robot is at (${X}, ${Y}) m facing ${th}° (measured counter-clockwise from the world x-axis). Its lidar sees an obstacle at (${x}, ${y}) m in the robot frame (x forward, y left). What is the obstacle's world ${askX ? 'x' : 'y'} coordinate?`,
          ans: askX ? xw : yw, unit: 'm', tol: 0.01, abs: 0.02,
          work: `Rotate by θ, then translate. x_w = X + x·cosθ − y·sinθ = ${sig(xw)}; y_w = Y + x·sinθ + y·cosθ = ${sig(yw)}.`,
          hint: 'x_w = X + x·cosθ − y·sinθ, y_w = Y + x·sinθ + y·cosθ', p: { X, Y, th, x, y, ask: askX ? 'x' : 'y' } };
      } },

    { id: 'g-bitop', track: 'emb', title: 'Bit manipulation', src: ['pistek'], kind: 'int',
      make(rng) {
        const v = Math.floor(rng() * 256), n = Math.floor(rng() * 8), op = pick(rng, ['set', 'clear', 'toggle']);
        const r = op === 'set' ? v | (1 << n) : op === 'clear' ? v & ~(1 << n) & 0xFF : v ^ (1 << n);
        const expr = op === 'set' ? `x | (1 << ${n})` : op === 'clear' ? `x & ~(1 << ${n})` : `x ^ (1 << ${n})`;
        return { q: `uint8_t x = ${hex(v)}; What is x after you ${op} bit ${n}? (Answer in hex, decimal or 0b binary.)`, ans: r, unit: '', kind: 'int',
          work: `${hex(v)} = ${bin(v)}. ${expr} = ${bin(r)} = ${hex(r)} (${r}).`, hint: 'Set: x | mask. Clear: x & ~mask. Toggle: x ^ mask. mask = 1 << n', p: { v, n, op } };
      } },

    { id: 'g-twos', track: 'emb', title: "Two's complement", src: ['pistek'], kind: 'int',
      make(rng) {
        if (rng() < 0.5) {
          const k = 1 + Math.floor(rng() * 128), r = (256 - k) & 0xFF;
          return { q: `How is −${k} stored in an 8-bit two's complement int8_t? (Answer in hex or 0b binary.)`, ans: r, unit: '', kind: 'int',
            work: `Invert ${k} = ${bin(k)} to get ${bin(~k & 0xFF)}, then add 1: ${bin(r)} = ${hex(r)}. Shortcut: 256 − ${k} = ${r}.`, hint: 'Invert the bits and add 1 (or 256 − k)', p: { v: 'enc', k } };
        }
        const b = 0x80 + Math.floor(rng() * 128);
        return { q: `An int8_t holds the byte ${hex(b)}. What signed decimal value is that?`, ans: b - 256, unit: '', kind: 'int',
          work: `The top bit is set, so it's negative: ${b} − 256 = ${b - 256}.`, hint: 'If bit 7 is set, value = byte − 256', p: { v: 'dec', b } };
      } },

    { id: 'g-hex', track: 'emb', title: 'Hex and binary', kind: 'int',
      make(rng) {
        const b = Math.floor(rng() * 256);
        if (rng() < 0.5) return { q: `What is ${hex(b)} in decimal?`, ans: b, unit: '', kind: 'int',
          work: `${hex(b)} = ${b >> 4} × 16 + ${b & 15} = ${b}`, hint: 'Each hex digit is 4 bits; the left digit is worth 16', p: { v: 'h2d', b } };
        return { q: `What is ${bin(b)} in hex?`, ans: b, unit: '', kind: 'int',
          work: `Split into nibbles: ${bin(b).slice(2, 6)} ${bin(b).slice(6)} = ${hex(b)}`, hint: 'Group the bits in fours from the right', p: { v: 'b2h', b } };
      } }
  ];

  const GENS_BY_ID = {};
  GENS.forEach(g => { GENS_BY_ID[g.id] = g; });
  const root = typeof window !== 'undefined' ? window : globalThis;
  root.GENS = GENS;
  root.GENS_BY_ID = GENS_BY_ID;
  root.fmtSig = sig;
})();
