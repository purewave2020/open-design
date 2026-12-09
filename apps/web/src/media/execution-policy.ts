import type { MediaExecutionPolicy } from '@open-design/contracts';
import type { ProjectMetadata } from '../types';

function cleanModel(model: unknown): string {
  return typeof model === 'string' ? model.trim() : '';
}

export function mediaExecutionPolicyForProjectMetadata(
  metadata: ProjectMetadata | null | undefined,
): MediaExecutionPolicy | undefined {
  if (!metadata) return undefined;
  const automaticRoute = metadata.strategyBinding?.provenance === 'automatic_default';
  const hasSelectedModel = cleanModel(metadata.imageModel);
  // A creation type is a preference, not media authorization. On the automatic
  // Discovery route, a Query can request another medium or several outputs.
  // Preserve explicit model policies and let the host enforce real access.
  if (automaticRoute && !hasSelectedModel) {
    return { mode: 'enabled' };
  }
  if (metadata.kind === 'image') {
    const model = cleanModel(metadata.imageModel);
    return model
      ? { mode: 'enabled', allowedSurfaces: ['image'], allowedModels: [model] }
      : { mode: 'enabled', allowedSurfaces: ['image'] };
  }
  return undefined;
}
