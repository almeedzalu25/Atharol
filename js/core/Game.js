import * as THREE from 'three';
import { EnemyManager } from '../ai/EnemyManager.js';
import { Database } from '../database/Database.js';
import { PlayerRepository } from '../database/PlayerRepository.js';
import { SaveRepository } from '../database/SaveRepository.js';
import { seedDefaults } from '../database/SeedData.js';
import { WorldRepository } from '../database/WorldRepository.js';
import { WorldEditor } from '../editor/WorldEditor.js';
import { CollisionWorld } from '../player/Collision.js';
import { Player } from '../player/Player.js';
import { PlayerController } from '../player/PlayerController.js';
import { HUD } from '../ui/HUD.js';
import { StoryScreen } from '../ui/StoryScreen.js';
import { SEKUEL, storyFor } from '../campaign/Story.js';
import { sectorStory } from '../campaign/Narrative.js';
import { OrbitalOverlay } from '../ui/OrbitalOverlay.js';
import { Radar } from '../ui/Radar.js';
import { ScoreOverlay } from '../ui/ScoreOverlay.js';
import { AIRSTRIKE, HELI_SEC, Killstreaks, STREAKS, STREAK_ORDER, airstrikeBombs } from '../war/Killstreaks.js';
import { SCORE, ScoreSystem } from '../war/ScoreSystem.js';
import { StreakFx } from '../war/StreakFx.js';
import { FieldFx } from '../war/FieldFx.js';
import { DEFAULT_PERKS, perkMods, sanitizePerks } from '../war/Perks.js';
import { FIELD_UPGRADES, FieldUpgrade, TACTICAL, TacticalKit, flashBlindSeconds, flashPlayerSeconds, smokeBlocks } from '../war/Tactical.js';
import { SUPPORT, SupportKit, SupportSystem } from '../war/Support.js';
import { RADIO, RadioSystem } from '../war/Radio.js';
import { RadioPanel } from '../ui/RadioPanel.js';
import { LoadoutMenu } from '../ui/LoadoutMenu.js';
import { sanitizeLoadout } from '../../weapons/Attachments.js';
import { WEAPON_CATALOG } from '../../weapons/WeaponCatalog.js';
import { ORBITAL, OrbitalFx, OrbitalStrike } from '../war/OrbitalStrike.js';
import { PauseMenu } from '../ui/PauseMenu.js';
import { ResultScreen } from '../ui/ResultScreen.js';
import { SaveMenu } from '../ui/SaveMenu.js';
import { Settings } from '../ui/Settings.js';
import { toast } from '../ui/Toast.js';
import { VehicleManager } from '../vehicles/VehicleManager.js';
import { TerritoryView } from '../war/TerritoryView.js';
import { WarDirector } from '../war/WarDirector.js';
import { categoryLabel } from '../../world/WorldCategories.js';
import { Snowfall } from '../../world/Snowfall.js';
import { ConvoyView } from '../../world/ConvoyView.js';
import { WorldManager } from '../../world/WorldManager.js';
import { WorldNamingSystem } from '../../world/WorldNamingSystem.js';
import { WeaponSystem, eyeOrigin } from '../../weapons/WeaponSystem.js';
import { WeaponView } from '../../weapons/WeaponView.js';
import { Sfx } from './Audio.js';
import { AmmoDrops } from '../ai/AmmoDrops.js';
import { AllyManager, ALLY } from '../ai/AllyManager.js';
import { aimBasis } from '../../weapons/WeaponSystem.js';
import { CONFIG } from './Config.js';
import { DEFAULT_MAP_ID, getMap } from '../campaign/Maps.js';
import { createCampaign, worldOf } from '../campaign/sim/State.js';
import { applyBattle, canPlay, dueDefenses } from '../campaign/sim/Campaign.js';
import { CampaignRepository } from '../campaign/sim/CampaignRepository.js';
import { CampaignScreen } from '../ui/campaign/CampaignScreen.js';
import { Renderer } from './Renderer.js';
import { SceneManager } from './SceneManager.js';

const OVERLAY_STATES = ['menu', 'settings', 'saves', 'loadout', 'editor'];

