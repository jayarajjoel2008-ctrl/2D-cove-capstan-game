(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const DAILY_TITLE_PREFIXES = [
    'Riptide Crossing',
    'Gale-Force Reach',
    'King-Tide Shoal',
    'Squall Breakwater',
    'Whirlpool Narrows',
    'Surge-Crest Basin',
    'Tempest Mooring',
  ];

  function getDailyDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function nextSeededRandom(seedState) {
    let t = (seedState + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    const value = ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    return { nextState: t, value };
  }

  function createDailyChallengeConfig(dateKey = getDailyDateKey()) {
    const seed = hashSeed(`cove-capstan-daily-${dateKey}`);
    let rng = seed;
    const rand = () => {
      const res = nextSeededRandom(rng);
      rng = res.nextState;
      return res.value;
    };

    const baseTemplateIdx = rand() < 0.5 ? 0 : 1;
    const base = CC.LEVELS[baseTemplateIdx];
    const theme = rand() < 0.55 ? 'moontide_basin' : 'daylight_cove';
    const titleIdx = Math.floor(rand() * DAILY_TITLE_PREFIXES.length);
    const titleName = DAILY_TITLE_PREFIXES[titleIdx];

    // Shift capstan positions slightly on their platforms for daily variety
    const capstans = base.capstans.map((c, idx) => {
      const offset = Math.round((rand() - 0.5) * 44);
      const plat = base.platforms.find(
        (p) => c.x >= p.x && c.x <= p.x + p.width && Math.abs(c.y - p.y) <= 4
      );
      let nx = c.x + offset;
      if (plat) {
        const margin = Math.min(38, plat.width * 0.25);
        nx = Math.round(Math.max(plat.x + margin, Math.min(plat.x + plat.width - margin, nx)));
        if (Math.abs(nx - base.manifoldPos.x) < 68 && Math.abs(c.y - base.manifoldPos.y) < 36) {
          nx = c.x;
        }
      }
      return {
        ...c,
        id: `daily-cap-${idx}`,
        x: nx,
        haulRate: Number((c.haulRate * (0.96 + rand() * 0.12)).toFixed(1)),
      };
    });

    // Ensure every daily challenge features active shifting moon-tide eddies
    const eddySource =
      base.eddies.length > 0
        ? base.eddies
        : capstans.map((c, idx) => ({
            id: `daily-eddy-${idx}`,
            targetCapstanId: c.id,
            x: c.x,
            y: c.y - 10,
            radius: 88,
            initialDelay: 4.5 + idx * 6.0,
            telegraphDuration: 1.8,
            activeDuration: 4.4,
            cooldownDuration: 8.8,
          }));

    const eddies = eddySource.map((e, idx) => {
      const linkedCap = capstans[idx % capstans.length];
      return {
        ...e,
        id: `daily-eddy-${idx}`,
        targetCapstanId: linkedCap.id,
        x: linkedCap.x,
        y: linkedCap.y - 10,
        initialDelay: Number((3.8 + idx * 5.2 + rand() * 1.4).toFixed(1)),
        activeDuration: Number((4.0 + rand() * 1.1).toFixed(1)),
      };
    });

    const tideLimit = Math.round(85 + rand() * 20);

    return {
      ...base,
      index: 3,
      id: `daily-tide-${dateKey}`,
      name: titleName,
      subtitle: `Daily Tide · ${dateKey}`,
      theme,
      isDailyChallenge: true,
      dailyDateKey: dateKey,
      randomizedCurrents: true,
      currentSeed: seed,
      platforms: base.platforms.map((p) => ({ ...p })),
      capstans,
      eddies,
      currentCalmDuration: Number((4.5 + rand() * 2.5).toFixed(1)),
      currentTelegraphDuration: Number((1.2 + rand() * 0.6).toFixed(1)),
      currentSurgeDuration: Number((3.4 + rand() * 1.6).toFixed(1)),
      calmDriftRate: Number((0.75 + rand() * 0.3).toFixed(2)),
      surgeDriftRate: Number((4.0 + rand() * 1.1).toFixed(2)),
      tideTimeLimit: tideLimit,
    };
  }

  function computePermanentSalvageMultiplier(dailyClearedDates) {
    const count = Array.isArray(dailyClearedDates) ? dailyClearedDates.length : 0;
    return Number((1 + Math.min(10, Math.max(0, count)) * 0.15).toFixed(2));
  }

  CC.getDailyDateKey = getDailyDateKey;
  CC.nextSeededRandom = nextSeededRandom;
  CC.createDailyChallengeConfig = createDailyChallengeConfig;
  CC.computePermanentSalvageMultiplier = computePermanentSalvageMultiplier;
})();
