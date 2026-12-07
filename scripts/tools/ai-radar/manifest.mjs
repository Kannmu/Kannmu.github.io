const groups = {
  './models.mjs': ['model-license-trail', 'gguf-size-planner', 'browser-onnx-payload'],
  './services.mjs': ['ai-modality-map', 'ai-status-recovery'],
  './packaging.mjs': ['ai-sdk-release-gap', 'ai-wheel-coverage'],
  './scholar.mjs': ['evaluation-dataset-audit', 'ai-review-visibility', 'ai-doi-metadata'],
};

const entries = Object.entries(groups).flatMap(([file, ids]) => ids.map((id) => [id, file]));
const files = new Map(entries);
if (files.size !== entries.length) throw new Error('Duplicate AI Radar manifest ID');
export const toolIds = Object.freeze([...files.keys()]);

export async function loadCollector(id) {
  const file = files.get(id);
  if (!file) return undefined;
  const { collectors } = await import(file);
  return Object.hasOwn(collectors ?? {}, id) ? collectors[id] : undefined;
}
