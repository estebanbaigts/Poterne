// Cadrages de la version 2 (mètres). step : index de l'étape ; sans step,
// point de passage. Les gros plans sur l'écran se font par-dessus l'épaule
// de Thomas, en longue focale.

export const SCREEN_LOOK = [0.005, 0.868, -0.73];

export const KEYS_V2 = [
  { step: 0, pos: [1.85, 1.6, 2.05], look: [-0.2, 0.95, -0.95], fov: 46 },
  { pos: [0.8, 1.45, 0.95], look: [0.05, 0.9, -0.73], fov: 32 },
  { step: 1, pos: [0.22, 1.31, 0.1], look: [0.04, 0.826, -0.722], fov: 15.5 },
  { step: 2, pos: [0.21, 1.3, 0.08], look: [-0.012, 0.858, -0.731], fov: 15.5 },
  { pos: [-0.3, 1.45, 0.75], look: [-0.6, 2.2, -8], fov: 44 },
  { step: 3, pos: [-0.5, 1.22, 1.2], look: [-0.55, 2.05, -8], fov: 56 },
  { pos: [0.55, 1.55, 0.75], look: [0.0, 0.9, -0.73], fov: 30 },
  { step: 4, pos: [0.22, 1.31, 0.1], look: [0.0, 0.862, -0.733], fov: 16 },
  { step: 5, pos: [0.22, 1.31, 0.1], look: [0.04, 0.826, -0.722], fov: 15.5 },
  { pos: [-0.35, 1.42, 0.45], look: [-0.2, 1.0, -1.0], fov: 44 },
  { step: 6, pos: [-0.88, 1.32, 0.3], look: [-0.15, 1.15, -1.6], fov: 52 },
  { pos: [-0.2, 1.4, 0.4], look: [0.0, 0.9, -0.73], fov: 30 },
  { step: 7, pos: [0.21, 1.3, 0.08], look: [-0.012, 0.858, -0.731], fov: 15.5 },
  { pos: [0.8, 1.6, 1.2], look: [-0.4, 1.3, -2], fov: 40 },
  { step: 8, pos: [1.95, 1.72, 2.45], look: [-0.75, 1.5, -3], fov: 52 },
];

// Portrait : on vise la partie utile de l'écran et on recule les plans larges.
export const PORTRAIT_V2 = {
  0: { pos: [1.6, 1.75, 2.6], look: [-0.15, 0.95, -0.9] },
  1: { pos: [0.2, 1.29, 0.06], look: [0.04, 0.83, -0.73] },
  2: { pos: [0.2, 1.29, 0.06], look: [0.02, 0.875, -0.73] },
  3: { pos: [-0.5, 1.3, 1.5], look: [-0.5, 2.2, -8] },
  4: { pos: [0.2, 1.3, 0.06], look: [0.01, 0.87, -0.73] },
  5: { pos: [0.2, 1.29, 0.06], look: [0.04, 0.83, -0.73] },
  6: { pos: [-1.0, 1.38, 0.6], look: [-0.2, 1.1, -1.4] },
  7: { pos: [0.2, 1.29, 0.06], look: [0.02, 0.875, -0.73] },
  8: { pos: [1.7, 1.8, 2.6], look: [-0.6, 1.4, -3] },
};
