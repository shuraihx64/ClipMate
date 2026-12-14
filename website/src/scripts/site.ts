const root = document.documentElement;
const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');

type Theme = 'light' | 'dark';

const STORAGE_KEY = 'clipmate-theme';

function currentTheme(): Theme {
  return root.dataset.theme === 'light' ? 'light' : 'dark';
}

function syncToggle(theme: Theme): void {
  if (!toggle) return;
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  toggle.setAttribute('aria-label', label);
  toggle.setAttribute('title', label);
  toggle.setAttribute('aria-pressed', String(theme === 'dark'));
}

function applyTheme(theme: Theme): void {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!prefersReduced) {
    root.classList.add('theme-transition');
    window.setTimeout(() => root.classList.remove('theme-transition'), 360);
  }

  root.dataset.theme = theme;
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable (private mode, blocked cookies). The theme
    // still applies for this page view.
  }
  syncToggle(theme);
}

toggle?.addEventListener('click', () => {
  applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
});

syncToggle(currentTheme());

const mobileMenu = document.querySelector<HTMLDetailsElement>('.mobile-menu');
mobileMenu?.querySelectorAll('a[href]').forEach((link) => {
  link.addEventListener('click', () => {
    mobileMenu.open = false;
  });
});

for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-home-link]')) {
  link.addEventListener('click', (event) => {
    const url = new URL(link.href, window.location.href);
    const samePath =
      url.pathname.replace(/\/$/, '') === window.location.pathname.replace(/\/$/, '');
    if (!samePath) return;

    event.preventDefault();
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    history.pushState(null, '', url.pathname);
  });
}

enableFaqAnimation();

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

function effectsAllowed(): boolean {
  return finePointer.matches && !reduceMotion.matches;
}

if (effectsAllowed()) {
  enableSpotlight();
  enableCardGlow();
  enableTilt();
  enableMagneticButtons();
  enableDotGrid();
}

function enableSpotlight(): void {
  let targetX = window.innerWidth / 2;
  let targetY = window.innerHeight * 0.2;
  let currentX = targetX;
  let currentY = targetY;
  let frame = 0;

  const paint = (): void => {
    root.style.setProperty('--mx', `${currentX.toFixed(1)}px`);
    root.style.setProperty('--my', `${currentY.toFixed(1)}px`);
  };

  const tick = (): void => {
    const ease = 0.12;
    currentX += (targetX - currentX) * ease;
    currentY += (targetY - currentY) * ease;
    paint();

    if (Math.abs(targetX - currentX) > 0.4 || Math.abs(targetY - currentY) > 0.4) {
      frame = window.requestAnimationFrame(tick);
    } else {
      frame = 0;
    }
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      targetX = event.clientX;
      targetY = event.clientY;
      root.dataset.pointer = 'on';
      if (!frame) frame = window.requestAnimationFrame(tick);
    },
    { passive: true },
  );
}

function enableCardGlow(): void {
  for (const card of document.querySelectorAll<HTMLElement>('[data-glow]')) {
    card.addEventListener(
      'pointermove',
      (event) => {
        const bounds = card.getBoundingClientRect();
        card.style.setProperty('--cx', `${event.clientX - bounds.left}px`);
        card.style.setProperty('--cy', `${event.clientY - bounds.top}px`);
        card.classList.add('is-lit');
      },
      { passive: true },
    );

    card.addEventListener('pointerleave', () => {
      card.classList.remove('is-lit');
    });
  }
}

