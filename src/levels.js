// Etape calme pentru TiFfunnel — schimbă doar atmosfera și culorile, niciodată dificultatea
export const R_MAX = 7.6;
export const HOLE_RADIUS = 1.05;

export const STAGES = [
  {
    name: 'Respirație',
    line: 'Înclină ușor și lasă bila să-și găsească drumul.',
    deep: [0.09, 0.02, 0.20],
    violet: [0.46, 0.10, 0.84],
    magenta: [0.98, 0.10, 0.62],
    pink: [1.00, 0.46, 0.88],
    core: [0.99, 0.90, 1.00],
    bg: 0x090214,
  },
  {
    name: 'Liniște',
    line: 'Nimic nu grăbește. Privește spirala.',
    deep: [0.05, 0.03, 0.22],
    violet: [0.34, 0.16, 0.86],
    magenta: [0.72, 0.22, 0.92],
    pink: [0.86, 0.52, 1.00],
    core: [0.94, 0.90, 1.00],
    bg: 0x07031a,
  },
  {
    name: 'Armonie',
    line: 'Totul se așază în același ritm.',
    deep: [0.12, 0.02, 0.18],
    violet: [0.58, 0.10, 0.72],
    magenta: [1.00, 0.18, 0.58],
    pink: [1.00, 0.55, 0.78],
    core: [1.00, 0.92, 0.96],
    bg: 0x0c0216,
  },
  {
    name: 'Lumină',
    line: 'Centrul strălucește blând, ca o respirație.',
    deep: [0.10, 0.03, 0.16],
    violet: [0.62, 0.18, 0.70],
    magenta: [1.00, 0.32, 0.66],
    pink: [1.00, 0.68, 0.86],
    core: [1.00, 0.96, 0.98],
    bg: 0x0d0318,
  },
  {
    name: 'Pace',
    line: 'Rămâi aici cât dorești.',
    deep: [0.06, 0.02, 0.18],
    violet: [0.40, 0.12, 0.78],
    magenta: [0.86, 0.16, 0.74],
    pink: [0.96, 0.50, 0.92],
    core: [0.98, 0.92, 1.00],
    bg: 0x080218,
  },
];
