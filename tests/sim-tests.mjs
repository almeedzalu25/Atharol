import test from 'node:test';
import assert from 'node:assert/strict';
import { createCampaign, serializeCampaign, deserializeCampaign, heldCount, frontInfo, MAXETAR } from '../js/campaign/sim/State.js';
import { phaseOdds, previewOdds, recommendedAlloc, checklist, estimate, trueStrength } from '../js/campaign/sim/Odds.js';
import { advanceDays, advanceToNext, applyBattle, canTarget, commandUsed, launchOperation, resolveDefense, summary } from '../js/campaign/sim/Campaign.js';
import { autoStaff, staffTargets } from '../js/campaign/sim/Staff.js';
import { BAL } from '../js/campaign/sim/BalanceConfig.js';
import { mulberry32 } from '../js/campaign/planet/Rng.js';

const front = (st, n = 1) => staffTargets(st, n)[n - 1].id;

const invariants = (st) => {
  for (const [k, v] of Object.entries(st.pool)) assert.ok(Number.isFinite(v) && v >= 0, `pool ${k}=${v}`);
  assert.ok(Number.isFinite(st.athol) && st.athol >= 0, 'athol');
  assert.ok(st.delerathReserve >= 0);
  for (const side of Object.values(st.losses)) for (const v of Object.values(side)) assert.ok(Number.isFinite(v) && v >= 0);
  assert.ok(st.strengthMul.every((v) => Number.isFinite(v) && v > 0));
  assert.ok(st.hold.every((v) => v >= 0));
  assert.ok(commandUsed(st) <= BAL.ops.commandCapacity);
  const sm = summary(st);
  assert.ok(sm.share >= 0 && sm.share <= 1);
  assert.equal(sm.total, 2271); // rasio daratan tetap
};

test('awal kampanye: 23% / 77% tepat', () => {
  const st = createCampaign();
  assert.equal(heldCount(st), 522);
  assert.equal(st.owner.length - heldCount(st), 1749);
  invariants(st);
});

test('determinisme: keputusan sama pada keadaan sama menghasilkan hasil sama, termasuk setelah simpan/muat', () => {
  const run = (roundTrip) => {
    let st = createCampaign();
    for (let i = 0; i < 40; i++) {
      autoStaff(st, { minChance: 0.4 });
      if (roundTrip) st = deserializeCampaign(structuredClone(serializeCampaign(st)));
      advanceToNext(st);
    }
    return serializeCampaign(st);
  };
  const a = run(false);
  assert.deepEqual(run(false), a);
  assert.deepEqual(run(true), a);
});

test('monoton: menambah pasukan, wahana, kapal, atau dukungan tidak menurunkan peluang', () => {
  const st = createCampaign();
  for (let i = 1; i <= 12; i++) {
    const id = front(st, i);
    const base = recommendedAlloc(st, id);
    for (const key of ['personnel', 'vehicles', 'ships']) {
      let last = 0;
      for (const f of [0, 0.3, 0.7, 1, 1.5, 3, 8]) {
        const p = previewOdds(st, id, { ...base, [key]: Math.round(base[key] * f) }).p;
        assert.ok(p >= last - 1e-12 && p >= 0 && p <= 1, `${key} ${f}: ${p} < ${last}`);
        last = p;
      }
    }
    const sup = [0, 1, 2].map((support) => previewOdds(st, id, { ...base, support }).p);
    assert.ok(sup[1] >= sup[0] && sup[2] >= sup[1]);
    assert.ok(previewOdds(st, id, { ...base, ew: true }).p >= previewOdds(st, id, { ...base, ew: false }).p);
  }
});

test('intelijen: kekuatan asli selalu di dalam rentang perkiraan yang menyempit', () => {
  const st = createCampaign();
  const id = front(st);
  let width = Infinity;
  for (const lvl of [0, 1, 2]) {
    st.intel[id] = lvl;
    const e = estimate(st, id);
    const real = trueStrength(st, id).personnel;
    assert.ok(e.lo <= real && real <= e.hi, `${e.lo} ${real} ${e.hi}`);
    assert.ok(e.hi - e.lo <= width);
    width = e.hi - e.lo;
  }
  assert.equal(width, 0);
});

test('serbuan tanpa syarat butuh konfirmasi risiko; pasukan dipotong dari pool dan komando dibatasi', () => {
  const st = createCampaign();
  const id = front(st);
  const before = st.pool.personnel;
  const alloc = { ...recommendedAlloc(st, id), personnel: 10000 };
  assert.ok(checklist(st, id, alloc).some((c) => !c.ok));
  const r = launchOperation(st, { type: 'assault', sector: id, alloc });
  assert.equal(r.ok, false);
  assert.equal(r.needsConfirm, true);
  assert.equal(st.pool.personnel, before);
  assert.ok(launchOperation(st, { type: 'assault', sector: id, alloc, acceptRisk: true }).ok);
  assert.equal(st.pool.personnel, before - 10000);
  assert.ok(canTarget(st, id, 'assault'));
  autoStaff(st);
  assert.ok(commandUsed(st) <= BAL.ops.commandCapacity);
});

