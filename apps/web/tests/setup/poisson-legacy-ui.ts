// The upstream OpenDesign specs describe the layouts PoissonDesign replaces
// (see apps/web/src/components/poisson/flags.ts). Run them against those code
// paths; PoissonDesign specs flip this back off with `vi.hoisted`.
(globalThis as { __POISSON_LEGACY_UI__?: boolean }).__POISSON_LEGACY_UI__ = true;
