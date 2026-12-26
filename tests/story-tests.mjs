// Tes naskah: setiap peta punya briefing, catatan pengamat, kalimat menang/kalah; kunci tahap valid.
import test from 'node:test';
import assert from 'node:assert/strict';

const { MAPS } = await import('../js/campaign/Maps.js');
const { STORY, SEKUEL, storyFor } = await import('../js/campaign/Story.js');

test('naskah ada untuk setiap peta dan tidak ada naskah yatim', () => {
  assert.ok(SEKUEL.name && SEKUEL.subtitle);
  for (const m of MAPS) assert.ok(storyFor(m.id), `naskah ${m.id}`);
  assert.deepEqual(Object.keys(STORY).sort(), MAPS.map((m) => m.id).sort());
});

test('isi naskah lengkap dan layak tampil', () => {
  for (const [id, s] of Object.entries(STORY)) {
    assert.ok(s.chapter && s.title, id);
    assert.ok(Array.isArray(s.brief) && s.brief.length >= 2, `${id} briefing`);
    for (const p of s.brief) assert.ok(p.length > 60 && p.length < 700, `${id} paragraf`);
    assert.ok(s.observer.length > 30, `${id} pengamat`);
    assert.ok(s.win.length > 30 && s.lose.length > 20, `${id} penutup`);
    for (const [k, v] of Object.entries(s.stages ?? {})) {
      assert.ok(['attack', 'extract', 'infiltrate', 'defend'].includes(k), `${id} tahap ${k}`);
      assert.ok(v.length < 140, `${id} baris tahap terlalu panjang`);
    }
  }
});

test('narasi sesuai aturan misi: peta berekstraksi punya baris extract', () => {
  for (const m of MAPS) {
    const ex = m.mission.objectives.extract;
    if (ex) assert.ok(storyFor(m.id).stages.extract, `${m.id} extract`);
  }
});