test('operasi bisa berhasil maupun gagal dan hasilnya terikat alokasi', () => {
  const outcomes = new Set();
  for (let i = 1; i <= 30; i++) {
    for (const f of [0.15, 0.5, 1.2]) {
      const st = createCampaign();
      const id = front(st, i);
      const a = recommendedAlloc(st, id);
      a.personnel = Math.round(a.personnel * f);
      if (!launchOperation(st, { type: 'assault', sector: id, alloc: a, acceptRisk: true }).ok) continue;
      const ev = advanceDays(st, 30).events.find((e) => e.type === 'op');
      outcomes.add(ev.outcome);
      assert.equal(st.owner[id] === MAXETAR, ev.ok);
      invariants(st);
    }
  }
  for (const k of ['penuh', 'berat', 'tertahan', 'telak']) assert.ok(outcomes.has(k), `tidak pernah: ${k}`);
});

test('500 operasi acak: tanpa NaN, pool tak negatif, serangan balik punya pemicu', () => {
  const st = createCampaign();
  const rnd = mulberry32(12);
  let launched = 0;
  for (let guard = 0; guard < 6000 && launched < 500 && !st.result; guard++) {
    const { reach } = frontInfo(st);
    const near = [];
    for (let i = 0; i < reach.length; i++) if (!st.owner[i] && reach[i] >= 1 && reach[i] <= 2) near.push(i);
    const id = near[Math.floor(rnd() * near.length)];
    const type = ['assault', 'assault', 'recon', 'corridor'][Math.floor(rnd() * 4)];
    const a = recommendedAlloc(st, id);
    a.personnel = Math.round(a.personnel * rnd() * 2);
    a.ew = rnd() < 0.3;
    a.support = Math.floor(rnd() * 3);
    if (launchOperation(st, { type, sector: id, alloc: a, acceptRisk: true }).ok) launched++;
    else advanceToNext(st);
    for (const d of [...st.defenses]) if (d.due <= st.day && rnd() < 0.5) resolveDefense(st, d.id, rnd() * 50000);
    if (guard % 40 === 0) invariants(st);
  }
  assert.ok(launched >= 500 || st.result, `hanya ${launched}`);
  invariants(st);
  assert.ok(st.log.filter((l) => l.t === 'counter_warn').every((l) => ['athol', 'rout'].includes(l.trigger)));
});

test('serangan balik menghentikan waktu; menang FPS menahan sektor, kalah melepasnya', () => {
  const st = createCampaign();
  let guard = 0;
  while (!st.defenses.length && guard++ < 200) {
    autoStaff(st, { minChance: 0.4 });
    advanceToNext(st);
  }
  assert.ok(st.defenses.length, 'ada serangan balik');
  const d = st.defenses[0];
  if (d.due > st.day) advanceDays(st, d.due - st.day);
  assert.ok(st.day <= d.due);
  const copy = () => deserializeCampaign(structuredClone(serializeCampaign(st)));
  const w = copy();
  assert.ok(applyBattle(w, { sector: d.sector, won: true, stats: { kills: 900, allyLost: 3 }, defenseId: d.id }).ok);
  assert.equal(w.owner[d.sector], MAXETAR);
  const l = copy();
  assert.ok(applyBattle(l, { sector: d.sector, won: false, stats: {}, defenseId: d.id }).ok);
  assert.equal(l.owner[d.sector], 0);
});

test('hasil FPS: menang merebut sektor, kerugian dari statistik, tetangga mendapat bonus', () => {
  const st = createCampaign();
  const id = front(st);
  const before = st.losses.maxetar.personnel;
  const r = applyBattle(st, { sector: id, won: true, stats: { kills: 1500, killTarget: 1500, allyLost: 4, damageTaken: 100 } });
  assert.ok(r.ok);
  assert.equal(st.owner[id], MAXETAR);
  assert.equal(st.losses.maxetar.personnel - before, 4 * BAL.losses.fpsPerAllyLost + 100 * BAL.losses.fpsPerDamagePoint);
  invariants(st);
  const lost = createCampaign();
  applyBattle(lost, { sector: id, won: false, stats: { kills: 300, killTarget: 1500 } });
  assert.equal(lost.owner[id], 0);
  assert.ok(lost.strengthMul[id] < 1);
});

test('data simpanan rusak ditolak', () => {
  assert.throws(() => deserializeCampaign({ v: 1, seed: 3278 }));
  const d = serializeCampaign(createCampaign());
  d.owner = d.owner.slice(1);
  assert.throws(() => deserializeCampaign(d));
  assert.ok(phaseOdds);
});