function enableTilt(): void {
  const scene = document.querySelector<HTMLElement>('[data-tilt-scene]');
  const target = document.querySelector<HTMLElement>('[data-tilt-target]');
  if (!scene || !target) return;

  const maxDegrees = 8;
  const maxShift = 10;
  let targetRotateY = 0;
  let targetRotateX = 0;
  let targetShiftX = 0;
  let targetShiftY = 0;
  let currentRotateY = 0;
  let currentRotateX = 0;
  let currentShiftX = 0;
  let currentShiftY = 0;
  let frame = 0;

  const paint = (): void => {
    target.style.setProperty('--ry', `${currentRotateY.toFixed(2)}deg`);
    target.style.setProperty('--rx', `${currentRotateX.toFixed(2)}deg`);
    target.style.setProperty('--px', `${currentShiftX.toFixed(2)}px`);
    target.style.setProperty('--py', `${currentShiftY.toFixed(2)}px`);
    target.style.setProperty('--sx', `${(-currentShiftX * 0.8).toFixed(2)}px`);
    target.style.setProperty('--sy', `${(18 - currentShiftY * 0.5).toFixed(2)}px`);
  };

  const tick = (): void => {
    const ease = 0.1;
    currentRotateY += (targetRotateY - currentRotateY) * ease;
    currentRotateX += (targetRotateX - currentRotateX) * ease;
    currentShiftX += (targetShiftX - currentShiftX) * ease;
    currentShiftY += (targetShiftY - currentShiftY) * ease;
    paint();

    const settled =
      Math.abs(targetRotateY - currentRotateY) < 0.03 &&
      Math.abs(targetRotateX - currentRotateX) < 0.03 &&
      Math.abs(targetShiftX - currentShiftX) < 0.05 &&
      Math.abs(targetShiftY - currentShiftY) < 0.05;

    if (settled) {
      currentRotateY = targetRotateY;
      currentRotateX = targetRotateX;
      currentShiftX = targetShiftX;
      currentShiftY = targetShiftY;
      paint();
      frame = 0;
      return;
    }

    frame = window.requestAnimationFrame(tick);
  };

  const start = (): void => {
    if (!frame) frame = window.requestAnimationFrame(tick);
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      const bounds = scene.getBoundingClientRect();
      const centerX = bounds.left + bounds.width / 2;
      const centerY = bounds.top + bounds.height / 2;
      const relativeX = (event.clientX - centerX) / (window.innerWidth / 2);
      const relativeY = (event.clientY - centerY) / (window.innerHeight / 2);
      const clampedX = Math.max(-1, Math.min(1, relativeX));
      const clampedY = Math.max(-1, Math.min(1, relativeY));

      // Tilt toward cursor direction (max 8 degrees).
      targetRotateY = clampedX * maxDegrees;
      targetRotateX = -clampedY * maxDegrees;
      // Subtle position shift to reinforce direction.
      targetShiftX = clampedX * maxShift;
      targetShiftY = clampedY * maxShift * 0.6;
      start();
    },
    { passive: true },
  );

  window.addEventListener('pointerleave', () => {
    targetRotateY = 0;
    targetRotateX = 0;
    targetShiftX = 0;
    targetShiftY = 0;
    start();
  });
}

function enableMagneticButtons(): void {
  for (const button of document.querySelectorAll<HTMLElement>('[data-magnetic]')) {
    button.addEventListener(
      'pointermove',
      (event) => {
        const bounds = button.getBoundingClientRect();
        const offsetX = (event.clientX - (bounds.left + bounds.width / 2)) * 0.18;
        const offsetY = (event.clientY - (bounds.top + bounds.height / 2)) * 0.18;
        button.style.setProperty('--tx', `${Math.max(-6, Math.min(6, offsetX)).toFixed(1)}px`);
        button.style.setProperty('--ty', `${Math.max(-6, Math.min(6, offsetY)).toFixed(1)}px`);
      },
      { passive: true },
    );

    button.addEventListener('pointerleave', () => {
      button.style.setProperty('--tx', '0px');
      button.style.setProperty('--ty', '0px');
    });
  }
}

function enableFaqAnimation(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const items = Array.from(document.querySelectorAll<HTMLDetailsElement>('.faq-item'));

  for (const details of items) {
    const summary = details.querySelector<HTMLElement>('summary');
    const answer = details.querySelector<HTMLElement>('.faq-answer');
    if (!summary || !answer) continue;

    const closeDetails = (target: HTMLDetailsElement, targetAnswer: HTMLElement): void => {
      if (!target.open) return;
      const startHeight = targetAnswer.offsetHeight;
      targetAnswer.style.height = `${startHeight}px`;
      targetAnswer.style.opacity = '1';
      targetAnswer.style.overflow = 'hidden';
      requestAnimationFrame(() => {
        targetAnswer.style.transition = 'height 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease';
        targetAnswer.style.height = '0px';
        targetAnswer.style.opacity = '0';
      });

      const onEnd = (event: TransitionEvent): void => {
        if (event.propertyName !== 'height') return;
        target.open = false;
        targetAnswer.style.removeProperty('height');
        targetAnswer.style.removeProperty('opacity');
        targetAnswer.style.removeProperty('overflow');
        targetAnswer.style.removeProperty('transition');
        targetAnswer.removeEventListener('transitionend', onEnd);
      };
      targetAnswer.addEventListener('transitionend', onEnd);
    };

    const openDetails = (target: HTMLDetailsElement, targetAnswer: HTMLElement): void => {
      const name = target.getAttribute('name');
      if (name) {
        for (const other of items) {
          if (other !== target && other.open && other.getAttribute('name') === name) {
            const otherAnswer = other.querySelector<HTMLElement>('.faq-answer');
            if (otherAnswer) closeDetails(other, otherAnswer);
            else other.open = false;
          }
        }
      }

      target.open = true;
      const endHeight = targetAnswer.scrollHeight;
      targetAnswer.style.height = '0px';
      targetAnswer.style.opacity = '0';
      targetAnswer.style.overflow = 'hidden';
      requestAnimationFrame(() => {
        targetAnswer.style.transition = 'height 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease';
        targetAnswer.style.height = `${endHeight}px`;
        targetAnswer.style.opacity = '1';
      });

      const onEnd = (event: TransitionEvent): void => {
        if (event.propertyName !== 'height') return;
        targetAnswer.style.height = 'auto';
        targetAnswer.style.removeProperty('opacity');
        targetAnswer.style.removeProperty('overflow');
        targetAnswer.style.removeProperty('transition');
        targetAnswer.removeEventListener('transitionend', onEnd);
      };
      targetAnswer.addEventListener('transitionend', onEnd);
    };

    summary.addEventListener('click', (event) => {
      event.preventDefault();
      if (details.open) closeDetails(details, answer);
      else openDetails(details, answer);
    });
  }
}

