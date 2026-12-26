// Simpan/muat kampanye (IndexedDB) dan narasi sektor.
import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Database } from '../js/database/Database.js';
import { CampaignRepository, CAMPAIGN_SLOTS } from '../js/campaign/sim/CampaignRepository.js';
import { createCampaign, serializeCampaign, worldOf } from '../js/campaign/sim/State.js';
import { advanceToNext } from '../js/campaign/sim/Campaign.js';
import { autoStaff } from '../js/campaign/sim/Staff.js';
import { describeLog, keySectors, sectorStory, sectorText } from '../js/campaign/Narrative.js';

const run = (st, n) => {
  for (let i = 0; i < n; i++) {
    autoStaff(st, { minChance: 0.5, focus: 'pusat' });
    advanceToNext(st);
  }
  return st;
};

test('kampanye: simpan lalu muat menghasilkan keadaan dan operasi yang sama', async () => {
  const db = await new Database('TEST_CAMPAIGN', 1).open();
  const repo = new CampaignRepository(db);
  const st = run(createCampaign(), 6);
  autoStaff(st, { minChance: 0.4 });
  await repo.save(1, st);
  const loaded = await repo.load(1);
  assert.deepEqual(serializeCampaign(loaded), serializeCampaign(st));
  assert.deepEqual(serializeCampaign(run(loaded, 5)), serializeCampaign(run(st, 5)));
  const list = await repo.list();
  assert.equal(list.length, CAMPAIGN_SLOTS + 1);
  assert.equal(list.find((s) => s.slot === 1).summary.day, (await repo.load(1)).day);
  await repo.delete(1);
  assert.equal(await repo.load(1), null);
  db.close();
});

test('narasi: deterministik, sektor bertetangga tidak identik, log terbaca', () => {
  const st = run(createCampaign(), 20);
  const w = worldOf(st);
  let pairs = 0;
  let same = 0;
  for (let id = 0; id < w.count; id += 3) {
    const a = sectorText(st.seed, id);
    assert.deepEqual(a, sectorText(st.seed, id));
    assert.ok(a.brief[0] && !/undefined|\[object/.test(JSON.stringify(a)), `sektor ${id}`);
    for (const n of w.neighbors[id]) {
      pairs++;
      if (a.brief.join() === sectorText(st.seed, n).brief.join()) same++;
    }
  }
  assert.equal(same, 0, `${same}/${pairs} pasangan identik`);
  assert.ok(keySectors(st.seed).size >= 15);
  for (const e of st.log) assert.ok(!/undefined|NaN/.test(describeLog(st, e)), e.t);
  const story = sectorStory('sector:5', st);
  assert.ok(story.title && story.brief.length && story.win && story.lose);
});
