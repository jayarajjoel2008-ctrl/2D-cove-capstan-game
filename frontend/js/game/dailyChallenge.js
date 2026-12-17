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

  const MAX_STREAK_BONUS_STEPS = 10;
  const STREAK_STEP_BONUS = 0.1;

  function getDailyDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseDateKeyUTC(dateKey) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateKey || ''));
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]) - 1;
    const day = Number(match[3]);
    const dt = new Date(Date.UTC(year, month, day));
    if (
      dt.getUTCFullYear() !== year ||
      dt.getUTCMonth() !== month ||
      dt.getUTCDate() !== day
    ) {
      return null;
    }
    return dt;
  }

  function shiftDailyDateKey(dateKey, deltaDays) {
    const dt = parseDateKeyUTC(dateKey);
    if (!dt) return null;
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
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

  function computeDailyStreak(dailyClearedDates, referenceDateKey = getDailyDateKey()) {
    if (!Array.isArray(dailyClearedDates) || dailyClearedDates.length === 0) return 0;
    if (!parseDateKeyUTC(referenceDateKey)) return 0;

    const clearedSet = new Set(
      dailyClearedDates.filter((d) => typeof d === 'string' && parseDateKeyUTC(d) !== null)
    );
    const yesterdayKey = shiftDailyDateKey(referenceDateKey, -1);
    let cursor = clearedSet.has(referenceDateKey)
      ? referenceDateKey
      : yesterdayKey && clearedSet.has(yesterdayKey)
        ? yesterdayKey
        : null;

    if (!cursor) return 0;

    let streak = 0;
    while (cursor && clearedSet.has(cursor) && streak < clearedSet.size) {
      streak += 1;
      cursor = shiftDailyDateKey(cursor, -1);
    }
    return streak;
  }

  function computeDailyStreakMultiplier(streakDays) {
    const validDays = Number.isFinite(streakDays) ? Math.max(0, Math.floor(streakDays)) : 0;
    const bonusDays = Math.min(MAX_STREAK_BONUS_STEPS, Math.max(0, validDays - 1));
    return Number((1 + bonusDays * STREAK_STEP_BONUS).toFixed(2));
  }

  function computeSalvageMultiplierBreakdown(
    dailyClearedDates,
    referenceDateKey = getDailyDateKey()
  ) {
    const permanentMultiplier = computePermanentSalvageMultiplier(dailyClearedDates);
    const streakDays = computeDailyStreak(dailyClearedDates, referenceDateKey);
    const streakMultiplier = computeDailyStreakMultiplier(streakDays);
    const totalMultiplier = Number((permanentMultiplier * streakMultiplier).toFixed(2));
    return {
      permanentMultiplier,
      streakDays,
      streakMultiplier,
      totalMultiplier,
    };
  }

  function createDailyWeatherForecast(dailyConfig, hours = 12) {
    const cfg = dailyConfig || createDailyChallengeConfig();
    const totalHours = Math.max(6, Math.min(24, Math.round(hours)));
    let rng = hashSeed(`cove-capstan-forecast-${cfg.dailyDateKey || 'today'}-${cfg.currentSeed || 1}`);
    const rand = () => {
      const res = nextSeededRandom(rng);
      rng = res.nextState;
      return res.value;
    };

    const isMoon = cfg.theme === 'moontide_basin';
    const startHour = isMoon ? 18 : 6;
    const calmRate = typeof cfg.calmDriftRate === 'number' ? cfg.calmDriftRate : 0.85;
    const surgeRate = typeof cfg.surgeDriftRate === 'number' ? cfg.surgeDriftRate : 4.4;
    const surgeScale = Math.max(0.85, Math.min(1.25, surgeRate / 4.3));
    const phaseShift = rand() * Math.PI * 2;
    const squallShift = rand() * Math.PI * 2;
    const secondaryPeakHour = 2 + rand() * 3.5;

    const slots = [];
    for (let i = 0; i < totalHours; i++) {
      const frac = i / Math.max(1, totalHours - 1);
      const hourNumber = (startHour + i) % 24;
      const hourLabel = `${String(hourNumber).padStart(2, '0')}:00`;

      // Tidal envelope + two squall fronts across the watch
      const tideWave = 0.5 + 0.5 * Math.sin(frac * Math.PI * 2.1 + phaseShift);
      const stormCell =
        Math.max(0, Math.sin(frac * Math.PI * 2.6 + squallShift)) * 0.72 +
        Math.exp(-Math.pow((i - secondaryPeakHour) / 1.5, 2)) * 0.58;
      const gustJitter = (rand() - 0.5) * 16;

      const weatherIntensity = Math.round(
        Math.max(6, Math.min(99, 10 + stormCell * 66 + (isMoon ? 7 : 0) + gustJitter * 0.65))
      );
      const currentRaw =
        (22 + tideWave * 46 + stormCell * 24) * surgeScale + (rand() - 0.5) * 14;
      const currentIntensity = Math.round(Math.max(14, Math.min(100, currentRaw)));
      const driftKnots = Number(
        (calmRate + (currentIntensity / 100) * Math.max(0.5, surgeRate - calmRate)).toFixed(2)
      );
      const windKnots = Math.round(8 + (weatherIntensity / 100) * 26 + (currentIntensity / 100) * 6);
      const eddyActivityPct = Math.round(
        Math.max(15, Math.min(100, 18 + currentIntensity * 0.54 + weatherIntensity * 0.24))
      );

      let weatherPhase = 'Clear';
      if (weatherIntensity >= 70) {
        weatherPhase = 'Heavy Rain';
      } else if (weatherIntensity >= 44) {
        const nextApprox = i < totalHours - 1 ? Math.sin(((i + 1) / totalHours) * Math.PI * 2.6 + squallShift) : -1;
        weatherPhase = nextApprox >= Math.sin(frac * Math.PI * 2.6 + squallShift) ? 'Squall In' : 'Squall Out';
      }

      let riskBand = 'Calm';
      if (currentIntensity >= 75 || (currentIntensity >= 66 && weatherIntensity >= 74)) {
        riskBand = 'Redline';
      } else if (currentIntensity >= 55) {
        riskBand = 'Surge';
      } else if (currentIntensity >= 34 || weatherIntensity >= 48) {
        riskBand = 'Choppy';
      }

      let advisory = 'Steady harbor flow — ideal window for full-speed ratcheting.';
      if (riskBand === 'Redline') {
        advisory = 'Critical cross-surge & squall front — lock anchor chains early and vent boiler pressure.';
      } else if (riskBand === 'Surge') {
        advisory = 'Heavy tidal pull expected — keep two pawls engaged before surge crests.';
      } else if (weatherPhase === 'Heavy Rain' || weatherPhase === 'Squall In') {
        advisory = 'Dense rain sweep reducing visibility — watch eddy telegraphs on deck.';
      } else if (eddyActivityPct >= 68) {
        advisory = 'Active moon-tide eddies rotating capstan lock windows.';
      }

      slots.push({
        hourIndex: i,
        hourNumber,
        hourLabel,
        currentIntensity,
        weatherIntensity,
        driftKnots,
        windKnots,
        eddyActivityPct,
        weatherPhase,
        riskBand,
        advisory,
      });
    }

    let peakCurrentPct = 0;
    let peakCurrentHour = slots[0].hourLabel;
    let peakWeatherPct = 0;
    let peakWeatherHour = slots[0].hourLabel;
    let sumCurrent = 0;
    let sumWeather = 0;
    let redlineHoursCount = 0;

    for (const slot of slots) {
      sumCurrent += slot.currentIntensity;
      sumWeather += slot.weatherIntensity;
      if (slot.currentIntensity > peakCurrentPct) {
        peakCurrentPct = slot.currentIntensity;
        peakCurrentHour = slot.hourLabel;
      }
      if (slot.weatherIntensity > peakWeatherPct) {
        peakWeatherPct = slot.weatherIntensity;
        peakWeatherHour = slot.hourLabel;
      }
      if (slot.riskBand === 'Redline') {
        redlineHoursCount += 1;
      }
    }

    return {
      dateKey: cfg.dailyDateKey || getDailyDateKey(),
      challengeName: cfg.name || 'Daily Tide',
      theme: cfg.theme || 'daylight_cove',
      hours: slots,
      surgeThresholdPct: 75,
      peakCurrentPct,
      peakCurrentHour,
      peakWeatherPct,
      peakWeatherHour,
      avgCurrentPct: Math.round(sumCurrent / slots.length),
      avgWeatherPct: Math.round(sumWeather / slots.length),
      redlineHoursCount,
      tideTimeLimit: cfg.tideTimeLimit || 95,
      surgeDriftRate: surgeRate,
      calmDriftRate: calmRate,
      eddyCount: Array.isArray(cfg.eddies) ? cfg.eddies.length : 0,
    };
  }

  CC.MAX_STREAK_BONUS_STEPS = MAX_STREAK_BONUS_STEPS;
  CC.STREAK_STEP_BONUS = STREAK_STEP_BONUS;
  CC.getDailyDateKey = getDailyDateKey;
  CC.shiftDailyDateKey = shiftDailyDateKey;
  CC.nextSeededRandom = nextSeededRandom;
  CC.createDailyChallengeConfig = createDailyChallengeConfig;
  CC.createDailyWeatherForecast = createDailyWeatherForecast;
  CC.computePermanentSalvageMultiplier = computePermanentSalvageMultiplier;
  CC.computeDailyStreak = computeDailyStreak;
  CC.computeDailyStreakMultiplier = computeDailyStreakMultiplier;
  CC.computeSalvageMultiplierBreakdown = computeSalvageMultiplierBreakdown;
})();