function enableDotGrid(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-dot-grid]');
  if (!canvas) return;

  const context = canvas.getContext('2d');
  if (!context) return;

  const spacing = 32;
  const radiusBase = 1;
  const radiusMax = 2.6;
  const influenceRadius = 170;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let frame = 0;
  let pointerX = window.innerWidth / 2;
  let pointerY = window.innerHeight * 0.2;
  let currentX = pointerX;
  let currentY = pointerY;
  let intensity = 0;
  let targetIntensity = 0;

  const resize = (): void => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const draw = (): void => {
    context.clearRect(0, 0, width, height);

    const ease = 0.14;
    currentX += (pointerX - currentX) * ease;
    currentY += (pointerY - currentY) * ease;
    intensity += (targetIntensity - intensity) * 0.12;

    const isLight = root.dataset.theme === 'light';
    const baseR = isLight ? 148 : 161;
    const baseG = isLight ? 163 : 161;
    const baseB = isLight ? 184 : 170;
    const baseAlpha = isLight ? 0.28 : 0.1;
    const glowAlpha = isLight ? 0.62 : 0.52;

    const cols = Math.ceil(width / spacing) + 1;
    const rows = Math.ceil(height / spacing) + 1;
    const offsetX = (width - (cols - 1) * spacing) / 2;
    const offsetY = (height - (rows - 1) * spacing) / 2;

    for (let row = 0; row < rows; row += 1) {
      const y = offsetY + row * spacing;
      for (let col = 0; col < cols; col += 1) {
        const x = offsetX + col * spacing;
        const dx = x - currentX;
        const dy = y - currentY;
        const distance = Math.hypot(dx, dy);
        const influence = Math.max(0, 1 - distance / influenceRadius) * intensity;
        const eased = influence * influence;

        const radius = radiusBase + (radiusMax - radiusBase) * eased;
        const alpha = baseAlpha + eased * glowAlpha;
        const r = Math.round(baseR + (249 - baseR) * eased);
        const g = Math.round(baseG + (115 - baseG) * eased);
        const b = Math.round(baseB + (22 - baseB) * eased);

        context.beginPath();
        context.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        context.arc(x, y, radius, 0, Math.PI * 2);
        context.fill();
      }
    }

    const settled =
      targetIntensity === 0 &&
      intensity < 0.01 &&
      Math.abs(pointerX - currentX) < 0.35 &&
      Math.abs(pointerY - currentY) < 0.35;
    if (!settled) {
      frame = window.requestAnimationFrame(draw);
    } else {
      intensity = 0;
      frame = 0;
      // Draw one final static frame (base grid only).
      context.clearRect(0, 0, width, height);
      const isLightStatic = root.dataset.theme === 'light';
      const staticDot = isLightStatic ? 'rgba(148, 163, 184, 0.28)' : 'rgba(161, 161, 170, 0.1)';
      for (let row = 0; row < rows; row += 1) {
        const y = offsetY + row * spacing;
        for (let col = 0; col < cols; col += 1) {
          const x = offsetX + col * spacing;
          context.beginPath();
          context.fillStyle = staticDot;
          context.arc(x, y, radiusBase, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
  };

  const ensureRunning = (): void => {
    if (!frame) frame = window.requestAnimationFrame(draw);
  };

  resize();
  root.dataset.pointer = 'on';
  draw();
  window.addEventListener('resize', () => {
    resize();
    if (!document.hidden) draw();
  }, { passive: true });

  // Re-render when theme changes so dot colors match the active theme.
  const themeObserver = new MutationObserver(() => {
    if (!frame && !document.hidden) draw();
  });
  themeObserver.observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (frame) {
        window.cancelAnimationFrame(frame);
        frame = 0;
      }
      return;
    }
    if (!frame) draw();
  });

  window.addEventListener(
    'pointermove',
    (event) => {
      targetIntensity = 1;
      pointerX = event.clientX;
      pointerY = event.clientY;
      ensureRunning();
    },
    { passive: true },
  );

  window.addEventListener('pointerleave', () => {
    targetIntensity = 0;
    ensureRunning();
  });
}
