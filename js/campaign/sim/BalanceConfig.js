// SATU berkas konfigurasi: semua angka keseimbangan kampanye. Angka di sini tebakan awal, silakan disetel.
export const BAL = {
  masterSeed: 3278,
  epoch: { year: 3278, month: 8 },

  world: {
    totalCells: 5540,
    rows: 66,
    equatorCells: 132,
    landRatio: 0.41,
    maxetarShare: 0.23,
    radiusKm: 21000,
    seaRangeKm: 4000, // jangkauan armada untuk "jembatan laut"
    pocketWeights: [1.7, 1.35, 1.15, 1.0, 0.9, 0.75, 0.65],
  },

  // Angka kanon (berkas baseline) — jangan diubah.
  canon: {
    population: 272_600_000,
    maxetarGarrison: 158_100_000,
    reliefPersonnel: 185_000_000,
    reliefVehicles: 19_500_000,
    reliefShips: 142_800,
    delerathPersonnel: 410_000_000,
    delerathVehicles: 18_450_000,
  },

  pool: {
    reliefFirstShare: 0.4, // porsi bantuan yang tersedia di hari 0
    reliefTranches: 6, // sisanya datang dalam N gelombang
    reliefEveryDays: 30,
    garrisonDeployable: 0.35, // porsi garnisun kantong yang bisa dipakai ofensif
    garrisonVehiclesPerPerson: 0.05,
    holdPersonnel: 30_000, // ditinggal menjaga sektor yang direbut
    recoveryPerSectorPerDay: 25, // pemulihan personel tiap sektor konsolidasi per hari
    delerathReserve: 20_000_000,
    loseBelowPersonnel: 1_000_000, // pool inti habis
  },

  archetype: {
    // minRatio: rasio kekuatan minimum; weight: bobot garnisun; orbit: peluang baterai anti-orbit; sea: terpengaruh cuaca laut
    pesisir: { label: 'Pesisir', minRatio: 1.8, weight: 1.0, orbit: 0.14, sea: true },
    kepulauan: { label: 'Kepulauan', minRatio: 1.9, weight: 0.7, orbit: 0.1, sea: true },
    'sabuk-tambang-athol': { label: 'Sabuk Tambang Athol', minRatio: 2.2, weight: 1.35, orbit: 0.35, sea: true },
    'pelabuhan-pemurnian': { label: 'Pelabuhan Pemurnian', minRatio: 2.1, weight: 1.3, orbit: 0.3, sea: true },
    reaktor: { label: 'Reaktor', minRatio: 2.3, weight: 1.3, orbit: 0.4, sea: false },
    'benteng-bawah-tanah': { label: 'Benteng Bawah Tanah', minRatio: 2.6, weight: 1.4, orbit: 0.45, sea: false },
    'dataran-industri': { label: 'Dataran Industri', minRatio: 1.7, weight: 1.1, orbit: 0.14, sea: false },
    pegunungan: { label: 'Pegunungan', minRatio: 2.0, weight: 0.8, orbit: 0.18, sea: false },
    'hutan-rawa': { label: 'Hutan/Rawa', minRatio: 1.9, weight: 0.75, orbit: 0.08, sea: false },
    'gurun-garam': { label: 'Gurun Garam', minRatio: 1.6, weight: 0.65, orbit: 0.08, sea: false },
  },

  hq: { strengthMul: 6 },

  ops: {
    commandCapacity: 5,
    costNormal: 1,
    costStrategic: 2, // sektor ber-Athol kaya atau dekat komando pusat
    strategicHqHops: 3,
    assaultMaxHops: 2,
    reconMaxHops: 4,
    reconDays: 3,
    corridorDays: 4,
    corridorOpenDays: 24,
    assaultDays: 6,
    fpsDays: 2,
    supplyRange: 8,
    neighborBonusDays: 15,
    eta: { islandExtra: 2, packageExtra: 1 },
  },

  odds: {
    intelPhase: [0.84, 0.94, 0.985],
    intelUncertainty: [0.4, 0.15, 0],
    penBase: 0.97,
    penOrbitClosed: 0.35,
    penWingClosed: 0.08,
    penOrbitOpen: 0.04,
    penShipShort: 0.22,
    landMin: 0.12,
    landSpan: 0.84,
    landK: 1.8,
    weatherSeaClosed: 0.8,
    weatherLandClosed: 0.93,
    vehicleFloor: 0.85,
    neighborBonus: 0.03,
    calibrationBonus: 0.04,
    consolBase: 0.9,
    consolSupport: 0.035,
    supplyPenaltyPerHop: 0.07,
    supplyPenaltyMax: 0.4,
    airdropPenalty: 0.2,
    swarmPerEw: 0.12,
    swarmPerEwJammed: 0.03,
    minP: 0.03,
    maxP: 0.99,
  },

  costs: {
    ewAthol: 20,
    calibrationAthol: 30,
    repairAthol: 100,
    repairShips: 800,
    shipsPerWing: 60,
    shipsOrbit: 200,
    shipsBase: 60,
    vehiclesPerEnemyVehicle: 1.0,
  },

  losses: {
    base: 0.11, // fraksi pasukan yang dikerahkan pada rasio ~1
    support: 0.15, // pengurangan per level dukungan
    outcome: { penuh: 0.6, berat: 1.8, tertahan: 1.3, telak: 3.2 },
    maxFrac: 0.9,
    // pertempuran FPS: konversi statistik nyata ke angka kampanye
    fpsPerAllyLost: 1500,
    fpsPerDamagePoint: 40,
    fpsDefeatBase: 30_000,
  },

  athol: { perRichnessPerDay: 0.05, captureYield: 40, denialYieldMul: 0.4, start: 150 },

  reaction: {
    denialChance: 0.5,
    delayMin: 5,
    delayMax: 12,
    strengthMin: 0.45,
    strengthMax: 0.8,
    autoReinforceRatio: 1.0, // bala bantuan otomatis sampai pertahanan ~ kekuatan penyerang
    surrenderMaxSize: 8, // kelompok terisolasi sekecil ini menyerah saat moralnya habis
    telakPressChance: 0.5,
    telakDelay: 3,
    isolationDecayEveryDays: 10,
    isolationDecay: 0.96,
    isolationFloor: 0.45,
    reinforceAfterFail: 0.12,
  },

  staff: { allocMargin: 1.5 },
  win: { landShare: 0.95 },
  log: { max: 3000 },
};
