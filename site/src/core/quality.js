// Niveaux de qualité. On part d'une estimation (écran, pointeur, mémoire),
// puis on descend d'un cran si la cadence mesurée reste trop basse.

const TIERS = {
  high: {
    name: 'high',
    dprMax: 2,
    shadows: true,
    shadowSize: 2048,
    bloom: true,
    msaa: 4,
    particles: 5200,
    tokens: 14,
    trees: 900,
    terrainSegments: 220,
    extraLights: true,
    chamfer: true,
  },
  medium: {
    name: 'medium',
    dprMax: 1.5,
    shadows: false,
    shadowSize: 1024,
    bloom: true,
    msaa: 0,
    particles: 3200,
    tokens: 10,
    trees: 560,
    terrainSegments: 160,
    extraLights: false,
    chamfer: true,
  },
  low: {
    name: 'low',
    dprMax: 1,
    shadows: false,
    shadowSize: 1024,
    bloom: false,
    msaa: 0,
    particles: 2000,
    tokens: 8,
    trees: 360,
    terrainSegments: 120,
    extraLights: false,
    chamfer: false,
  },
};

export function isMobileLayout() {
  return window.innerWidth < 900 || window.innerWidth / window.innerHeight < 0.8;
}

export function detectQuality(forced) {
  if (forced && TIERS[forced]) return { ...TIERS[forced] };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const mobile = coarse || isMobileLayout();
  const mem = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  let tier = mobile ? 'medium' : 'high';
  if (mem <= 2 || (mobile && cores <= 4)) tier = 'low';
  return { ...TIERS[tier] };
}

export function lowerTier(q) {
  if (q.name === 'high') return { ...q, name: 'medium', dprMax: 1.5, shadows: false, msaa: 0 };
  if (q.name === 'medium') return { ...q, name: 'low', dprMax: 1, bloom: false };
  return null;
}

// Mesure la durée moyenne d'image sur une fenêtre glissante.
export class FrameMeter {
  constructor(size = 90) {
    this.size = size;
    this.buf = [];
    this.skip = 45; // ignore les premières images (compilation des shaders)
  }
  push(ms) {
    if (this.skip > 0) {
      this.skip--;
      return null;
    }
    this.buf.push(ms);
    if (this.buf.length < this.size) return null;
    const avg = this.buf.reduce((a, b) => a + b, 0) / this.buf.length;
    this.buf.length = 0;
    return avg;
  }
  reset(skip = 30) {
    this.buf.length = 0;
    this.skip = skip;
  }
}
