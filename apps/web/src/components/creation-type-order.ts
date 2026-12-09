// Shared priority for creation-type entries on Home and Community.
// Each surface owns its supported types and inline/overflow grouping.
export const CREATION_TYPE_ORDER = [
  'prototype',
  'deck',
  'document',
  'image',
  'web-clone',
  'webgl',
  'live-artifact',
] as const;

export type CreationTypeId = (typeof CREATION_TYPE_ORDER)[number];