/** Orkestrator: state, loop (logika tetap 60 Hz + render), sesi permainan (Free Roam / Misi), dan UI. */
export class Game {
  constructor(canvas, uiRoot) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.state = 'loading';
    this.returnState = 'menu';
    this.mode = null; // 'free' | 'war'
    this.director = null;
    this.battle = null; // { sector, defenseId } bila pertempuran bagian dari kampanye
    this.campaign = null;
    this.acc = 0;
    this.last = 0;
    this.fps = 0;
    this._frames = 0;
    this._fpsT = 0;
    this._hudT = 0;
    this._saveT = 0;
    this._hurtT = 0;
    this._enemySfxT = 0;
    this._whizT = 0;
    this._noiseT = 0;
    this._ended = false;
    this._chasePos = new THREE.Vector3();
    this.freeKills = 0;
    this.loadout = { perks: [...DEFAULT_PERKS], field: 'stim', attach: sanitizeLoadout({}, WEAPON_CATALOG) };
    this.runLoadout = this.loadout;
    this.mods = perkMods(DEFAULT_PERKS);
    this._smokeBlock = null;
  }

  async init() {
    this.db = new Database(CONFIG.DB.NAME, CONFIG.DB.VERSION);
    await this.db.open();
    const seed = await seedDefaults(this.db);
    this.repo = new WorldRepository(this.db);
    this.playerRepo = new PlayerRepository(this.db);
    this.saves = new SaveRepository(this.db);
    this.campaigns = new CampaignRepository(this.db);
    try {
      this.campaign = (await this.campaigns.load('auto')) ?? createCampaign();
    } catch (e) {
      console.error(e);
      this.campaign = createCampaign();
      toast('Simpanan otomatis rusak; kampanye baru dibuat.', 'error', 5000);
    }
    this.naming = await new WorldNamingSystem(this.repo).load();
    this.settings = { ...CONFIG.DEFAULT_SETTINGS, ...(await this.playerRepo.getSettings()) };
    this.loadout = this._cleanLoadout(this.settings.loadout);
    this.runLoadout = this.loadout;
    this.mods = perkMods(this.loadout.perks);

    this.renderer = new Renderer(this.canvas);
    this.sceneManager = new SceneManager();
    this.renderer.onResize = (aspect) => this.sceneManager.setAspect(aspect);
    this.sceneManager.setAspect(window.innerWidth / window.innerHeight);
    const scene = this.sceneManager.scene;

    this.collision = new CollisionWorld();
    this.world = new WorldManager({ scene, collision: this.collision, repo: this.repo, onAtmosphere: (a) => this.sceneManager.setAtmosphere(a) });
    await this.world.load(getMap(`sector:${worldOf(this.campaign).pockets[0].hub}`));

    this.player = new Player();
    this.player.reset(this.world.spawn);
    this.controller = new PlayerController(this.player, this.collision, this.canvas);
    this.controller.onLockChange = (locked) => this._onLockChange(locked);
    this.controller.onLockError = () => {
      if (this.state === 'playing') this.setState('paused');
      toast('Pointer lock gagal. Klik Resume lagi untuk melanjutkan.', 'error');
    };

    this.sfx = new Sfx();
    this.weapons = new WeaponSystem({ collision: this.collision });
    this.weaponView = new WeaponView(this.sceneManager.camera, scene);
    this.weaponView.setWeapon(this.weapons.current);
    this._shownWeapon = this.weapons.current.id;
    this.enemies = new EnemyManager(scene, this.collision);
    this.drops = new AmmoDrops(scene);
    this.allies = new AllyManager(scene, this.collision);
    this.allies.onAllyDown = () => {
      if (this.director) this.director.stats.allyLost++;
      this._allyDownCount = (this._allyDownCount ?? 0) + 1;
      if (performance.now() - (this._allyMsgT ?? 0) > 2500) {
        this._allyMsgT = performance.now();
        toast('Sekutu gugur!', 'error', 1400);
        this.radio.say('ELANG-1', 'Prajurit kita gugur! Butuh bala bantuan.', 'warn');
      }
    };
    this.grenadeCount = 3;
    this._sinceHit = 99;
    this._grenadeCd = 0;
    this.vehicles = new VehicleManager(scene, this.collision, this.world.map.vehicles);
    this.orbital = new OrbitalStrike({ collision: this.collision, getBound: () => CONFIG.WORLD.halfBound });
    this.orbitalFx = new OrbitalFx(scene);
    this.score = new ScoreSystem();
    this.streaks = new Killstreaks();
    this.streakFx = new StreakFx(scene);
    this.fieldFx = new FieldFx(scene);
    this.tactical = new TacticalKit();
    this.field = new FieldUpgrade();
    this.supportKit = new SupportKit();
    this.radio = new RadioSystem();
    this.support = new SupportSystem();
    this._smokeBlock = (ax, az, bx, bz) => smokeBlocks(this.fieldFx.smokes, ax, az, bx, bz);
    this._strikes = [];
    this.heli = null;
    this._killSrc = null;
    this.territory = new TerritoryView(scene);

    this.weapons.onHit = (enemy, dmg, head, killed) => {
      this.hud.hitMarker(killed || head);
      this.sfx.hit();
      if (this.director) {
        this.director.stats.hits++;
        if (head) this.director.stats.headshots++;
      }
    };
    this.weapons.onEvent = (ev) => {
      if (ev === 'reload_start') this.sfx.reload();
      else if (ev === 'empty') this.sfx.empty();
      else if (ev === 'switch') this.weaponView.setWeapon(this.weapons.current);
    };
    this.enemies.onKill = (en, head) => {
      this.sfx.kill();
      if (this.mode === 'war') this.drops.maybeDrop(en.pos.x, en.pos.z, en.type);
      if (en._allyKill && this.director) this.director.stats.allyKills++;
      if (this.director) this.director.registerKill(en);
      else this.freeKills++;
      if (this.mode === 'war' && !en._allyKill) {
        const pl = this.player.position;
        this._awardScore(this.score.registerKill({ type: en.type, head: !!head, src: this._killSrc ?? 'gun', dist: Math.hypot(en.pos.x - pl.x, en.pos.z - pl.z) }));
      }
    };

    this._buildUI();
    this.settingsPanel.setValues(this.settings);
    this.applySettings();
    this.weaponView.setVisible(false);

    window.addEventListener('keydown', (e) => e.code === 'Tab' && this.state === 'playing' && e.preventDefault());
    window.addEventListener('beforeunload', () => this.savePlayer());
    document.addEventListener('visibilitychange', () => document.hidden && this.state === 'playing' && this.savePlayer());

    this.mainMenu.setStatus(`Database siap · ${await this.db.count('world_locations')} lokasi tersimpan${seed.seeded ? ' (data awal dibuat)' : ''}`);
    this.setState('menu');
    this.last = performance.now();
    requestAnimationFrame((t) => this._frame(t));
  }

  _buildUI() {
    const root = this.uiRoot;
    this.hud = new HUD(root);
    this.storyUI = new StoryScreen(root);
    this.orbitalUI = new OrbitalOverlay(root);
    this.scoreUI = new ScoreOverlay(root);
    this.radar = new Radar(root);
    this.radioPanel = new RadioPanel(root);
    this.mainMenu = new CampaignScreen(root, {
      game: this,
      repo: this.campaigns,
      onPlaySector: (id, defenseId) => this.startSector(id, defenseId),
      onLoadBattle: () => this.openSaves('menu', false),
      onEditor: () => this.openEditor(),
      onSettings: () => this.openSettings('menu'),
      onLoadout: () => this.openLoadout('menu'),
    });
    this.loadoutMenu = new LoadoutMenu(root, { onChange: (l) => this._onLoadoutChange(l), onBack: () => this.setState('menu') });
    this.pauseMenu = new PauseMenu(root, {
      onResume: () => this.resume(),
      onSave: () => this.openSaves('paused', true),
      onLoad: () => this.openSaves('paused', false),
      onSettings: () => this.openSettings('paused'),
      onQuit: () => this.requestQuit(),
    });
    this.settingsPanel = new Settings(root, { onChange: (patch) => this._onSettingsChange(patch), onBack: () => this.setState(this.returnState) });
    this.saveMenu = new SaveMenu(root, {
      saves: this.saves,
      makeSnapshot: () => this.makeSnapshot(),
      onLoad: (data) => this.applySnapshot(data),
      onBack: () => this.setState(this.returnState),
    });
    this.resultScreen = new ResultScreen(root, { onRetry: () => (this.battle ? this.quitToMenu() : this.startSession('war', this.world.mapId)), onQuit: () => this.quitToMenu(), onExport: () => this.exportStats() });
    this.editor = new WorldEditor(root, {
      repo: this.repo,
      naming: this.naming,
      onClose: async () => {
        await this.world.refreshNames();
        this.mainMenu.setStatus(`Database siap · ${await this.db.count('world_locations')} lokasi tersimpan`);
        this.setState('menu');
      },
    });
  }

  // ---------- State ----------
  setState(next) {
    this.state = next;
    this.mainMenu.el.hidden = next !== 'menu';
    this.pauseMenu.el.hidden = next !== 'paused';
    this.settingsPanel.el.hidden = next !== 'settings';
    this.saveMenu.el.hidden = next !== 'saves';
    this.loadoutMenu.el.hidden = next !== 'loadout';
    this.resultScreen.el.hidden = next !== 'result';
    if (next === 'menu') this.mainMenu.refresh();
    this.hud.el.hidden = next !== 'playing';
    this.orbitalUI?.setVisible(next === 'playing');
    this.scoreUI?.setVisible(next === 'playing' && this.mode === 'war');
    this.radar?.setVisible(next === 'playing' && this.mode === 'war');
    this.canvas.classList.toggle('blurred', OVERLAY_STATES.includes(next));
    this.canvas.hidden = next === 'editor';
    this.weaponView.setVisible(!!this.mode && (next === 'playing' || next === 'paused') && !this.player.vehicle && !this.orbital?.active);
    if (next === 'playing') {
      this.acc = 0;
      this.last = performance.now();
      this.hud.fadeHint();
    }
  }

  // ---------- Sesi permainan ----------
  /** Ganti peta aktif: buang dunia lama, bangun dunia baru, atur langit dan kendaraan. */
  async selectMap(id) {
    const map = getMap(id);
    if (this.world.mapId === map.id) return;
    this.enemies.clear();
    this.drops.clear();
    this.allies.clear();
    this.territory.clear();
    this.player.vehicle = null;
    this.vehicles.dispose();
    await this.world.load(map);
    this._disposeConvoy();
    this.torch?.parent?.remove(this.torch);
    this.torch = null;
    if (map.night) {
      this.torch = new THREE.PointLight(0xcfe0ff, 0.9, 20, 1.5);
      this.sceneManager.scene.add(this.torch);
    }
    this.snowfall?.dispose();
    this._fogFar = null;
    this.snowfall = map.snow ? new Snowfall(this.sceneManager.scene) : map.rain ? new Snowfall(this.sceneManager.scene, 2200, { color: 0xb8d0e6, size: 0.12, fall: 22, fallI: 8, wind: 1, windI: 1.5 }) : null;
    this.vehicles = new VehicleManager(this.sceneManager.scene, this.collision, map.vehicles);
    this.player.reset(this.world.spawn);
  }

  /** Simpan otomatis keadaan kampanye. */
  async saveCampaign() {
    try {
      await this.campaigns.save('auto', this.campaign);
    } catch (e) {
      console.error(e);
      toast('Simpan otomatis gagal.', 'error');
    }
  }

  /** Mainkan sektor langsung. `defenseId` diisi untuk menahan serangan balik. */
  async startSector(sectorId, defenseId = null) {
    const st = this.campaign;
    if (defenseId == null) {
      const why = canPlay(st, sectorId);
      if (why) return toast(why, 'info', 3000);
      if (dueDefenses(st).length) return toast('Ada serangan balik jatuh tempo: selesaikan dulu di tab Operasi.', 'info', 3500);
    } else if (!st.defenses.some((d) => d.id === defenseId)) return toast('Serangan balik itu sudah selesai.', 'info', 2500);
    const mapId = defenseId == null ? `sector:${sectorId}` : `sector:${sectorId}:def`;
    await this._showBriefing(mapId);
    await this.startSession('war', mapId);
    this.battle = { sector: sectorId, defenseId };
  }

  async requestQuit() {
    if (this.battle && !this._ended) {
      if (!window.confirm('Mundur dari pertempuran? Ini dihitung sebagai kekalahan dalam kampanye.')) return;
      this._ended = true;
      await this._reportBattle(false);
    }
    await this.quitToMenu();
  }

  async _reportBattle(won) {
    const b = this.battle;
    if (!b) return null;
    const res = applyBattle(this.campaign, { sector: b.sector, defenseId: b.defenseId, won, stats: this.director?.statsSnapshot() ?? {} });
    await this.saveCampaign();
    return res;
  }

  async startSession(mode, mapId = this.world.mapId) {
    this.battle = null;
    await this.selectMap(mapId);
    this.sfx.unlock();
    this.sfx.setVolume(this.settings.volume);
    this._ended = false;
    this._fogFar = null;
    this._disposeConvoy();
    this.mode = mode;
    this.freeKills = 0;
    this.player.reset(this.world.spawn);
    this.runLoadout = this._cleanLoadout(this.loadout);
    this._applyLoadout();
    this.weapons.infiniteAmmo = mode === 'free';
    this.weapons.resetAmmo();
    this.grenadeCount = this.mods.startNades;
    this.tactical.reset(mode === 'war', this.mods.tacticalStart);
    this.field.reset(mode === 'war', this.runLoadout.field);
    this.supportKit.reset(mode === 'war');
    this.support.clear();
    this.fieldFx.clear();
    this._sinceHit = 99;
    this.drops.clear();
    this.allies.clear();
    this.allies.mode = 'follow';
    this.weapons.index = 0;
    this.weaponView.setWeapon(this.weapons.current);
    this.enemies.clear();
    this.vehicles.reset();
    this.director = null;
    this.territory.clear();
    this._endOrbitalView();
    this.orbital.reset(mode === 'war', 0);
    this.orbitalFx.clear();
    this.score.reset();
    this.streaks.reset(mode === 'war');
    this.scoreUI.clear();
    this.radio.reset();
    this.radioPanel.clear();
    this._clearStreakWorld();
    try {
      await this.world.refreshNames();
      if (mode === 'free') {
        const saved = await this.playerRepo.getPlayer();
        if (saved?.mapId === this.world.mapId && this.player.restore(saved)) toast('Posisi terakhir dipulihkan.', 'info', 2200);
        this.player.health = CONFIG.PLAYER.maxHealth;
      } else {
        const mission = (await this.repo.getMission(this.world.map.missionId)) ?? this.world.map.mission;
        this._createDirector(mission.objectives);
        this.allies.setDesired(this._allyTarget());
        this.allies.spawnGarrison(this.world.map.garrisonPosts());
        this.allies.spawnSquad(4, this.player.position.x, this.player.position.z, this.player.yaw);
      }
    } catch (err) {
      console.error(err);
      toast('Gagal menyiapkan sesi permainan.', 'error');
    }
    this.setState('playing');
    this.controller.lock();
  }

  _createDirector(objectives) {
    this.director = new WarDirector({ objectives, enemies: this.enemies, collision: this.collision });
    this._disposeConvoy();
    if (this.director.convoy) this.convoyView = new ConvoyView(this.sceneManager.scene, this.director.convoy);
    this.territory.build(this.director.points);
    this.territory.update(this.director.points);
    const nameOf = (p) => this.world.locations.get(p.locationId)?.name ?? 'Titik';
    this.director.callbacks = {
      onBanner: (t, kind) => {
        this.hud.banner(t, kind);
        this.radio.say('KOMANDO', t.charAt(0) + t.slice(1).toLowerCase(), kind === 'wave' ? 'warn' : kind === 'ok' ? 'ok' : 'info');
        if (kind === 'wave') this.sfx.wave();
      },
      onWaveClear: () => {
        this.player.health = Math.min(CONFIG.PLAYER.maxHealth, this.player.health + 25);
        this.weapons.resupply(0.5);
        this.grenadeCount = Math.min(this.mods.maxNades, this.grenadeCount + 1);
        this._awardScore(this.score.bonus(SCORE.wave, 'Gelombang Selesai'));
        if (this.supportKit.earn('turret')) this.hud.banner('MENARA MG DIDAPAT — tekan 0', 'ok');
      },
      onPointChange: (p) => {
        if (p.owner === 'player') {
          this._awardScore(this.score.bonus(SCORE.base, 'Base Direbut'));
          if (this.supportKit.earn('drop')) this.hud.banner('SUPPLY DROP DIDAPAT — tekan Z', 'ok');
          this.hud.banner(`TITIK DIREBUT: ${nameOf(p)}`, 'ok');
          this.sfx.capture();
          this.player.health = Math.min(CONFIG.PLAYER.maxHealth, this.player.health + 15);
          this.weapons.resupply(0.25);
        } else if (p.owner === 'enemy') this.hud.banner(`TITIK JATUH: ${nameOf(p)}`, 'wave');
        else if (p.owner === 'neutral') this.hud.banner(`TITIK DIPERTAHANKAN? ${nameOf(p)} direbut kembali`, 'info');
      },
      onDetonate: ({ x, z, radius }) => this._demolitionBlast(x, z, radius),
      onDesignate: ({ x, z }) => this._designatedStrike(x, z),
      onStageChange: () => {
        this._storyStageLine();
        this.player.health = CONFIG.PLAYER.maxHealth;
        this.weapons.resupply(1);
        this.grenadeCount = Math.min(this.mods.maxNades, this.grenadeCount + 2);
      },
      onWin: () => this._endSession(true, `Target ${this.director.killTarget} korban tercapai dan semua base dikuasai.`),
      onLose: (why) => this._endSession(false, why),
    };
  }

  resume() {
    this.setState('playing');
    this.controller.lock();
  }

  _onLockChange(locked) {
    if (!locked && this.state === 'playing') {
      this.setState('paused');
      this.savePlayer();
    }
  }

  async quitToMenu() {
    await this.savePlayer();
    this.controller.unlock();
    this._endOrbitalView();
    this.orbital.reset(false);
    this.orbitalFx.clear();
    this.streaks.reset(false);
    this._clearStreakWorld();
    this.mode = null;
    this.director = null;
    this.battle = null;
    this.territory.clear();
    this.enemies.clear();
    this.drops.clear();
    this.allies.clear();
    this.player.vehicle = null;
    this.vehicles.reset();
    this.support.clear();
    this.fieldFx.clear();
    this.setState('menu');
  }

  _storyKey(mapId) {
    return mapId ?? this.world?.map?.id ?? this.world?.mapId ?? 'default';
  }

  _story(key) {
    return key.startsWith('sector:') ? sectorStory(key, this.campaign) : storyFor(key);
  }

  /** Layar briefing naratif sebelum misi dimulai. */
  async _showBriefing(mapId) {
    const st = this._story(this._storyKey(mapId));
    if (!st) return;
    await this.storyUI.show({ kicker: `${st.kicker ?? SEKUEL.name} · ${st.chapter}`, title: st.title, paras: st.brief, observer: st.observer, button: 'Mulai misi' });
  }

  /** Baris cerita saat tahap misi berganti (muncul sebagai spanduk dan, bila ada, log radio). */
  _storyStageLine() {
    const st = this._story(this._storyKey());
    const line = st?.stages?.[this.director?.stage];
    if (!line) return;
    this.hud.banner(line, 'info');
    this.radio?.say?.('KOMANDO', line, 'info');
  }

  async _endSession(won, reason) {
    if (this._ended) return;
    this._ended = true;
    this.controller.unlock();
    const d = this.director;
    const held = d ? d.points.filter((p) => p.owner === 'player').length : 0;
    this._lastStats = d ? d.statsSnapshot() : null;
    if (d) {
      try {
        await this.playerRepo.saveStats(this._lastStats);
      } catch (e) {
        console.error(e);
      }
    }
    if (won && !String(this.world.mapId).startsWith('sector:')) {
      try {
        await this.repo.updateMission(this.world.map.missionId, { status: 'completed', completedAt: Date.now(), bestKills: d.kills });
      } catch (e) {
        console.error(e);
      }
    }
    const _st = this._story(this._storyKey());
    if (_st) reason = `${reason}\n\n${won ? _st.win : _st.lose}`;
    if (this.battle) {
      const res = await this._reportBattle(won);
      reason += res?.ok
        ? `\n\nKampanye diperbarui. Kerugian Maxetar: ${res.losses.personnel.toLocaleString('id-ID')} personel.`
        : `\n\nHasil tidak dicatat: ${res?.reason ?? ''}`;
    }
    this.setState('result');
    this.resultScreen.show({ won, reason, kills: d?.kills ?? 0, wave: d?.wave ?? 0, total: d?.totalWaves ?? 0, seconds: d?.elapsed ?? 0, points: `${held} / ${d?.points.length ?? 0}`, stats: this._lastStats, score: this.score.score, campaign: !!this.battle });
  }

  /** Unduh statistik misi terakhir sebagai berkas JSON. */
  exportStats() {
    const data = this._lastStats ?? this.director?.statsSnapshot();
    if (!data) return toast('Belum ada statistik.', 'info', 2000);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `atharol-statistik-${Date.now()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async openEditor() {
    this.setState('editor');
    await this.editor.open();
  }

  // ---------- Perlengkapan (perk, field upgrade, gunsmith) ----------
  _cleanLoadout(l) {
    return { perks: sanitizePerks(l?.perks), field: FIELD_UPGRADES[l?.field] ? l.field : 'stim', attach: sanitizeLoadout(l?.attach, WEAPON_CATALOG) };
  }

  openLoadout(from) {
    this.returnState = from;
    this.setState('loadout');
    this.loadoutMenu.open(this.loadout);
  }

  _onLoadoutChange(l) {
    this.loadout = this._cleanLoadout(l);
    this._onSettingsChange({ loadout: this.loadout });
  }

  /** Pasang perk + attachment dari `runLoadout` ke sistem permainan (sebelum resetAmmo). */
  _applyLoadout() {
    const L = this.runLoadout;
    this.mods = perkMods(L.perks);
    this.weapons.setLoadout(L.attach);
    this.weapons.setMods(this.mods);
    this.drops.dropMul = this.mods.dropMul;
    this.player.drainMul = this.mods.drainMul;
    this.player.staminaRegenMul = this.mods.staminaRegenMul;
    this.player.speedMul = 1;
  }

  openSettings(from) {
    this.returnState = from;
    this.setState('settings');
  }

  async openSaves(from, canSave) {
    this.returnState = from;
    this.setState('saves');
    await this.saveMenu.open(canSave);
  }

  // ---------- Simpan / muat ----------
  makeSnapshot() {
    const p = this.player;
    const zone = this.world.getZoneAt(p.position.x, p.position.z);
    const d = this.director;
    return {
      snapshot: {
        mode: this.mode,
        mapId: this.world.mapId,
        player: { ...p.serialize(), vehicleId: p.vehicle?.id ?? null },
        weapons: this.weapons.serialize(),
        vehicles: this.vehicles.serialize(),
        war: d ? d.serialize() : null,
        freeKills: this.freeKills,
        grenades: this.grenadeCount,
        allies: this.allies.serialize(),
        orbital: this.orbital.serialize(),
        score: this.score.serialize(),
        streaks: this.streaks.serialize(),
        tactical: this.tactical.serialize(),
        field: this.field.serialize(),
        support: this.supportKit.serialize(),
        radio: this.radio.serialize(),
        loadout: this.runLoadout,
        battle: this.battle,
      },
      summary: {
        mode: this.mode,
        zoneName: zone?.name ?? '—',
        locationId: zone?.id ?? null,
        health: p.health,
        wave: d?.wave ?? 0,
        totalWaves: d?.totalWaves ?? 0,
        kills: d?.kills ?? this.freeKills,
        pointsHeld: d ? d.points.filter((x) => x.owner === 'player').length : 0,
        pointsTotal: d?.points.length ?? 0,
      },
    };
  }

  async applySnapshot(data) {
    await this.selectMap(data.mapId ?? DEFAULT_MAP_ID);
    this.battle = data.battle && Number.isInteger(data.battle.sector) ? { sector: data.battle.sector, defenseId: data.battle.defenseId ?? null } : null;
    this.sfx.unlock();
    this.sfx.setVolume(this.settings.volume);
    await this.world.refreshNames();
    this._ended = false;
    this.mode = data.mode;
    this.freeKills = data.freeKills ?? 0;
    this.runLoadout = this._cleanLoadout(data.loadout ?? this.loadout);
    this._applyLoadout();
    this.grenadeCount = Number.isFinite(data.grenades) ? data.grenades : this.mods.startNades;
    this.tactical.reset(data.mode === 'war', this.mods.tacticalStart);
    this.tactical.restore(data.tactical);
    this.field.reset(data.mode === 'war', this.runLoadout.field);
    this.field.restore(data.field);
    this.supportKit.reset(data.mode === 'war');
    this.supportKit.restore(data.support);
    this.radio.restore(data.radio);
    this.support.clear();
    this.fieldFx.clear();
    this._sinceHit = 99;
    this.drops.clear();
    this.weapons.infiniteAmmo = data.mode === 'free';
    this.enemies.clear();
    this.drops.clear();
    this.allies.clear();
    this.territory.clear();
    this.director = null;
    this._endOrbitalView();
    this.orbital.reset(data.mode === 'war', 0);
    this.orbitalFx.clear();
    this.orbital.restore(data.orbital);
    this.score.reset();
    this.score.restore(data.score);
    this.streaks.reset(data.mode === 'war');
    this.streaks.restore(data.streaks);
    this.scoreUI.clear();
    this._clearStreakWorld();
    this.vehicles.reset();
    this.player.reset(this.world.spawn);
    this.player.restore(data.player);
    this.weapons.resetAmmo();
    this.weapons.restore(data.weapons);
    this.weaponView.setWeapon(this.weapons.current);
    this.vehicles.restore(data.vehicles);
    if (data.mode === 'war') {
      const mission = (await this.repo.getMission(this.world.map.missionId)) ?? this.world.map.mission;
      this._createDirector(mission.objectives);
      this.director.restore(data.war);
      this.territory.update(this.director.points);
      if (!this.allies.restore(data.allies)) {
        this.allies.spawnGarrison(this.world.map.garrisonPosts());
        this.allies.spawnSquad(4, this.player.position.x, this.player.position.z, this.player.yaw);
      } else if (!this.allies.posts.length) this.allies.posts = this.world.map.garrisonPosts();
      this.allies.setDesired(this._allyTarget());
    }
    const veh = data.player.vehicleId ? this.vehicles.byId(data.player.vehicleId) : null;
    if (veh) {
      this.player.vehicle = veh;
      veh.setOccupied(true);
    }
    this.setState('playing');
    this.controller.lock();
    toast('Permainan dimuat.', 'ok', 2200);
  }

  // ---------- Pengaturan & penyimpanan pemain ----------
  _onSettingsChange(patch) {
    this.settings = { ...this.settings, ...patch };
    this.applySettings();
    clearTimeout(this._settingsTimer);
    this._settingsTimer = setTimeout(() => {
      this.playerRepo.saveSettings(this.settings).catch((e) => {
        console.error(e);
        toast('Pengaturan gagal disimpan.', 'error');
      });
    }, 300);
  }

  applySettings() {
    const s = this.settings;
    this.controller.sensitivity = s.mouseSensitivity;
    this.controller.invertY = s.invertY;
    this.sceneManager.setFov(s.fov);
    this._fov = s.fov;
    this.sceneManager.setShadows(s.shadows);
    this.renderer.setRenderScale(s.renderScale);
    this.sfx.setVolume(s.volume);
  }

  async savePlayer() {
    if (this.mode !== 'free') return; // posisi terakhir hanya untuk Free Roam; misi memakai Save Game
    try {
      await this.playerRepo.savePlayer({ ...this.player.serialize(), mapId: this.world.mapId });
    } catch (e) {
      console.warn('Gagal menyimpan data pemain', e);
    }
  }

  // ---------- Logika per langkah tetap ----------
  /** Sudut relatif (radian) dari arah pandang pemain ke titik `from`; 0 = depan, positif = kanan layar. */
  _bearingTo(from) {
    const p = this.player;
    const a = Math.atan2(-(from.x - p.position.x), -(from.z - p.position.z));
    let rel = a - p.yaw;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    return -rel;
  }

  _damagePlayer(n, direct = false, from = null, kind = 'enemy') {
    const p = this.player;
    if (p.health <= 0) return;
    n *= this.mods.dmgTaken;
    if (this.director) this.director.stats.damageTaken += n;
    this._sinceHit = 0;
    p.health = Math.max(0, p.health - (p.vehicle && !direct ? n * 0.5 : n));
    this.hud.damageFlash();
    if (from) this.hud.indicator(this._bearingTo(from), kind === 'grenade' ? 'grenade' : 'enemy');
    if (!p.vehicle) {
      const k = Math.min(0.03, 0.004 + n * 0.0007);
      p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch + (Math.random() - 0.3) * k));
      p.yaw += (Math.random() - 0.5) * k * 1.4;
    }
    if (performance.now() - this._hurtT > 180) {
      this._hurtT = performance.now();
      this.sfx.hurt();
    }
  }

  _interact() {
    const p = this.player;
    if (p.vehicle) {
      const v = p.vehicle;
      const e = v.exitPosition();
      p.position.set(e.x, v.pos.y, e.z);
      p.prevPosition.copy(p.position);
      this.collision.resolve(p.position, CONFIG.PLAYER.radius, CONFIG.PLAYER.height, CONFIG.PLAYER.stepHeight);
      v.setOccupied(false);
      p.vehicle = null;
      p.velocity.set(0, 0, 0);
      this.weaponView.setVisible(true);
    } else {
      const v = this.vehicles.nearest(p.position.x, p.position.z);
      if (v) {
        v.setOccupied(true);
        p.vehicle = v;
        this.weaponView.setVisible(false);
      }
    }
  }

  _driveStep(dt) {
    const p = this.player;
    const v = p.vehicle;
    const k = this.controller.keys;
    const { crash } = v.drive(dt, (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0), (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), k.has('Space'));
    if (crash > 8) this._damagePlayer((crash - 8) * 2, true);
    if (this.mode === 'war') {
      this._killSrc = 'vehicle';
      this.vehicles.runOver(v, this.enemies.alive);
      this._killSrc = null;
    }
    p.prevPosition.copy(p.position);
    p.position.set(v.pos.x, v.pos.y, v.pos.z);
    p.yaw = v.yaw;
    p.velocity.set(0, 0, 0);
    p.onGround = true;
    p.sprinting = false;
    p.stamina = Math.min(CONFIG.PLAYER.maxStamina, p.stamina + CONFIG.PLAYER.staminaRegen * dt);
  }

  _onShot(s) {
    const p = this.player;
    this.sfx.shot(s.type, s.suppressed ? 0.35 : 1);
    if (this.director) this.director.stats.shotsFired++;
    this.weaponView.kick();
    p.pitch = Math.max(-1.5, Math.min(1.5, p.pitch + s.recoilPitch));
    p.yaw += s.recoilYaw;
    const from = this.weaponView.muzzleWorld();
    if (this.mode === 'war') {
      const noise = { rifle: 85, smg: 65, pistol: 45, shotgun: 80, sniper: 120 }[s.type] ?? 70;
      this.enemies.hearNoise(p.position.x, p.position.z, noise * (s.noise ?? 1) * this.mods.shotNoiseMul);
    }
    for (const e of s.ends) {
      this.weaponView.tracer(from, e);
      if (e.hitWall) this.weaponView.impact(e);
      else if (e.hitEnemy) this.weaponView.impact(e, 0xb02a1e);
      if (this.mode === 'war' && !e.hitEnemy) this.enemies.suppressNear(e.x, e.y, e.z, 3.2);
    }
  }

  /** Suara langkah/kendaraan pemain terdengar musuh di dekatnya. */
  _stepNoise(dt) {
    const p = this.player;
    this._noiseT -= dt;
    if (this._noiseT > 0) return;
    if (p.vehicle) {
      if (Math.abs(p.vehicle.speed) > 3) {
        this._noiseT = 0.8;
        this.enemies.hearNoise(p.position.x, p.position.z, 45);
      }
    } else if (p.sprinting && p.horizontalSpeed > 6 && !this.field.silent()) {
      this._noiseT = 0.5;
      this.enemies.hearNoise(p.position.x, p.position.z, 14 * this.mods.stepNoiseMul);
    }
  }

  /** Jumlah sekutu yang diinginkan: 4 awal, +2 per base tambahan yang dikuasai (maks. 10). */
  _allyTarget() {
    const held = this.director ? this.director.points.filter((x) => x.owner === 'player').length : 1;
    return Math.min(ALLY.maxPool, 4 + 2 * Math.max(0, held - 1));
  }

  _orderAllies() {
    if (this.allies.squadCount === 0) return toast('Tidak ada pasukan serbu.', 'info', 1000);
    const p = this.player;
    const mode = this.allies.toggleOrder({ x: p.position.x, z: p.position.z, yaw: p.yaw });
    this.hud.banner(mode === 'hold' ? 'SEKUTU: TAHAN POSISI' : 'SEKUTU: IKUTI SAYA', 'info');
  }

  _stepAllies(dt) {
    const p = this.player;
    const d = this.director;
    this.allies.setDesired(this._allyTarget());
    // titik bala bantuan: base milik pemain terdekat dengan pemain (jangan terlalu dekat agar tak muncul di depan hidung)
    let spawnPoint = null;
    let best = Infinity;
    for (const pt of d.points) {
      if (pt.owner !== 'player') continue;
      const dist = Math.hypot(pt.center[0] - p.position.x, pt.center[1] - p.position.z);
      if (dist < best) {
        best = dist;
        spawnPoint = { x: pt.center[0], z: pt.center[1] };
      }
    }
    this.allies.update(dt, {
      player: { x: p.position.x, y: p.position.y, z: p.position.z, yaw: p.yaw },
      enemies: this.enemies.alive,
      spawnPoint,
      onShot: (from, to, info) => {
        this.weaponView.tracer(from, to, info?.kind === 'sniper' ? 0xffffff : 0x8fdcff);
        const now = performance.now();
        if (now - (this._allySfxT ?? 0) > 60) {
          this._allySfxT = now;
          const dd = Math.hypot(from.x - p.position.x, from.z - p.position.z);
          this.sfx.enemyShot(dd, info?.kind === 'sniper' ? 'sniper' : 'rifleman');
        }
      },
      onEnemyShot: (from, to, dist, type) => {
        this.weaponView.tracer(from, to, 0xff7a55);
        const now = performance.now();
        if (now - (this._enemyAllySfxT ?? 0) > 70) {
          this._enemyAllySfxT = now;
          this.sfx.enemyShot(Math.hypot(from.x - p.position.x, from.z - p.position.z), type);
        }
      },
      garrisonOK: !!d.homePoint && d.homePoint.owner === 'player',
      onReinforce: () => this.hud.banner('BALA BANTUAN SEKUTU TIBA', 'ok'),
    });
  }

  /** Lempar granat ke arah bidik (G). */
  _throwGrenade() {
    const p = this.player;
    if (p.vehicle || p.health <= 0 || this._grenadeCd > 0) return;
    if (this.grenadeCount <= 0) return toast('Granat EMP habis.', 'info', 900);
    const { f } = aimBasis(p.yaw, p.pitch + 0.12);
    const o = eyeOrigin(p);
    const spd = 17;
    const ok = this.enemies.grenades.throwVel({ x: o.x + f.x * 0.5, y: o.y - 0.15, z: o.z + f.z * 0.5 }, { x: f.x * spd, y: f.y * spd + 2.5, z: f.z * spd }, { fuse: 2.2, radius: 7, dmg: 130 });
    if (!ok) return;
    this.grenadeCount--;
    this._grenadeCd = 0.8;
    this.sfx.grenadeBeep();
    this.weaponView.kick();
  }

  /** Ledakan granat pemain: melukai musuh (terhalang dinding) dan pemain bila terlalu dekat. */
  _playerBlast(pos, radius, dmg) {
    this.sfx.boom(0);
    const p = this.player;
    let killedAny = false;
    this._killSrc = 'grenade';
    for (const e of this.enemies.alive) {
      const dx = e.pos.x - pos.x;
      const dy = e.pos.y + 1 - pos.y;
      const dz = e.pos.z - pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d >= radius) continue;
      if (d > 1.5) {
        const t = this.collision.raycast(pos.x, pos.y + 0.3, pos.z, dx / d, (dy - 0.3) / d, dz / d, d);
        if (t < d - 0.5) continue;
      }
      const hurt = Math.max(15, dmg * (1 - d / radius));
      e.takeDamage(hurt, true);
      this.hud.hitMarker(!e.alive);
      if (!e.alive) killedAny = true;
      if (this.director) this.director.stats.hits++;
    }
    this._killSrc = null;
    void killedAny;
    this.enemies.alertAt(pos.x, pos.z, 45);
    const d = Math.hypot(p.position.x - pos.x, p.position.y + 1 - pos.y, p.position.z - pos.z);
    if (d < radius * 0.75) this._damagePlayer(Math.max(8, dmg * 0.5 * (1 - d / (radius * 0.75))), false, pos, 'grenade');
  }

  // ---------- Granat taktis & field upgrade ----------
  /** Lempar granat taktis terpilih (H). */
  _throwTactical() {
    const p = this.player;
    if (p.vehicle || p.health <= 0 || this._grenadeCd > 0 || this._ended) return;
    if (!this.tactical.canThrow()) return toast(`${TACTICAL[this.tactical.sel].name} habis.`, 'info', 900);
    const kind = this.tactical.consume();
    const def = TACTICAL[kind];
    const { f } = aimBasis(p.yaw, p.pitch + 0.12);
    const o = eyeOrigin(p);
    const spd = 16;
    const ok = this.enemies.grenades.throwVel({ x: o.x + f.x * 0.5, y: o.y - 0.15, z: o.z + f.z * 0.5 }, { x: f.x * spd, y: f.y * spd + 2.5, z: f.z * spd }, { fuse: def.fuse, radius: def.radius ?? 7, dmg: 0, kind });
    if (!ok) {
      this.tactical.add(kind);
      return;
    }
    this._grenadeCd = 0.8;
    this.sfx.grenadeBeep();
    this.weaponView.kick();
  }

  /** Efek granat taktis saat sumbunya habis: flashbang membutakan musuh dan pemain (bila menghadap), asap menutup pandangan. */
  _tacticalBlast(kind, pos) {
    const p = this.player;
    if (kind === 'smoke') {
      this.fieldFx.addSmoke(pos.x, Math.max(0, pos.y - 0.1), pos.z, TACTICAL.smoke.radius, TACTICAL.smoke.duration);
      this.sfx.smokePop();
      return;
    }
    let blinded = 0;
    for (const e of this.enemies.alive) {
      const dx = e.pos.x - pos.x;
      const dy = e.pos.y + 1.2 - (pos.y + 0.3);
      const dz = e.pos.z - pos.z;
      const d = Math.hypot(dx, dy, dz) || 1e-6;
      if (d >= TACTICAL.flash.radius) continue;
      const clear = d < 1.5 || this.collision.raycast(pos.x, pos.y + 0.3, pos.z, dx / d, dy / d, dz / d, d) >= d - 0.5;
      const sec = flashBlindSeconds(d, clear);
      if (sec > 0) {
        e.blindT = Math.max(e.blindT ?? 0, sec);
        blinded++;
      }
    }
    const eye = eyeOrigin(p);
    const ex = pos.x - eye.x;
    const ey = pos.y + 0.3 - eye.y;
    const ez = pos.z - eye.z;
    const dist = Math.hypot(ex, ey, ez) || 1e-6;
    const clearP = dist < 1.5 || this.collision.raycast(eye.x, eye.y, eye.z, ex / dist, ey / dist, ez / dist, dist) >= dist - 0.5;
    const { f } = aimBasis(p.yaw, p.pitch);
    const dot = (f.x * ex + f.y * ey + f.z * ez) / dist;
    const white = flashPlayerSeconds(dist, dot, clearP);
    if (white > 0) this.hud.whiteout(white);
    this.sfx.flashbang(dist);
    this.enemies.alertAt(pos.x, pos.z, 20);
    if (blinded > 0) this.hud.banner(`${blinded} MUSUH TERBUTA`, 'ok');
  }

  _fieldState() {
    const f = this.field;
    if (f.active) return `Aktif ${Math.ceil(f.activeT)} dtk`;
    if (f.charge >= 1) return 'SIAP';
    return `${Math.floor(f.charge * 20) * 5}%`;
  }

  /** Aktifkan field upgrade (X). */
  _useField() {
    const p = this.player;
    if (p.health <= 0 || this._ended || p.vehicle) return;
    const def = this.field.activate();
    if (!def) return toast(this.field.active ? `${this.field.def.name} masih aktif.` : `${this.field.def.name} sedang diisi ulang (${this._fieldState()}).`, 'info', 1100);
    if (def.id === 'stim') {
      p.health = Math.min(CONFIG.PLAYER.maxHealth, p.health + def.heal);
      this.sfx.stim();
      this.hud.banner('STIM AKTIF — pulih dan lebih cepat', 'ok');
    } else {
      this.sfx.capture();
      this.hud.banner('SENYAP TOTAL — musuh sulit melihat Anda', 'ok');
    }
  }

  // ---------- Dukungan lapangan: supply drop & menara MG ----------
  _callSupplyDrop() {
    const p = this.player;
    if (p.vehicle || p.health <= 0 || this._ended) return;
    if (this._airLocked('Supply drop')) return;
    if (!this.supportKit.has('drop')) return toast('Supply drop habis. Rebut base untuk mendapat lagi.', 'info', 1400);
    const aim = this._aimGround();
    if (!aim) return toast('Bidik ke tanah untuk menandai lokasi.', 'info', 1300);
    const d = Math.hypot(aim.x - p.position.x, aim.z - p.position.z);
    if (d > 90) return toast('Lokasi terlalu jauh (maks. 90 m).', 'info', 1300);
    this.supportKit.consume('drop');
    this.support.dropCrate(aim.x, aim.z);
    this.hud.banner('SUPPLY DROP DALAM PERJALANAN — ambil dengan mendekat', 'ok');
    this.sfx.orbitalLaunch();
  }

  _placeTurret() {
    const p = this.player;
    if (p.vehicle || p.health <= 0 || this._ended) return;
    if (!this.supportKit.has('turret')) return toast('Menara MG habis. Selesaikan gelombang untuk mendapat lagi.', 'info', 1400);
    const aim = this._aimGround();
    if (!aim) return toast('Bidik ke tanah untuk memasang menara.', 'info', 1300);
    const d = Math.hypot(aim.x - p.position.x, aim.z - p.position.z);
    if (d < SUPPORT.turret.minPlace) return toast('Terlalu dekat untuk memasang menara.', 'info', 1300);
    if (d > SUPPORT.turret.maxPlace) return toast(`Terlalu jauh (maks. ${SUPPORT.turret.maxPlace} m).`, 'info', 1300);
    const t = this.support.placeTurret(aim.x, aim.z, p.yaw);
    if (!t) return toast(`Maksimal ${SUPPORT.turret.maxActive} menara aktif.`, 'info', 1300);
    this.supportKit.consume('turret');
    this.hud.banner(`MENARA MG TERPASANG — aktif ${SUPPORT.turret.life} dtk`, 'ok');
    this.sfx.capture();
  }

  _stepSupport(dt) {
    const p = this.player;
    this.field.update(dt);
    p.speedMul = this.field.speedMul();
    this.support.update(dt, {
      enemies: this.enemies.alive,
      collision: this.collision,
      player: { x: p.position.x, z: p.position.z },
      canPick: !p.vehicle && p.health > 0,
      onLand: (c) => {
        this.sfx.supplyLand();
        this.enemies.hearNoise(c.x, c.z, 20);
      },
      onPickup: () => {
        this.weapons.resupply(1);
        this.grenadeCount = Math.max(this.grenadeCount, this.mods.startNades);
        this.tactical.refill(Math.max(3, this.mods.tacticalStart));
        p.health = Math.min(CONFIG.PLAYER.maxHealth, p.health + SUPPORT.crate.heal);
        this.sfx.capture();
        this.hud.banner('SUPPLY DROP DIAMBIL — amunisi, granat, dan HP dipulihkan', 'ok');
      },
      onFire: (t, e, hit) => {
        const from = this.fieldFx.muzzle(t);
        const to = new THREE.Vector3(e.pos.x, e.pos.y + 1.1, e.pos.z);
        if (hit) {
          this._killSrc = 'turret';
          e.takeDamage(SUPPORT.turret.dmg, false);
          this._killSrc = null;
        } else {
          to.x += (Math.random() - 0.5) * 3;
          to.y += (Math.random() - 0.5) * 1.5;
          to.z += (Math.random() - 0.5) * 3;
        }
        this.fieldFx.fireFlash(t);
        this.weaponView.tracer(from, to, 0xffd070);
        const now = performance.now();
        if (now - (this._turretSfxT ?? 0) > 70) {
          this._turretSfxT = now;
          this.sfx.turretShot(Math.hypot(t.x - p.position.x, t.z - p.position.z));
        }
        if (now - (t.noiseAt ?? 0) > 1200) {
          t.noiseAt = now;
          this.enemies.hearNoise(t.x, t.z, 40);
        }
      },
      onExpire: () => this.hud.banner('MENARA MG HABIS', 'info'),
    });
    this.fieldFx.update(dt, this.support.turrets);
    this.fieldFx.syncCrates(this.support.crates, performance.now() / 1000);
    this.fieldFx.syncTurrets(this.support.turrets);
  }

  // ---------- Skor & rentetan (killstreak) ----------
  _awardScore(res) {
    if (!res) return;
    this.scoreUI.show(res);
    if (this.director) {
      this.director.stats.score = this.score.score;
      this.director.stats.medals = this.score.medals;
    }
    for (const id of this.streaks.addPoints(res.pts)) {
      if (id === 'orbital') this.orbital.stock = Math.min(2, this.orbital.stock + 1);
      this.hud.banner(`${STREAKS[id].name.toUpperCase()} SIAP — tekan ${STREAKS[id].label}`, 'ok');
      this.sfx.capture();
    }
  }

  _clearStreakWorld() {
    this._strikes = [];
    this.heli = null;
    this._killSrc = null;
    this.streakFx?.clear();
  }

  _useUav() {
    const p = this.player;
    if (p.health <= 0 || this._ended) return;
    if (!this.streaks.consume('uav')) return toast('UAV belum siap.', 'info', 1100);
    this.streaks.activateUav();
    if (this.director) this.director.stats.streaksUsed++;
    this.hud.banner('UAV AKTIF — musuh terlihat di radar', 'ok');
    this.sfx.orbitalLaunch();
  }

  /** Titik tanah yang dibidik pemain (sinar dari mata), atau null. */
  _aimGround() {
    const p = this.player;
    const { f } = aimBasis(p.yaw, p.pitch);
    const o = eyeOrigin(p);
    const t = this.collision.raycast(o.x, o.y, o.z, f.x, f.y, f.z, 300);
    if (Number.isFinite(t)) return { x: o.x + f.x * t, z: o.z + f.z * t };
    if (f.y < -0.01) {
      const tg = -o.y / f.y;
      if (tg <= 300) return { x: o.x + f.x * tg, z: o.z + f.z * tg };
    }
    return null;
  }

  /** Misi infiltrasi: selama baterai AA aktif, dukungan udara (serangan udara, heli, rudal orbital, supply drop) terkunci. */
  _airLocked(label) {
    if (this.mode === 'war' && this.director?.stage === 'infiltrate' && this.director.cfg.airLock !== false) {
      toast(`${label} terkunci: baterai AA musuh masih aktif (${this.director.sabotageProgress.done}/${this.director.sabotageProgress.total} hancur).`, 'info', 2200);
      return true;
    }
    return false;
  }

  _mmss(sec) {
    if (sec == null) return '--:--';
    const t = Math.max(0, Math.ceil(sec));
    return `${String((t / 60) | 0).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
  }

  _convoyLine(d, nameOf) {
    const c = d.convoy;
    const h = c.head;
    const dist = Math.round(Math.hypot(h.x - this.player.position.x, h.z - this.player.position.z));
    const wait = c.waitingFor ? nameOf({ locationId: c.waitingFor }) : '';
    const st = { gate: `Konvoi menunggu: rebut ${wait}`, contact: 'Konvoi DISERANG — bantu!', leash: 'Konvoi menunggu kamu mendekat', moving: 'Konvoi bergerak', ready: 'Konvoi siap', arrived: 'Konvoi tiba' }[c.status] ?? '';
    return `${st}  ·  ${dist} m dari konvoi`;
  }

  _disposeConvoy() {
    this.convoyView?.dispose();
    this.convoyView = null;
  }

  /** Pengali jarak pandang musuh akibat badai/malam (1 = normal). */
  _blizzardSight() {
    const ns = this.director?.cfg?.nightSight;
    if (ns && this.mode === 'war') return ns;
    const b = this.director?.cfg?.blizzard;
    if (!b || this.mode !== 'war') return 1;
    return this.director.stage === 'infiltrate' ? b.sightMul : Math.min(1, b.sightMul + 0.3);
  }

  /** Kabut & salju mengikuti tahap misi (badai pekat saat infiltrasi, mereda bertahap tiap baterai hancur). */
  _stepBlizzard(dt) {
    const sn = this.snowfall;
    if (!sn) return;
    const b = this.director?.cfg?.blizzard;
    let level = 0.6;
    let far = this.world.map.atmosphere.fogFar;
    if (b && this.mode === 'war') {
      const sp = this.director.sabotageProgress;
      const frac = this.director.stage === 'infiltrate' ? (sp.total ? sp.done / sp.total : 0) * 0.6 : 1;
      far = b.fogFar + (this.world.map.atmosphere.fogFar - b.fogFar) * frac;
      level = 1 - 0.55 * frac;
    }
    this._fogFar = this._fogFar == null ? far : this._fogFar + (far - this._fogFar) * Math.min(1, dt * 0.6);
    if (!this.orbital.active) this.sceneManager.scene.fog.far = this._fogFar;
    sn.setIntensity(level);
    sn.update(dt, this.orbital.active ? this.orbital.pos : this.player.position);
  }

  _useAirstrike() {
    const p = this.player;
    if (p.vehicle || p.health <= 0 || this._ended) return;
    if (this._airLocked('Serangan gunship')) return;
    if (!this.streaks.has('airstrike')) return toast('Serangan gunship belum siap.', 'info', 1100);
    const aim = this._aimGround();
    if (!aim) return toast('Bidik ke tanah untuk menandai target.', 'info', 1400);
    if (Math.hypot(aim.x - p.position.x, aim.z - p.position.z) < 65) return toast('Target terlalu dekat (minimal 65 m).', 'info', 1600);
    this.streaks.consume('airstrike');
    if (this.director) this.director.stats.streaksUsed++;
    const dir = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };
    const bombs = airstrikeBombs(aim.x, aim.z, dir.x, dir.z).map((b) => ({ ...b, done: false }));
    this._strikes.push({ t: 0, bombs, x: aim.x, z: aim.z });
    const half = ((AIRSTRIKE.bombs - 1) / 2) * AIRSTRIKE.spacing;
    this.streakFx.showMarker(aim.x, aim.z, dir.x, dir.z);
    this.streakFx.startJets(aim.x, aim.z, dir.x, dir.z, AIRSTRIKE.delay - (380 - half) / AIRSTRIKE.jetSpeed, 760 / AIRSTRIKE.jetSpeed);
    this.hud.banner('SERANGAN GUNSHIP DITANDAI — menjauh dari target!', 'wave');
    this.sfx.orbitalLaunch();
  }

  _airstrikeBlast(x, z) {
    const p = this.player;
    this.streakFx.explode(x, 0, z, AIRSTRIKE.radius);
    const near = Math.hypot(p.position.x - x, p.position.z - z);
    this.sfx.boom(near);
    this._killSrc = 'airstrike';
    for (const e of this.enemies.alive) {
      const d = Math.hypot(e.pos.x - x, e.pos.y - 0.5, e.pos.z - z);
      if (d >= AIRSTRIKE.radius) continue;
      e.takeDamage(d <= AIRSTRIKE.killRadius ? 9999 : AIRSTRIKE.dmg * (1 - (d - AIRSTRIKE.killRadius) / (AIRSTRIKE.radius - AIRSTRIKE.killRadius)) * 0.6, true);
    }
    this._killSrc = null;
    this.enemies.alertAt(x, z, 70);
    this.allies.blast({ x, y: 1, z }, AIRSTRIKE.radius, AIRSTRIKE.dmg);
    if (near < AIRSTRIKE.selfRadius) this._damagePlayer(near < AIRSTRIKE.killRadius ? 999 : 55 * (1 - near / AIRSTRIKE.selfRadius), false, { x, y: 1, z }, 'grenade');
    if (near < 50) this._shakeT = Math.max(this._shakeT ?? 0, 0.5);
  }

  /** Ledakan bom pembongkar (Misi 7): menewaskan semua yang dekat, melukai berat pemain di dalam radius. */
  _demolitionBlast(x, z, radius = 30) {
    const p = this.player;
    for (let i = 0; i < 6; i++) this.streakFx.explode(x + (Math.random() - 0.5) * radius * 0.9, 0, z + (Math.random() - 0.5) * radius * 0.9, radius * 0.45);
    const near = Math.hypot(p.position.x - x, p.position.z - z);
    this.sfx.boom(near);
    this._killSrc = 'demolition';
    for (const e of this.enemies.alive) {
      if (Math.hypot(e.pos.x - x, e.pos.z - z) < radius) e.takeDamage(9999, true);
    }
    this._killSrc = null;
    this.enemies.alertAt(x, z, 90);
    this.allies.blast({ x, y: 1, z }, radius, 400);
    if (near < radius) this._damagePlayer(near < radius * 0.5 ? 999 : 80 * (1 - near / radius) + 30, false, { x, y: 1, z }, 'grenade');
    this._shakeT = Math.max(this._shakeT ?? 0, near < 120 ? 0.9 : 0.3);
  }

  /** Serangan udara hasil pemanduan (Misi 8): lima ledakan beruntun di situs target. */
  _designatedStrike(x, z) {
    const offs = [[0, 0], [10, 6], [-10, -6], [6, -12], [-6, 12]];
    offs.forEach(([dx, dz], i) => setTimeout(() => { if (!this._ended) this._airstrikeBlast(x + dx, z + dz); }, 700 + i * 350));
    this.sfx.orbitalLaunch();
  }

  _radioCmd(cmd) {
    const p = this.player;
    const pos = { x: p.position.x, z: p.position.z };
    const wait = (k) => toast(`Radio ${k} belum siap (${Math.ceil(this.radio.cd[k])} dtk).`, 'info', 1200);
    if (cmd === 'sitrep') {
      if (!this.radio.sitrep(pos, this.enemies.alive)) return wait('laporan');
    } else if (cmd === 'spot') {
      if (!this.radio.spot(pos, p.yaw, this.enemies.alive)) return wait('penandaan');
    } else if (cmd === 'mortar') {
      const r = this.radio.mortar(pos, this._aimGround());
      if (r === 'no_aim') return toast('Bidik ke tanah untuk menandai sasaran mortir.', 'info', 1400);
      if (r === 'cooldown') return wait('mortar');
      if (r === 'too_close') return toast(`Sasaran terlalu dekat (minimal ${RADIO.mortar.minDist} m).`, 'info', 1500);
      if (r === 'too_far') return toast(`Sasaran terlalu jauh (maksimal ${RADIO.mortar.maxDist} m).`, 'info', 1500);
      if (this.director) this.director.stats.streaksUsed++;
    }
    this.radioPanel.show(false);
  }

  _mortarBlast(x, z) {
    const M = RADIO.mortar;
    const p = this.player;
    this.streakFx.explode(x, 0, z, M.radius);
    const near = Math.hypot(p.position.x - x, p.position.z - z);
    this.sfx.boom(near);
    this._killSrc = 'mortar';
    for (const e of this.enemies.alive) {
      const d = Math.hypot(e.pos.x - x, e.pos.y - 0.5, e.pos.z - z);
      if (d >= M.radius) continue;
      e.takeDamage(d <= M.killRadius ? 9999 : M.dmg * (1 - (d - M.killRadius) / (M.radius - M.killRadius)), true);
    }
    this._killSrc = null;
    this.enemies.alertAt(x, z, 60);
    this.allies.blast({ x, y: 1, z }, M.radius, M.dmg);
    if (near < M.selfRadius) this._damagePlayer(near < M.killRadius ? 999 : 45 * (1 - near / M.selfRadius), false, { x, y: 1, z }, 'grenade');
    if (near < 40) this._shakeT = Math.max(this._shakeT ?? 0, 0.35);
  }

  _stepRadio(dt) {
    for (const s of this.radio.update(dt, this.enemies.alive)) this._mortarBlast(s.x, s.z);
    this._radioUiT = (this._radioUiT ?? 0) - dt;
    if (this._radioUiT <= 0) {
      this._radioUiT = 0.25;
      this.radioPanel.setLog(this.mode === 'war' ? this.radio.recent() : []);
      if (this.radioPanel.open) this.radioPanel.refresh(this.radio.cd);
    }
  }

  _useHeli() {
    const p = this.player;
    if (p.health <= 0 || this._ended) return;
    if (this._airLocked('Mech pendukung')) return;
    if (this.heli) return toast('Mech pendukung masih aktif.', 'info', 1100);
    if (!this.streaks.consume('heli')) return toast('Mech pendukung belum siap.', 'info', 1100);
    if (this.director) this.director.stats.streaksUsed++;
    this.heli = { t: HELI_SEC, ang: p.yaw + Math.PI, fire: 1.2 };
    this.streakFx.setHeli(true);
    this.hud.banner('MECH PENDUKUNG TIBA', 'ok');
    this.sfx.orbitalLaunch();
  }

  _stepHeli(dt) {
    const h = this.heli;
    const p = this.player;
    h.t -= dt;
    if (h.t <= 0 || p.health <= 0) {
      this.heli = null;
      this.streakFx.setHeli(false);
      if (p.health > 0) this.hud.banner('MECH PENDUKUNG PERGI', 'info');
      return;
    }
    h.ang += dt * 0.55;
    const R = 42;
    const hx = p.position.x + Math.cos(h.ang) * R;
    const hz = p.position.z + Math.sin(h.ang) * R;
    const hy = p.position.y + 34;
    this.streakFx.placeHeli(hx, hy, hz, Math.atan2(-(hx - p.position.x), -(hz - p.position.z)) + Math.PI / 2);
    h.fire -= dt;
    if (h.fire > 0) return;
    h.fire = 0.17;
    const cands = this.enemies.alive
      .filter((e) => Math.hypot(e.pos.x - p.position.x, e.pos.z - p.position.z) < 95)
      .sort((a, b) => Math.hypot(a.pos.x - p.position.x, a.pos.z - p.position.z) - Math.hypot(b.pos.x - p.position.x, b.pos.z - p.position.z));
    for (const e of cands.slice(0, 4)) {
      const tx = e.pos.x;
      const ty = e.pos.y + 1.1;
      const tz = e.pos.z;
      const d = Math.hypot(tx - hx, ty - hy, tz - hz);
      const t = this.collision.raycast(hx, hy, hz, (tx - hx) / d, (ty - hy) / d, (tz - hz) / d, d);
      if (t < d - 1.2) continue;
      this._killSrc = 'heli';
      e.takeDamage(17, false);
      this._killSrc = null;
      this.weaponView.tracer(new THREE.Vector3(hx, hy - 1, hz), new THREE.Vector3(tx, ty, tz), 0xffd070);
      this.sfx.enemyShot(40, 'heavy');
      this.enemies.alertAt(tx, tz, 25);
      break;
    }
  }

  _stepStreaks(dt) {
    this.streaks.update(dt);
    this.score.update(dt);
    if (this._strikes.length) {
      let showMarker = null;
      for (const s of this._strikes) {
        s.t += dt;
        for (const b of s.bombs) if (!b.done && s.t >= b.t) {
          b.done = true;
          this._airstrikeBlast(b.x, b.z);
        }
        s.done = s.bombs.every((b) => b.done);
        if (s.t < AIRSTRIKE.delay) showMarker = s;
      }
      this._strikes = this._strikes.filter((s) => !s.done);
      if (!showMarker) this.streakFx.hideMarker();
    }
    if (this.heli) this._stepHeli(dt);
  }

  // ---------- Rudal orbital ----------
  _launchOrbital() {
    const p = this.player;
    const o = this.orbital;
    if (p.vehicle || p.health <= 0 || this._ended) return;
    if (this._airLocked('Tombak orbital')) return;
    if (!o.canLaunch()) return toast(o.stock > 0 ? 'Tombak belum bisa dipakai.' : `Tombak orbital belum siap (${o.progress}/${ORBITAL.killsPerMissile} korban).`, 'info', 1400);
    this._orbSaved = { yaw: p.yaw, pitch: p.pitch };
    o.launch(p.position.x, p.position.z);
    if (this.director) this.director.stats.orbitalStrikes++;
    this.sfx.orbitalLaunch();
    this.hud.banner('TOMBAK ORBITAL DILUNCURKAN', 'wave');
    this.sceneManager.setFlightFog(true);
    this.weaponView.setVisible(false);
    this._orbFov = null;
  }

  _stepOrbital(dt) {
    const c = this.controller;
    const p = this.player;
    const o = this.orbital;
    if (p.health <= 0) {
      this._endOrbitalView();
      o.abort();
      return;
    }
    const k = (code) => (c.keys.has(code) ? 1 : 0);
    const ev = o.update(dt, {
      fx: k('KeyD') - k('KeyA'),
      fz: k('KeyW') - k('KeyS'),
      yaw: p.yaw,
      boost: c.mouse.left || c.keys.has('ShiftLeft') || c.keys.has('ShiftRight'),
      detonate: c.keys.has('Space'),
    });
    if (ev?.type === 'impact') this._orbitalImpact(ev.pos);
    else if (ev?.type === 'done') this._endOrbitalView();
    this.orbitalFx.setReticle(o.pos.x, o.pos.z, o.phase === 'flight');
  }

  _orbitalImpact(pos) {
    const p = this.player;
    this.sfx.orbitalBoom();
    this.orbitalUI.boom();
    this.orbitalFx.explode(pos.x, pos.y, pos.z);
    this._shakeT = 1.2;
    const before = this.enemies.aliveCount;
    this._killSrc = 'orbital';
    for (const e of this.enemies.alive) {
      const d = Math.hypot(e.pos.x - pos.x, e.pos.y - pos.y, e.pos.z - pos.z);
      const dmg = OrbitalStrike.damageAt(d);
      if (dmg > 0) e.takeDamage(dmg, true);
    }
    this._killSrc = null;
    const killed = before - this.enemies.aliveCount;
    if (this.director) this.director.stats.orbitalKills += Math.max(0, killed);
    this.enemies.alertAt(pos.x, pos.z, 90);
    this.allies.blast({ x: pos.x, y: Math.max(pos.y, 1), z: pos.z }, ORBITAL.radius, ORBITAL.dmg);
    const d = Math.hypot(p.position.x - pos.x, p.position.y + 1 - pos.y, p.position.z - pos.z);
    if (d < ORBITAL.selfRadius) this._damagePlayer(d < ORBITAL.selfKillRadius ? 999 : 60 * (1 - d / ORBITAL.selfRadius), false, pos, 'grenade');
    this.hud.banner(killed > 0 ? `TOMBAK ORBITAL: ${killed} MUSUH TEWAS` : 'TOMBAK ORBITAL MELESET', killed > 0 ? 'ok' : 'info');
  }

  /** Kembalikan tampilan ke pemain setelah rudal selesai/dibatalkan. */
  _endOrbitalView() {
    if (this._orbSaved) {
      this.player.yaw = this._orbSaved.yaw;
      this.player.pitch = this._orbSaved.pitch;
      this._orbSaved = null;
    }
    this.sceneManager.setFlightFog(false);
    this.orbitalFx?.setReticle(0, 0, false);
    this.orbitalUI?.setFlight(false);
    this._orbFov = null;
    if (this.state === 'playing' || this.state === 'paused') this.weaponView.setVisible(!!this.mode && !this.player.vehicle);
  }

  /** Paket amunisi dan pemulihan HP otomatis (bersembunyi dari tembakan ~5 dtk). */
  _stepItems(dt) {
    const p = this.player;
    if (this.mode === 'war') {
      const got = this.drops.update(dt, { x: p.position.x, z: p.position.z }, !p.vehicle && p.health > 0);
      for (const g of got) {
        this.weapons.addAmmo(0.3 * this.mods.pickupMul, 0.12 * this.mods.pickupMul);
        if (g.nade) this.grenadeCount = Math.min(this.mods.maxNades, this.grenadeCount + 1);
        this.sfx.capture();
        toast(g.nade ? '+ Amunisi, + Granat' : '+ Amunisi', 'info', 900);
      }
    }
    this._sinceHit += dt;
    const max = CONFIG.PLAYER.maxHealth;
    if (p.health > 0 && p.health < max && this._sinceHit > this.mods.regenDelay) p.health = Math.min(max, p.health + this.mods.regenRate * dt);
  }

  _step(dt) {
    const p = this.player;
    const c = this.controller;
    this._grenadeCd -= dt;
    const flying = this.orbital.active;
    if (flying) {
      this._stepOrbital(dt);
      c.pressed.clear();
    } else {
      if (c.consume('KeyE')) this._interact();
      if (this.mode === 'war' && c.consume('KeyY')) this.radioPanel.show(!this.radioPanel.open, this.radio.cd);
      if (this.radioPanel.open) {
        // menu radio terbuka: angka 1-3 memilih perintah, bukan ganti senjata
        if (c.consume('Digit1')) this._radioCmd('sitrep');
        if (c.consume('Digit2')) this._radioCmd('spot');
        if (c.consume('Digit3')) this._radioCmd('mortar');
      } else for (let i = 0; i < this.weapons.slots.length; i++) if (c.consume(`Digit${i + 1}`)) this.weapons.select(i);
      if (c.consume('KeyR')) this.weapons.reload();
      if (c.consume('KeyG') && this.mode === 'war') this._throwGrenade();
      if (c.consume('KeyV') && this.mode === 'war') this._orderAllies();
      if (this.mode === 'war') {
        if (c.consume('KeyH')) this._throwTactical();
        if (c.consume('KeyB')) this.tactical.cycle();
        if (c.consume('KeyX')) this._useField();
        if (c.consume('KeyZ')) this._callSupplyDrop();
        if (c.consume('Digit0')) this._placeTurret();
      }
      if (this.mode === 'war') {
        if (c.consume('KeyT') || c.consume('Digit9')) this._launchOrbital();
        if (c.consume('Digit6')) this._useUav();
        if (c.consume('Digit7')) this._useAirstrike();
        if (c.consume('Digit8')) this._useHeli();
      }
    }
    this._stepItems(dt);
    if (this.mode === 'war') {
      this._stepRadio(dt);
      this._stepStreaks(dt);
      this._stepSupport(dt);
    }

    if (flying) p.velocity.set(0, p.velocity.y, 0);
    else if (p.vehicle) this._driveStep(dt);
    else c.update(dt);

    const shots = this.weapons.update(dt, {
      origin: eyeOrigin(p),
      yaw: p.yaw,
      pitch: p.pitch,
      enemies: this.mode === 'war' ? this.enemies.alive : [],
      trigger: c.mouse.left && !flying,
      ads: c.mouse.right && !flying,
      moving: p.horizontalSpeed > 1.5,
      enabled: !p.vehicle && p.health > 0 && !flying,
    });
    for (const s of shots) this._onShot(s);

    if (this.mode === 'war' && this.director) {
      this._stepNoise(dt);
      this.enemies.update(dt, {
        player: { x: p.position.x, y: p.position.y, z: p.position.z },
        playerSpeed: p.vehicle ? Math.abs(p.vehicle.speed) : p.horizontalSpeed,
        playerRadius: p.vehicle ? 1.3 : 0.38,
        playerHeight: p.vehicle ? 1.5 : CONFIG.PLAYER.height,
        goalFor: (e) => this.director.goalFor(e),
        damagePlayer: (n, from, kind) => this._damagePlayer(n, false, from, kind),
        onPlayerBlast: (pos, r, dmg) => this._playerBlast(pos, r, dmg),
        onTacticalBlast: (kind, pos) => this._tacticalBlast(kind, pos),
        smokeBlock: this._smokeBlock,
        onEnemyBlast: (pos, r, dmg) => this.allies.blast(pos, r, dmg),
        onShot: (from, to, hit, dist, info) => {
          const now = performance.now();
          this.weaponView.tracer(from, to, info?.type === 'sniper' ? 0xffffff : 0xff7a55);
          if (info?.wallHit && dist < 70) this.weaponView.impact(to);
          if (now - this._enemySfxT > 40) {
            this._enemySfxT = now;
            this.sfx.enemyShot(dist, info?.type);
          }
        },
        onNearMiss: (d, from) => {
          const now = performance.now();
          if (now - this._whizT > 120) {
            this._whizT = now;
            this.sfx.whiz();
            if (d < 1.4) this.hud.suppress();
            if (d < 1.8) this.hud.indicator(this._bearingTo(from), 'enemy');
          }
        },
        onGrenadeThrown: (pos) => {
          this.sfx.grenadeBeep();
          this.hud.banner('GRANAT!', 'wave');
          this.hud.indicator(this._bearingTo(pos), 'grenade');
        },
        onGrenadeWarn: (pos) => {
          this.sfx.grenadeBeep();
          this.hud.indicator(this._bearingTo(pos), 'grenade');
        },
        onExplosion: (pos, dist) => {
          this.sfx.boom(dist);
          this.enemies.alertAt(pos.x, pos.z, 30);
        },
        sightRange: CONFIG.ENEMY.sightRange * this.mods.sightMul * this.field.sightMul() * this._blizzardSight(),
        engageRange: CONFIG.ENEMY.engageRange,
      });
      this._stepAllies(dt);
      this.director.update(dt, { player: { x: p.position.x, z: p.position.z, yaw: p.yaw }, playerAlive: p.health > 0 });
      this.territory.update(this.director.points);
    }
    if (p.health <= 0 && !this._ended) this._endSession(false, 'Anda gugur di medan perang.');
  }

  // ---------- Loop ----------
  _frame(t) {
    requestAnimationFrame((n) => this._frame(n));
    const raw = (t - this.last) / 1000;
    const dt = Math.min(0.1, raw);
    this.last = t;
    this._frames++;
    this._fpsT += raw; // FPS memakai waktu nyata (bukan dt yang dipotong)
    if (this._fpsT >= 0.5) {
      this.fps = Math.round(this._frames / this._fpsT);
      this._frames = 0;
      this._fpsT = 0;
    }

    const cam = this.sceneManager.camera;
    const live = this.state === 'playing' || this.state === 'paused' || this.state === 'result';
    if (this.state === 'playing') {
      const step = CONFIG.RENDER.fixedStep;
      this.acc += dt;
      while (this.acc >= step && this.state === 'playing') {
        this._step(step);
        this.acc -= step;
      }
      this._poseCamera(cam, this.acc / step, dt);
      this._updateView(dt);
      this._updateHUD(dt);
      this._saveT += dt;
      if (this._saveT > 20) {
        this._saveT = 0;
        this.savePlayer();
      }
    } else if (live) {
      this._poseCamera(cam, 1, dt);
    } else if (this.state === 'menu' || this.state === 'settings' || this.state === 'saves' || this.state === 'loadout') {
      const a = t * 0.00005;
      cam.position.set(Math.cos(a) * 80, 26, Math.sin(a) * 80);
      cam.lookAt(0, 4, 0);
      if (cam.fov !== this._fov) this.sceneManager.setFov(this._fov);
    } else return; // editor: tanpa render 3D

    this.orbitalFx.update(dt);
    this.streakFx.update(dt);
    this._stepBlizzard(dt);
    this.convoyView?.update();
    if (this.torch) this.torch.position.set(this.player.position.x, this.player.position.y + 2.4, this.player.position.z);
    this.sceneManager.update(this.orbital.active ? this.orbital.pos : live ? this.player.position : { x: 0, z: 0 });
    this.renderer.render(this.sceneManager.scene, cam);
  }

  _poseCamera(cam, alpha, dt) {
    const p = this.player;
    const o = this.orbital;
    if (o.active) {
      const imp = o.phase === 'impact';
      const pos = imp ? o.impactPos : o.pos;
      const shake = imp ? Math.max(0, 1 - o.impactT / 1.2) * 1.6 : 0;
      const y = imp ? Math.max(pos.y + 70, 70) : pos.y + 1.5;
      cam.position.set(pos.x + (Math.random() - 0.5) * shake, y + (Math.random() - 0.5) * shake, pos.z + (Math.random() - 0.5) * shake);
      cam.rotation.set(imp ? -1.35 : -1.5, p.yaw, 0);
      return;
    }
    if (p.vehicle) {
      const v = p.vehicle;
      const f = v.forward;
      const target = new THREE.Vector3(v.pos.x - f.x * 7.5, v.pos.y + 3.6, v.pos.z - f.z * 7.5);
      if (this._chaseInit !== v.id) {
        this._chasePos.copy(target);
        this._chaseInit = v.id;
      }
      this._chasePos.lerp(target, Math.min(1, dt * 6));
      cam.position.copy(this._chasePos);
      cam.lookAt(v.pos.x, v.pos.y + 1.3, v.pos.z);
    } else {
      this._chaseInit = null;
      this.controller.applyToCamera(cam, alpha);
    }
  }

  _updateView(dt) {
    const p = this.player;
    const w = this.weapons;
    if (this._shownWeapon !== w.current.id) {
      this._shownWeapon = w.current.id;
      this.weaponView.setWeapon(w.current);
    }
    this.weaponView.update(dt, { moving: p.horizontalSpeed > 1.5 && p.onGround, sprinting: p.sprinting, reloading: w.reloading, adsAmount: w.adsAmount });
    if (this.orbital.active) {
      if (this.sceneManager.camera.fov !== 70) this.sceneManager.setFov(70);
    } else if (!p.vehicle) {
      const fov = this._fov * (1 + (w.current.adsZoom - 1) * w.adsAmount);
      if (Math.abs(this.sceneManager.camera.fov - fov) > 0.05) this.sceneManager.setFov(fov);
    } else if (this.sceneManager.camera.fov !== this._fov) this.sceneManager.setFov(this._fov);
  }

  _updateHUD(dt) {
    this._hudT += dt;
    if (this._hudT < 0.08) return;
    this._hudT = 0;
    const o = this.orbital;
    this.streaks.inv.orbital = o.stock;
    this.scoreUI.setScore(this.score.score);
    this.orbitalUI.setStreaks({
      visible: this.mode === 'war' && !o.active,
      enabled: this.streaks.enabled,
      items: STREAK_ORDER.map((id) => ({ label: STREAKS[id].label, name: STREAKS[id].name, count: this.streaks.inv[id] })),
      next: this.streaks.next(),
      uav: this.streaks.uavT,
    });
    if (this.mode === 'war') {
      this.radar.draw(0.08, {
        px: this.player.position.x,
        pz: this.player.position.z,
        yaw: this.player.yaw,
        enemies: this.enemies.alive,
        allies: this.allies.alive,
        points: this.director?.points ?? [],
        uav: this.streaks.uavActive,
        uavLeft: this.streaks.uavT,
      });
    }
    if (o.active) {
      const near = o.phase === 'flight' && o.altitude < 90 && this.enemies.alive.some((e) => Math.hypot(e.pos.x - o.pos.x, e.pos.z - o.pos.z) < 24);
      this.orbitalUI.setFlight(true, { altitude: o.altitude, speed: o.speed, boosting: o.boosting, left: ORBITAL.maxTime - o.t, phase: o.phase, warn: near ? 'TARGET DALAM JANGKAUAN' : '' });
    }
    const p = this.player;
    const w = this.weapons;
    const zone = this.world.getZoneAt(p.position.x, p.position.z);
    const d = this.director;
    const nameOf = (pt) => this.world.locations.get(pt.locationId)?.name ?? 'Titik';
    let war = null;
    if (d) {
      const near = d.nearestPoints(p.position, 1)[0];
      const nearTxt = near ? `${nameOf(near)}: sisa ${Math.max(0, Math.ceil(near.reserve + this.enemies.defendersOf(near.locationId)))} pasukan` : '';
      const phaseTxt =
        d.phase === 'countdown' || d.phase === 'between'
          ? `Gelombang berikutnya ${Math.max(0, Math.ceil(d.timer))} dtk`
          : d.phase === 'wave'
            ? `Musuh aktif: ${this.enemies.aliveCount + d.toSpawn}`
            : d.phase === 'waves_done'
              ? 'Rebut semua base'
              : '';
      const sab = d.sabotageProgress;
      const sub = [d.stage === 'recon' ? 'Pandang situs dari jarak 55-170 m, biarkan tepat di tengah layar sampai terpandu' : d.stage === 'extract' ? (d.extractLeft > 0 ? 'Bertahan di titik penjemputan sampai heli tiba' : 'Heli tiba — masuk ke zona penjemputan!') : d.stage === 'rescue' ? 'Berdiri di suar oranye tanpa musuh di dekatnya sampai sandera aman' : d.convoy ? this._convoyLine(d, nameOf) : d.stage === 'infiltrate' ? 'Menyusup senyap · berdiri di baterai AA sampai bom terpasang' : phaseTxt, d.stage === 'defend' ? `Pertahankan ${nameOf({ locationId: this.world.map.homeId })}` : nearTxt].filter(Boolean).join('  ·  ');
      war = {
        title: 'war',
        line:
          d.stage === 'recon'
            ? `PEMANDUAN ${d.designateProgress.done}/${d.designateProgress.total} situs  ·  ${d.points.filter((x) => x.watching).length ? 'MEMANDU…' : 'cari sudut pandang'}  ·  Korban ${d.kills}`
            : d.stage === 'extract'
            ? `EKSTRAKSI · Dropship ${d.extractLeft > 0 ? this._mmss(d.extractLeft) : 'TIBA'}  ·  Jarak LZ ${Math.round(Math.hypot(d.homePoint.center[0] - p.position.x, d.homePoint.center[1] - p.position.z))} m  ·  Korban ${d.kills}`
            : d.stage === 'rescue'
            ? `SANDERA ${d.rescueProgress.saved}/${d.rescueProgress.total} selamat${d.rescueProgress.lost ? ` · ${d.rescueProgress.lost} gugur` : ''}  ·  Tenggat ${this._mmss(d.rescueProgress.nextDeadline)}  ·  Korban ${d.kills}`
            : d.convoy
            ? `KONVOI ${Math.round(d.convoy.hpFrac * 100)}%  ·  Titik ${d.points.filter((x) => x.owner === 'player').length - 1}/${d.points.length - 1}  ·  ${d.wave ? `WAVE ${d.wave}` : 'Bersiap…'}  ·  Korban ${d.kills}${d.killTarget ? '/' + d.killTarget : ''}`
            : d.stage === 'infiltrate'
            ? `INFILTRASI · ${d.cfg.sabotageLabel ?? 'Baterai AA'}: ${sab.done}/${sab.total}${d.points.some((x) => x.planted && !x.detonated) ? `  ·  LEDAKAN ${this._mmss(Math.min(...d.points.filter((x) => x.planted && !x.detonated).map((x) => x.fuseLeft)))}` : ''}${d.cfg.airLock === false ? '' : '  ·  Dukungan udara TERKUNCI'}  ·  Korban ${d.kills}`
            : d.stage === 'defend'
            ? `FASE 1 · BERTAHAN ${d.wave ? `${d.wave}/${d.defendWaves}` : 'Bersiap…'}  ·  Korban ${d.kills}`
            : `${d.defendWaves ? 'FASE 2 · ' : ''}${d.wave ? `WAVE ${d.wave}${d.wave > d.totalWaves ? '+' : '/' + d.totalWaves}` : 'Bersiap…'}  ·  Base ${d.points.filter((x) => x.owner === 'player').length}/${d.points.length}${d.hvtProgress.total ? `  ·  Target ${d.hvtProgress.down}/${d.hvtProgress.total}` : ''}  ·  Korban ${d.kills}${d.killTarget ? '/' + d.killTarget : ''}`,
        sub,
        points: d.nearestPoints(p.position, 4).map((pt) => ({ name: nameOf(pt), owner: pt.owner, progress: Math.round(pt.progress * 20) / 20, rem: Math.max(0, Math.ceil(pt.reserve)) })),
      };
    }
    const nearVeh = !p.vehicle && this.vehicles.nearest(p.position.x, p.position.z);
    this.hud.update({
      health: p.health,
      maxHealth: CONFIG.PLAYER.maxHealth,
      stamina: p.stamina,
      maxStamina: CONFIG.PLAYER.maxStamina,
      exhausted: p.exhausted,
      speed: p.vehicle ? p.vehicle.speed : p.horizontalSpeed,
      inVehicle: !!p.vehicle,
      pos: p.position,
      zoneName: zone?.name ?? 'Wilayah tak bernama',
      zoneCat: zone ? categoryLabel(zone.category) : '',
      fps: this.fps,
      showFps: this.settings.showFps,
      grenades: this.mode === 'war' ? this.grenadeCount : -1,
      allies: this.mode === 'war' ? { n: this.allies.squadCount, mode: this.allies.mode, g: this.allies.guardCount, gmax: this.allies.posts.length } : null,
      weapon: { name: w.current.name, tag: w.current.tag ?? '', mag: w.currentAmmo.mag, reserve: w.currentAmmo.reserve, infinite: w.infiniteAmmo, reload: w.reloading ? w.reloadProgress : 0 },
      tactical: this.mode === 'war' ? { name: TACTICAL[this.tactical.sel].name, count: this.tactical.count } : null,
      field: this.mode === 'war' ? { name: this.field.def.name, state: this._fieldState(), ready: this.field.ready, active: this.field.active } : null,
      support: this.mode === 'war' ? { ...this.supportKit.inv } : null,
      scope: !p.vehicle && w.current.type === 'sniper' && w.adsAmount > 0.85,
      prompt: p.vehicle ? '[E] Turun dari kendaraan · W/S gas-rem · A/D belok · Spasi rem tangan' : nearVeh ? '[E] Naik kendaraan' : '',
      war,
    });
  }
}
