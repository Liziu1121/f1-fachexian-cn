// Kept in the JS-compatible subset of TypeScript so the native mirror build
// needs no transpiler. These values are shared by the components and ink loop.
const motionConfig = {
  wheel: { lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 },
  enter: 'power4.out',
  transition: 'power4.inOut',
  roll: 'power3.out',
  scrub: 0.8,
  focusScrub: 0.65,
  overlap: 0.18,
  follow: { duration: 0.45, ease: 'power3.out' },
  spring: 'elastic.out(1, 0.4)',
  beats: { leave: 0.38, cover: 0.42, hold: 0.2, reveal: 0.48, overlap: 0.15, timeout: 1800 },
  tower: { line: 0.04, row: 0.05, column: 0.02, roll: 1.3 },
  floatPeriod: 4,
  aperture: 1.02,
  brush: { holdMs: 270, fadeMs: 760 },
  field: { radius: 180, opacity: 0.055 },
  stagger: { letter: 0.02, line: 0.08, card: 0.055 },
  desktop: { tilt: 5.5, skew: 3, depth: 8, lift: 12, float: 5 },
  mobile: { tilt: 1.5, skew: 0.85, depth: 3, lift: 4, float: 2 }
};
