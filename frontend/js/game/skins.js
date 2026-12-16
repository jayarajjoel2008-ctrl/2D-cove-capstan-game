(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const CAPSTAN_SKINS = [
    {
      id: 'brass',
      name: 'Harbor Brass',
      material: 'BRASS',
      description: 'Classic 6-tooth spun brass crown with warm ochre handspikes.',
      unlockHint: 'Standard issue harbor rig',
      toothCount: 6,
      palette: {
        baseFill: '#2B353C',
        baseStroke: '#12181C',
        drumFill: '#584435',
        drumStroke: '#181E22',
        sprocketFill: '#D99B2B',
        sprocketTeeth: '#F2C14E',
        sprocketStroke: '#1A140B',
        barFront: '#F2C14E',
        barBack: '#8C6626',
        chainColor: '#E2B248',
        auraRgb: '242, 193, 78',
        accent: '#F2C14E',
      },
    },
    {
      id: 'bronze',
      name: 'Tidepool Bronze',
      material: 'BRONZE',
      description: '8-tooth salt-tempered bronze gear with copper-burnished spokes.',
      unlockHint: 'Unlock here or clear Sheltered Cove',
      toothCount: 8,
      palette: {
        baseFill: '#263234',
        baseStroke: '#0F1617',
        drumFill: '#5D3A2A',
        drumStroke: '#21130C',
        sprocketFill: '#B86B3B',
        sprocketTeeth: '#E0905A',
        sprocketStroke: '#241208',
        barFront: '#E69C68',
        barBack: '#7C4422',
        chainColor: '#D88A52',
        auraRgb: '224, 144, 90',
        accent: '#E0905A',
      },
    },
    {
      id: 'iron',
      name: 'Deep-Forge Iron',
      material: 'IRON',
      description: '10-tooth forged gunmetal sprocket built for moon-tide surges.',
      unlockHint: 'Unlock here or clear Moon-Tide Basin',
      toothCount: 10,
      palette: {
        baseFill: '#1F2830',
        baseStroke: '#0C1116',
        drumFill: '#394752',
        drumStroke: '#131A20',
        sprocketFill: '#6C8090',
        sprocketTeeth: '#B5C8D6',
        sprocketStroke: '#18222B',
        barFront: '#C5D6E3',
        barBack: '#4D5E6B',
        chainColor: '#9EB2C0',
        auraRgb: '181, 200, 214',
        accent: '#B5C8D6',
      },
    },
  ];

  function getCapstanSkin(skinId) {
    return CAPSTAN_SKINS.find((s) => s.id === skinId) ?? CAPSTAN_SKINS[0];
  }

  const CREST_WATERMARK_PATH = './assets/brass-crest-emblem.jpg';

  function normalizeCrestWatermark(raw) {
    const validPlacements = new Set(['center', 'corner', 'seal']);
    const validFinishes = new Set(['match', 'brass', 'bronze', 'iron']);
    const enabled = raw && typeof raw.enabled === 'boolean' ? raw.enabled : true;
    const placement =
      raw && validPlacements.has(raw.placement) ? raw.placement : 'center';
    const finish = raw && validFinishes.has(raw.finish) ? raw.finish : 'match';
    const rawOpacity = raw ? Number(raw.opacity) : 0.2;
    const opacity = Number.isFinite(rawOpacity)
      ? Math.max(0.06, Math.min(0.4, Number(rawOpacity.toFixed(2))))
      : 0.2;

    return { enabled, placement, finish, opacity };
  }

  CC.CAPSTAN_SKINS = CAPSTAN_SKINS;
  CC.getCapstanSkin = getCapstanSkin;
  CC.CREST_WATERMARK_PATH = CREST_WATERMARK_PATH;
  CC.normalizeCrestWatermark = normalizeCrestWatermark;
})();
