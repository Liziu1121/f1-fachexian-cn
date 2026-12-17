// Kept in the JS-compatible subset of TypeScript so the native mirror build
// needs no transpiler. These values are shared by the components and ink loop.
const motionConfig = {
  wheel: { lerp: 0.085, smoothWheel: true, wheelMultiplier: 0.95 },
  enter: 'power4.out',
  transition: 'power4.inOut',
  roll: 'power3.out',
  scrub: 0.8,
  curtain: 0.45,
  aperture: 1.02,
  brush: { holdMs: 270, fadeMs: 760 },
  field: { radius: 180, opacity: 0.055 },
  stagger: { letter: 0.02, line: 0.08, card: 0.055 },
  desktop: { tilt: 5.5, skew: 3, depth: 8, lift: 12, float: 5 },
  mobile: { tilt: 1.5, skew: 0.85, depth: 3, lift: 4, float: 2 }
};
