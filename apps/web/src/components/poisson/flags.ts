/**
 * PoissonDesign is the product UI. The OpenDesign layouts it replaces (category
 * tabs in 设计文件, the share / hand-off toolbar entries, the chat-head
 * dropdown, the @ / slash palettes, the source-import design-system flow, the
 * "OpenDesign" wording …) stay in the code behind this switch.
 *
 * Nothing in the app turns it on. The unit-test setup does
 * (`tests/setup/poisson-legacy-ui.ts`), so the upstream OpenDesign specs keep
 * guarding those code paths; the PoissonDesign specs turn it back off.
 */
export function poissonLegacyUi(): boolean {
  return (globalThis as { __POISSON_LEGACY_UI__?: boolean }).__POISSON_LEGACY_UI__ === true;
}

/** Product name shown in the UI. */
export function poissonBrandName(): string {
  return poissonLegacyUi() ? 'OpenDesign' : 'PoissonDesign';
}
