(() => {
  const CC = (window.CoveCapstan = window.CoveCapstan || {});

  const TILT_SELECTOR =
    '.title-card, .skin-card, .shop-card, .logbook-ach-card, .briefing-summary-tile, .status-modal-card, .stage-btn';
  const LARGE_TILT_SELECTOR = '.title-card, .status-modal-card';
  const MAGNETIC_SELECTOR =
    '.btn-start-game, .btn-open-editor, .btn-open-skins, .btn-open-shop, .btn-open-logbook, .btn-open-briefing, .skin-action-btn, .shop-buy-btn, .status-primary-btn, .status-secondary-btn, .briefing-btn-primary, .briefing-btn-secondary, .hud-btn';
  const STAGGER_SELECTOR =
    '.stage-btn, .skin-card, .shop-card, .logbook-ach-card, .briefing-summary-tile, .status-stat-block';
  const SCROLL_CONTAINER_SELECTOR =
    '.skin-modal-card, .shop-modal-card, .logbook-modal-card, .briefing-modal-card, .status-modal-card';

  const ORB_VARIANTS = ['diamond', 'ring', 'glow'];

  function prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function closestMatch(el, selector) {
    if (!el || typeof el.closest !== 'function') return null;
    return el.closest(selector);
  }

  function populateAmbientParticles(container) {
    if (!container || container.dataset.populated === '1') return;
    container.dataset.populated = '1';

    const orbCount = 18;
    for (let i = 0; i < orbCount; i++) {
      const orb = document.createElement('span');
      const variant = ORB_VARIANTS[i % ORB_VARIANTS.length];
      orb.className = `ambient-orb ambient-orb-${variant}`;
      const xPct = ((i * 37 + 11) % 94) + 3;
      const yPct = ((i * 53 + 17) % 88) + 6;
      const sizePx = variant === 'ring' ? 14 + (i % 4) * 5 : 6 + (i % 5) * 2.5;
      const durationSec = 13 + (i % 6) * 3.2;
      const delaySec = -((i * 1.9) % durationSec);
      const driftX = ((i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 7)).toFixed(0);

      orb.style.setProperty('--orb-x', `${xPct}%`);
      orb.style.setProperty('--orb-y', `${yPct}%`);
      orb.style.setProperty('--orb-size', `${sizePx}px`);
      orb.style.setProperty('--orb-duration', `${durationSec.toFixed(1)}s`);
      orb.style.setProperty('--orb-delay', `${delaySec.toFixed(1)}s`);
      orb.style.setProperty('--orb-drift', `${driftX}px`);
      container.appendChild(orb);
    }
  }

  function resetTiltElement(el) {
    if (!el) return;
    el.classList.remove('is-tilting');
    el.style.setProperty('--tilt-x', '0deg');
    el.style.setProperty('--tilt-y', '0deg');
    el.style.setProperty('--glow-x', '50%');
    el.style.setProperty('--glow-y', '50%');
  }

  function resetMagneticElement(el) {
    if (!el) return;
    el.classList.remove('is-magnetic-active');
    el.style.setProperty('--mag-x', '0px');
    el.style.setProperty('--mag-y', '0px');
  }

  function spawnRipple(btn, clientX, clientY) {
    if (!btn || btn.disabled || prefersReducedMotion()) return;
    const rect =
      typeof btn.getBoundingClientRect === 'function'
        ? btn.getBoundingClientRect()
        : { left: 0, top: 0, width: 120, height: 40 };
    const size = Math.max(40, Math.max(rect.width || 120, rect.height || 40) * 1.45);
    const hasCoords = typeof clientX === 'number' && typeof clientY === 'number' && (clientX !== 0 || clientY !== 0);
    const relX = hasCoords ? clientX - rect.left : (rect.width || 120) * 0.5;
    const relY = hasCoords ? clientY - rect.top : (rect.height || 40) * 0.5;

    const ripple = document.createElement('span');
    ripple.className = 'ui-ripple';
    ripple.style.width = `${size.toFixed(0)}px`;
    ripple.style.height = `${size.toFixed(0)}px`;
    ripple.style.left = `${(relX - size * 0.5).toFixed(1)}px`;
    ripple.style.top = `${(relY - size * 0.5).toFixed(1)}px`;

    btn.classList.add('has-ui-ripple');
    btn.appendChild(ripple);

    const removeRipple = () => {
      if (ripple.parentNode) ripple.remove();
    };
    ripple.addEventListener('animationend', removeRipple);
    if (typeof setTimeout === 'function') {
      setTimeout(removeRipple, 600);
    }
  }

  function enhanceMountedOverlay(overlayRoot) {
    if (!overlayRoot || typeof overlayRoot.querySelectorAll !== 'function') return;

    const staggerNodes = overlayRoot.querySelectorAll(STAGGER_SELECTOR);
    if (staggerNodes && typeof staggerNodes.forEach === 'function') {
      staggerNodes.forEach((node, idx) => {
        node.style.setProperty('--stagger-i', String(Math.min(idx, 14)));
        node.classList.add('stagger-reveal');
      });
    }

    const scrollContainers = overlayRoot.querySelectorAll(SCROLL_CONTAINER_SELECTOR);
    if (scrollContainers && typeof scrollContainers.forEach === 'function') {
      scrollContainers.forEach((scroller) => {
        scroller.addEventListener('scroll', () => {
          const maxScroll = Math.max(1, (scroller.scrollHeight || 0) - (scroller.clientHeight || 0));
          const ratio = Math.max(0, Math.min(1, (scroller.scrollTop || 0) / maxScroll));
          scroller.style.setProperty('--scroll-pct', ratio.toFixed(3));
        });

        if (typeof IntersectionObserver === 'function') {
          const cards = scroller.querySelectorAll('.skin-card, .shop-card, .logbook-ach-card');
          if (cards && cards.length > 0) {
            const io = new IntersectionObserver(
              (entries) => {
                for (const entry of entries) {
                  if (entry.isIntersecting) {
                    entry.target.classList.add('is-in-view');
                    io.unobserve(entry.target);
                  }
                }
              },
              { root: scroller, threshold: 0.08 }
            );
            cards.forEach((c) => io.observe(c));
          }
        }
      });
    }
  }

  function initVisualEffects(overlayRoot) {
    const particlesEl = document.getElementById('ambient-particles');
    if (particlesEl) {
      populateAmbientParticles(particlesEl);
    }

    const rootTarget = overlayRoot || document.body;
    if (!rootTarget || rootTarget.dataset.visualFxBound === '1') {
      return { enhanceMountedOverlay };
    }
    rootTarget.dataset.visualFxBound = '1';

    let activeTilt = null;
    let activeMag = null;

    rootTarget.addEventListener('pointermove', (e) => {
      if (prefersReducedMotion()) return;
      if (typeof e.clientX !== 'number' || typeof e.clientY !== 'number') return;

      const tiltTarget = closestMatch(e.target, TILT_SELECTOR);
      if (activeTilt && activeTilt !== tiltTarget) {
        resetTiltElement(activeTilt);
      }
      if (tiltTarget && !tiltTarget.disabled) {
        const rect = tiltTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5));
          const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5));
          const maxDeg = closestMatch(tiltTarget, LARGE_TILT_SELECTOR) ? 3.2 : 7.5;
          tiltTarget.classList.add('is-tilting');
          tiltTarget.style.setProperty('--tilt-x', `${(-ny * maxDeg).toFixed(2)}deg`);
          tiltTarget.style.setProperty('--tilt-y', `${(nx * maxDeg).toFixed(2)}deg`);
          tiltTarget.style.setProperty('--glow-x', `${((nx + 0.5) * 100).toFixed(1)}%`);
          tiltTarget.style.setProperty('--glow-y', `${((ny + 0.5) * 100).toFixed(1)}%`);
          activeTilt = tiltTarget;
        }
      } else {
        activeTilt = null;
      }

      const magTarget = closestMatch(e.target, MAGNETIC_SELECTOR);
      if (activeMag && activeMag !== magTarget) {
        resetMagneticElement(activeMag);
      }
      if (magTarget && !magTarget.disabled) {
        const rect = magTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5));
          const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5));
          magTarget.classList.add('is-magnetic-active');
          magTarget.style.setProperty('--mag-x', `${(nx * 8).toFixed(2)}px`);
          magTarget.style.setProperty('--mag-y', `${(ny * 6).toFixed(2)}px`);
          activeMag = magTarget;
        }
      } else {
        activeMag = null;
      }
    });

    rootTarget.addEventListener('pointerleave', () => {
      if (activeTilt) {
        resetTiltElement(activeTilt);
        activeTilt = null;
      }
      if (activeMag) {
        resetMagneticElement(activeMag);
        activeMag = null;
      }
    });

    rootTarget.addEventListener('click', (e) => {
      const btn = closestMatch(e.target, 'button');
      if (btn && !btn.disabled) {
        spawnRipple(btn, e.clientX, e.clientY);
      }
    });

    return { enhanceMountedOverlay };
  }

  CC.populateAmbientParticles = populateAmbientParticles;
  CC.initVisualEffects = initVisualEffects;
  CC.enhanceMountedOverlay = enhanceMountedOverlay;
})();
