import type { InputFieldSpec, ProjectKind } from '@open-design/contracts';
import type { ProjectMetadata, PromptTemplateSummary } from '../../types';
import {
  DEFAULT_IMAGE_MODEL,
  IMAGE_MODELS,
  MEDIA_ASPECTS,
  type MediaModel,
} from '../../media/models';

export type HomeComposerMediaSurface = 'image';

export interface HomeMediaComposerState {
  surface: HomeComposerMediaSurface;
  projectKind: ProjectKind;
  queryTemplate: string;
  fields: InputFieldSpec[];
  inputs: Record<string, unknown>;
  editableFieldNames: string[];
}

export const HOME_MEDIA_CHIP_IDS = ['image'] as const;
const NO_TEMPLATE_PLACEHOLDER = 'No template';
const MEDIA_RESOLUTIONS = ['2k', '4k'] as const;
const MEDIA_RESOLUTION_LABELS: Record<(typeof MEDIA_RESOLUTIONS)[number], string> = {
  '2k': '2K',
  '4k': '4K',
};
const DEFAULT_MEDIA_RESOLUTION = '2k';

export function homeMediaSurfaceForChipId(chipId: string): HomeComposerMediaSurface | null {
  if (chipId === 'image') return 'image';
  return null;
}

export function buildHomeMediaComposer(
  surface: HomeComposerMediaSurface,
  promptTemplates: PromptTemplateSummary[],
  seedInputs: Record<string, unknown> = {},
  options: {
    imageModels?: MediaModel[];
  } = {},
): HomeMediaComposerState {
  const imageModels = options.imageModels ?? IMAGE_MODELS;
  const inputs = normalizeHomeMediaInputs(
    surface,
    {
      ...defaultInputsForSurface(surface, promptTemplates),
      ...seedInputs,
    },
    promptTemplates,
    imageModels,
  );
  const fields = fieldsForSurface(imageModels);
  const editableFieldNames = fields.map((field) => field.name);
  const queryTemplate = queryTemplateForSurface();
  return {
    surface,
    projectKind: surface,
    queryTemplate,
    fields,
    inputs,
    editableFieldNames,
  };
}

export function normalizeHomeMediaInputs(
  surface: HomeComposerMediaSurface,
  raw: Record<string, unknown>,
  promptTemplates: PromptTemplateSummary[] = [],
  imageModels: MediaModel[] = IMAGE_MODELS,
): Record<string, unknown> {
  const ratio = validOption(stringValue(raw.ratio) || stringValue(raw.aspect), MEDIA_ASPECTS, '16:9');
  return {
    mediaKind: 'image',
    subject: stringValue(raw.subject) || 'a premium product concept',
    style: stringValue(raw.style) || 'premium product-studio, elegant composition, refined lighting, restrained color',
    aspect: ratio,
    template: validTemplateId(surface, stringValue(raw.template), promptTemplates),
    designSystem: stringValue(raw.designSystem) || 'the active project design system',
    model: validOption(stringValue(raw.model), imageModels.map((m) => m.id), DEFAULT_IMAGE_MODEL),
    ratio,
    resolution: validOption(stringValue(raw.resolution), MEDIA_RESOLUTIONS, DEFAULT_MEDIA_RESOLUTION),
  };
}

export function metadataForHomeMediaComposer(
  _surface: HomeComposerMediaSurface,
  inputs: Record<string, unknown>,
  promptTemplates: PromptTemplateSummary[],
): ProjectMetadata {
  const template = promptTemplates.find((item) => item.id === stringValue(inputs.template)) ?? null;
  const promptTemplate = template
    ? {
        id: template.id,
        surface: template.surface,
        title: template.title,
        prompt: template.summary,
        summary: template.summary,
        category: template.category,
        ...(template.tags ? { tags: template.tags } : {}),
        ...(template.model ? { model: template.model } : {}),
        ...(template.aspect ? { aspect: template.aspect } : {}),
        source: template.source,
      }
    : undefined;

  // The image surface no longer seeds ratio from the composer footer. The
  // prompt marks it as not provided, infers a safe default, and asks only when
  // a choice materially changes the output. We seed `kind`, the selected image
  // route and any picked prompt template, mirroring how prototype/deck defer
  // their settings. Persisting the image route keeps the run aligned with the
  // model shown in the Home composer.
  const imageModel = stringValue(inputs.model);
  return {
    kind: 'image',
    ...(imageModel ? { imageModel } : {}),
    ...(promptTemplate ? { promptTemplate } : {}),
  };
}

export function templatesForHomeMediaSurface(
  _surface: HomeComposerMediaSurface,
  promptTemplates: PromptTemplateSummary[],
): PromptTemplateSummary[] {
  return promptTemplates.filter((template) => template.surface === 'image');
}

function fieldsForSurface(imageModels: MediaModel[] = IMAGE_MODELS): InputFieldSpec[] {
  return [
    stringField('designSystem', 'Design system', 'Design system'),
    selectField('model', 'Model', imageModels.map((m) => m.id), modelLabels(imageModels)),
    selectField('ratio', 'Ratio', MEDIA_ASPECTS),
    selectField('resolution', 'Resolution', MEDIA_RESOLUTIONS, MEDIA_RESOLUTION_LABELS),
  ];
}

function queryTemplateForSurface(): string {
  // No ratio / model / resolution slots — those are asked for by the agent
  // during the run rather than baked into the prompt body.
  return 'Create a premium product-studio image using {{designSystem}}: elegant composition, refined lighting, restrained color, rich material detail, and commercial campaign-level polish.';
}

function defaultInputsForSurface(
  surface: HomeComposerMediaSurface,
  promptTemplates: PromptTemplateSummary[],
): Record<string, unknown> {
  return {
    template: firstTemplateId(surface, promptTemplates),
    designSystem: 'the active project design system',
    model: DEFAULT_IMAGE_MODEL,
    ratio: '16:9',
    resolution: DEFAULT_MEDIA_RESOLUTION,
  };
}

function stringField(name: string, label: string, placeholder?: string): InputFieldSpec {
  return {
    name,
    label,
    type: 'string',
    ...(placeholder ? { placeholder } : {}),
  };
}

function selectField(
  name: string,
  label: string,
  options: readonly string[],
  optionLabels: Record<string, string> = {},
  placeholder?: string,
): InputFieldSpec {
  return {
    name,
    label,
    type: 'select',
    options: [...options],
    ...(placeholder ? { placeholder } : {}),
    optionLabels,
  };
}

function firstTemplateId(
  surface: HomeComposerMediaSurface,
  promptTemplates: PromptTemplateSummary[],
): string {
  return templatesForHomeMediaSurface(surface, promptTemplates)[0]?.id ?? NO_TEMPLATE_PLACEHOLDER;
}

function validTemplateId(
  surface: HomeComposerMediaSurface,
  rawTemplate: string,
  promptTemplates: PromptTemplateSummary[],
): string {
  const templates = templatesForHomeMediaSurface(surface, promptTemplates);
  if (templates.some((template) => template.id === rawTemplate)) return rawTemplate;
  return templates[0]?.id ?? NO_TEMPLATE_PLACEHOLDER;
}

function modelLabels(models: Array<{ id: string; label: string }>): Record<string, string> {
  const labels: Record<string, string> = {};
  for (const model of models) labels[model.id] = model.label;
  return labels;
}

function validOption<T extends string>(
  raw: string,
  options: readonly T[],
  fallback: T,
): T {
  return options.includes(raw as T) ? raw as T : fallback;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
}
