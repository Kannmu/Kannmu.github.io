import assert from 'node:assert/strict';
import test from 'node:test';
import { declaredRelationship, ggufPackages, licenseDeclaration, onnxBundle } from './models.mjs';

const modelFiles = (entries, repo = 'vendor/model') => ({
  repo,
  files: new Map(entries.map(([path, size, lfs]) => [path, {size, lfs}])),
});
const configFiles = [['config.json', 20], ['tokenizer.json', 30], ['tokenizer_config.json', 5]];

function metadata(cardData, tags) {
  return {repo: 'vendor/derivative', raw: {cardData, tags}};
}

test('license metadata preserves IDs and custom names and refuses conflicting tags', () => {
  assert.deepEqual(licenseDeclaration(metadata({license: 'other', license_name: 'mrl'}, ['license:other'])), {code: 'other', name: 'mrl'});
  assert.deepEqual(licenseDeclaration(metadata({}, ['license:mit'])), {code: 'mit', name: null});
  assert.throws(() => licenseDeclaration(metadata({license: 'mit'}, ['license:apache-2.0'])), /disagree/);
  assert.throws(() => licenseDeclaration(metadata({license: 'other'}, ['license:other'])), /missing required/);
});

test('lineage uses the card array and the typed tag for the specific base', () => {
  const model = metadata({base_model: ['org/a', 'org/b']}, ['base_model:org/a', 'base_model:quantized:org/a', 'base_model:merge:org/b']);
  assert.equal(declaredRelationship(model, 'org/a'), 'quantized');
  assert.equal(declaredRelationship(model, 'org/b'), 'merge');
  assert.throws(() => declaredRelationship(model, 'org/guess'), /not a consistent/);
  assert.throws(() => declaredRelationship(metadata({base_model: 'org/c'}, ['base_model:quantized:org/a']), 'org/a'), /not a consistent/);
  assert.throws(() => declaredRelationship(metadata({base_model: 'org/a', base_model_relation: 'merge'}, ['base_model:quantized:org/a']), 'org/a'), /conflicting/);
});

test('GGUF shard numbers define the pack; folders and vision projectors stay separate', () => {
  const packs = ggufPackages(modelFiles([
    ['nested/model-UD-Q4_K_M-00002-of-00002.gguf', 500, {size: 500}],
    ['nested/model-UD-Q4_K_M-00001-of-00002.gguf', 800, {size: 800}],
    ['another/model-UD-Q4_K_M.gguf', 1500], ['mmproj-model-f16.gguf', 200], ['README.md', 42],
  ]));
  const split = packs.find((pack) => pack.count === 2);
  assert.equal(split.first, 'nested/model-UD-Q4_K_M-00001-of-00002.gguf');
  assert.equal(split.variant, 'UD-Q4_K_M');
  assert.equal(split.bytes, 1300);
  assert.equal(split.largest, 800);
  assert.deepEqual(packs.map((pack) => pack.kind), ['model-weights', 'model-weights', 'vision-projector']);
});

test('GGUF rejects missing shards, inconsistent declared counts and missing payload sizes', () => {
  const first = ['model-Q4_K_M-00001-of-00002.gguf', 800];
  assert.throws(() => ggufPackages(modelFiles([first])), /incomplete GGUF set/);
  assert.throws(() => ggufPackages(modelFiles([first, ['model-Q4_K_M-00002-of-00003.gguf', 500]])), /ambiguous shard set/);
  assert.throws(() => ggufPackages(modelFiles([['model-Q4_K_M-1-of-2.gguf', 800]])), /malformed shard name/);
  assert.throws(() => ggufPackages(modelFiles([['model-Q4_K_M.gguf', 120, {size: 800}]])), /inconsistent byte size/);
  assert.throws(() => ggufPackages(modelFiles([['model-Q4_K_M.gguf', null]])), /missing or inconsistent byte size/);
});

test('ONNX measures dtype-specific external chunks and includes only selected runtime JSON', () => {
  const model = modelFiles([
    ...configFiles, ['vocab.txt', 3000], ['generation_config.json', 15],
    ['onnx/model.onnx', 100], ['onnx/model.onnx_data', 600], ['onnx/model.onnx_data_1', 550],
    ['onnx/model_q4f16.onnx', 400],
  ]);
  const config = {'transformers.js_config': {use_external_data_format: {'model.onnx': 2}}};
  const target = {generation: true};
  assert.deepEqual(onnxBundle(model, config, target, 'fp32'), {
    graph_files: 1, external_files: 2, graph_bytes: 100, external_bytes: 1150, runtime_bytes: 70, payload_bytes: 1320,
  });
  assert.deepEqual(onnxBundle(model, config, target, 'q4f16'), {
    graph_files: 1, external_files: 0, graph_bytes: 400, external_bytes: 0, runtime_bytes: 70, payload_bytes: 470,
  });
});

test('ONNX counts the merged decoder path and fails on missing encoder or preprocessing config', () => {
  const entries = [
    ...configFiles, ['preprocessor_config.json', 12],
    ['onnx/encoder_model_quantized.onnx', 100], ['onnx/decoder_model_merged_quantized.onnx', 200],
    ['onnx/decoder_model_quantized.onnx', 900], ['onnx/decoder_with_past_model_quantized.onnx', 800],
  ];
  const target = {graphs: ['encoder_model', 'decoder_model_merged'], preprocessor: true};
  assert.deepEqual(onnxBundle(modelFiles(entries), {}, target, 'q8'), {
    graph_files: 2, external_files: 0, graph_bytes: 300, external_bytes: 0, runtime_bytes: 67, payload_bytes: 367,
  });
  for (const path of ['onnx/encoder_model_quantized.onnx', 'preprocessor_config.json']) {
    assert.throws(() => onnxBundle(modelFiles(entries.filter(([file]) => file !== path)), {}, target, 'q8'), /missing or inconsistent byte size/);
  }
});

test('ONNX rejects undeclared chunks, missing numbered chunks and invalid counts', () => {
  const config = (setting) => ({'transformers.js_config': {use_external_data_format: setting}});
  const model = modelFiles([...configFiles, ['onnx/model.onnx', 100], ['onnx/model.onnx_data', 800]]);
  assert.equal(onnxBundle(model, config(true), {}, 'fp32').external_bytes, 800);
  assert.throws(() => onnxBundle(model, config(false), {}, 'fp32'), /unexpected external data/);
  assert.throws(() => onnxBundle(model, config(2), {}, 'fp32'), /missing or unexpected external data/);
  assert.throws(() => onnxBundle(model, config(101), {}, 'fp32'), /Unsupported external data count/);
});
