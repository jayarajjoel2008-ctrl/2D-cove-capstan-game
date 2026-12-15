(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const LOGBOOK_ACHIEVEMENTS = [
    {
      id: 'cargo_first_haul',
      category: 'CARGO',
      metricKey: 'totalCargoHauled',
      target: 100,
      unit: 't',
      title: 'Harbor Deckhand',
      description: 'Haul 100 tons of heavy salvage cargo across sheltered cove waters.',
      rewardScrap: 35,
      accent: '#E8B13E',
    },
    {
      id: 'cargo_fleet_master',
      category: 'CARGO',
      metricKey: 'totalCargoHauled',
      target: 500,
      unit: 't',
      title: 'Tidewater Hauler',
      description: 'Haul 500 tons of cumulative cargo against shifting harbor currents.',
      rewardScrap: 80,
      accent: '#E8B13E',
    },
    {
      id: 'redline_first_save',
      category: 'REDLINE',
      metricKey: 'redlineSaves',
      target: 1,
      unit: '',
      title: 'Steady Valve',
      description: 'Recover boiler pressure from critical redline (>=82%) back down to safe margin (<=65%).',
      rewardScrap: 40,
      accent: '#E45245',
    },
    {
      id: 'redline_iron_nerve',
      category: 'REDLINE',
      metricKey: 'redlineSaves',
      target: 5,
      unit: '',
      title: 'Boiler Whisperer',
      description: 'Complete 5 redline pressure saves without blowing a manifold seal.',
      rewardScrap: 90,
      accent: '#E45245',
    },
    {
      id: 'spins_deck_cranker',
      category: 'CAPSTAN',
      metricKey: 'capstanSpins',
      target: 15,
      unit: '',
      title: 'Iron Windlass',
      description: 'Complete 15 full capstan drum wraps across cove rigs.',
      rewardScrap: 40,
      accent: '#6BD1DE',
    },
    {
      id: 'spins_master_rigger',
      category: 'CAPSTAN',
      metricKey: 'capstanSpins',
      target: 50,
      unit: '',
      title: 'Master Rigger',
      description: 'Complete 50 full capstan spins across sheltered and moon-tide coves.',
      rewardScrap: 100,
      accent: '#49E39E',
    },
  ];

  function normalizeLogbookStats(raw) {
    const out = {
      totalCargoHauled: 0,
      redlineSaves: 0,
      capstanSpins: 0,
      bargesMoored: 0,
    };
    if (!raw || typeof raw !== 'object') return out;
    for (const key of Object.keys(out)) {
      const n = Number(raw[key]);
      if (Number.isFinite(n) && n >= 0) {
        out[key] = Math.floor(n);
      }
    }
    return out;
  }

  function normalizeUnlockedAchievements(raw) {
    if (!Array.isArray(raw)) return [];
    const valid = new Set(LOGBOOK_ACHIEVEMENTS.map((a) => a.id));
    return Array.from(new Set(raw.filter((id) => typeof id === 'string' && valid.has(id))));
  }

  function accumulateLogbookStats(prevStats, runStats, isVictory) {
    const base = normalizeLogbookStats(prevStats);
    return {
      totalCargoHauled: base.totalCargoHauled + Math.max(0, Math.round(runStats?.cargoHauledTons ?? 0)),
      redlineSaves: base.redlineSaves + Math.max(0, Math.floor(runStats?.redlineSaves ?? 0)),
      capstanSpins: base.capstanSpins + Math.max(0, Math.floor(runStats?.capstanSpins ?? 0)),
      bargesMoored: base.bargesMoored + (isVictory ? 1 : 0),
    };
  }

  function evaluateLogbookUnlocks(logbookStats, alreadyUnlockedIds) {
    const stats = normalizeLogbookStats(logbookStats);
    const unlockedSet = new Set(normalizeUnlockedAchievements(alreadyUnlockedIds));
    const newlyUnlocked = [];
    let bonusScrap = 0;

    for (const ach of LOGBOOK_ACHIEVEMENTS) {
      const value = stats[ach.metricKey] ?? 0;
      if (!unlockedSet.has(ach.id) && value >= ach.target) {
        unlockedSet.add(ach.id);
        newlyUnlocked.push(ach);
        bonusScrap += ach.rewardScrap;
      }
    }

    return {
      newlyUnlocked,
      allUnlocked: Array.from(unlockedSet),
      bonusScrap,
    };
  }

  CC.LOGBOOK_ACHIEVEMENTS = LOGBOOK_ACHIEVEMENTS;
  CC.normalizeLogbookStats = normalizeLogbookStats;
  CC.normalizeUnlockedAchievements = normalizeUnlockedAchievements;
  CC.accumulateLogbookStats = accumulateLogbookStats;
  CC.evaluateLogbookUnlocks = evaluateLogbookUnlocks;
})();
