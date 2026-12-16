(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const INITIAL_SALVAGE_SCRAP = 120;
  const MAX_UPGRADE_TIER = 3;
  const UPGRADE_COSTS = [60, 120, 200];

  const UPGRADE_SPECS = [
    {
      id: 'ventSpeed',
      name: 'Pressure Venting Speed',
      subtitle: 'High-Flow Steam Nozzle',
      description: 'Widens the boiler relief valve to bleed central pressure faster when venting.',
      bonusPerTierLabel: '+18% Vent Decay / tier',
      accent: '#49E39E',
      formatBonus(tier) {
        return tier === 0 ? 'Base Vent Rate' : `+${tier * 18}% Vent Speed`;
      },
    },
    {
      id: 'ratchetTorque',
      name: 'Ratchet Torque',
      subtitle: 'Counterweighted Pawl Arm',
      description: 'Speeds up capstan chain wraps while reducing boiler pressure strain per crank.',
      bonusPerTierLabel: '+15% Wrap Speed · -8% Heat / tier',
      accent: '#F2C14E',
      formatBonus(tier) {
        return tier === 0
          ? 'Base Torque'
          : `+${tier * 15}% Wrap · -${tier * 8}% Strain`;
      },
    },
    {
      id: 'winchSpeed',
      name: 'Barge Winch Speed',
      subtitle: 'Geared Anchor Drum',
      description: 'Increases heavy barge haul distance per rotation across every capstan rig.',
      bonusPerTierLabel: '+14% Haul Speed / tier',
      accent: '#6BD1DE',
      formatBonus(tier) {
        return tier === 0 ? 'Base Winch' : `+${tier * 14}% Winch Speed`;
      },
    },
  ];

  function normalizeUpgrades(raw) {
    const out = {
      ventSpeed: 0,
      ratchetTorque: 0,
      winchSpeed: 0,
    };
    if (!raw || typeof raw !== 'object') return out;
    for (const spec of UPGRADE_SPECS) {
      const val = Number(raw[spec.id]);
      if (Number.isFinite(val)) {
        out[spec.id] = Math.max(0, Math.min(MAX_UPGRADE_TIER, Math.floor(val)));
      }
    }
    return out;
  }

  function getUpgradeCost(tier) {
    if (tier >= MAX_UPGRADE_TIER || tier < 0) return null;
    return UPGRADE_COSTS[tier] ?? null;
  }

  function computeUpgradeModifiers(rawUpgrades) {
    const u = normalizeUpgrades(rawUpgrades);
    return {
      ventDecayMult: Number((1 + u.ventSpeed * 0.18).toFixed(2)),
      wrapSpeedMult: Number((1 + u.ratchetTorque * 0.15).toFixed(2)),
      pressureRiseMult: Number(Math.max(0.65, 1 - u.ratchetTorque * 0.08).toFixed(2)),
      haulRateMult: Number((1 + u.winchSpeed * 0.14).toFixed(2)),
    };
  }

  function computeRunSalvageReward(
    state,
    stats,
    permanentMultiplier = 1,
    streakMultiplier = 1
  ) {
    const haulScrap = Math.round(state.barge.progress * 0.6);
    const chainScrap = state.chainsWrappedCount * 12;
    const isVictory = state.outcome === 'victory';
    const isDaily = Boolean(state.level && state.level.isDailyChallenge);
    const clearBonus = isVictory ? (isDaily ? 85 : state.levelIndex >= 1 ? 75 : 50) : 0;
    const efficiencyBonus =
      isVictory && stats && stats.chainTensionEfficiency >= 80 ? 15 : 0;
    const baseScrap = Math.max(5, haulScrap + chainScrap + clearBonus + efficiencyBonus);
    const dailyBonusMult = isDaily ? 1.5 : 1;
    const permMult = Math.max(1, Number.isFinite(permanentMultiplier) ? permanentMultiplier : 1);
    const strkMult = Math.max(1, Number.isFinite(streakMultiplier) ? streakMultiplier : 1);
    return Math.max(5, Math.round(baseScrap * dailyBonusMult * permMult * strkMult));
  }

  CC.INITIAL_SALVAGE_SCRAP = INITIAL_SALVAGE_SCRAP;
  CC.MAX_UPGRADE_TIER = MAX_UPGRADE_TIER;
  CC.UPGRADE_COSTS = UPGRADE_COSTS;
  CC.UPGRADE_SPECS = UPGRADE_SPECS;
  CC.normalizeUpgrades = normalizeUpgrades;
  CC.getUpgradeCost = getUpgradeCost;
  CC.computeUpgradeModifiers = computeUpgradeModifiers;
  CC.computeRunSalvageReward = computeRunSalvageReward;
})();
