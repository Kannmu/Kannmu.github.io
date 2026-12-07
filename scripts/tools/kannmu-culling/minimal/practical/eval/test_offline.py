"""Synthetic only: all mock metadata, model bytes, stats and attempts are temporary."""
from __future__ import annotations

from io import BytesIO
import json
from pathlib import Path
import types
import tempfile
import unittest
from unittest.mock import patch

import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from PIL import Image, ImageCms
from scipy.stats import spearmanr

import evaluate_once as runner
import inference
import integrity as guard
import metrics
import references

HEX = 'a' * 64


def encoded(data):
    return (json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n').encode()


def write(root, key, value):
    file = root / key
    file.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
    raw = value if isinstance(value, bytes) else encoded(value)
    file.write_bytes(raw)
    return guard.sha_bytes(raw)


def _constant_graph(side, inp, out, dynamic, dynamic_quant=False):
    b = 'N' if dynamic else 1
    path = ('QuantInput', 'scale', 'zero')
    base = [helper.make_node('Cast', [inp], ['x'], to=TensorProto.FLOAT)]
    if dynamic_quant:
        base.extend((helper.make_node('DynamicQuantizeLinear', ['x'], path),
                     helper.make_node('DequantizeLinear', path, ['dq'])))
    base.extend((helper.make_node('ReduceMean', ['dq' if dynamic_quant else 'x'], ['means'], axes=[1, 2, 3], keepdims=0),
                 helper.make_node('Mul', ['means', 'factor'], [out])))
    graph = helper.make_graph(base, 'synthetic-only', [helper.make_tensor_value_info(inp, TensorProto.UINT8, [b, side, side, 3])],
                              [helper.make_tensor_value_info(out, TensorProto.FLOAT, [b])],
                              [numpy_helper.from_array(np.float32(0.25), 'factor')])
    model = helper.make_model(graph, opset_imports=[helper.make_operatorsetid('', 17)], ir_version=10)
    onnx.checker.check_model(model)
    return model.SerializeToString()


def stub_lock(root):
    tool = 'tools/kannmu-culling/'
    stageassets = [tool + filename for filename in (
        'index.html', 'zh/index.html', 'app.mjs', 'rank.mjs', 'worker.mjs', 'webmcp.mjs', 'model.mjs',
        'model.json', 'photo-ops.mjs', 'practical-preprocess.mjs', 'runtime/ort/ort.wasm.min.mjs',
        'runtime/ort/ort-wasm-simd-threaded.wasm')]
    files = {k: write(root, k, f'Synthetic marker: {k}'.encode()) for k in guard.REQUIRED_FILES}
    for key in stageassets:
        files[guard.STAGE_FILES + key] = write(root, guard.STAGE_FILES + key, b'synthetic-only')
    files[guard.BROWSER_FIXTURES] = write(root, guard.BROWSER_FIXTURES, {'kind': 'synthetic'})
    supervised, admittance = ('practical/data/' + name for name in ('supervised.jsonl', 'supervised_audit.json'))
    files[supervised] = write(root, supervised, b'synthetic source only')
    receipt = {k: {'files': n, 'image_membership_sha256': HEX} for k, n in guard.COUNTS.items()}
    empty = {k: 0 for k in guard.COUNTS}
    files[admittance] = write(root, admittance, {
        'schema': 'culling-practical-supervised-audit/1', 'status': 'ADMITTED', 'manifest_sha256': files[supervised],
        'blind_intersections': empty, 'opaque_source_id_intersections': empty, 'blind_reference_membership': receipt,
    })
    files[guard.SELECTION] = write(root, guard.SELECTION, {
        'mode': 'direct', 'variant': 'fp32', 'member_sha256': files[supervised], 'onnx_sha256': files[guard.CANDIDATE],
    })
    fit = 'practical/artifacts/training/direct.json'
    files[fit] = write(root, fit, {'mode': 'direct', 'checkpoint_sha256': files[guard.CHECKPOINT], 'inputs': {
        'cohort_sha256': files[supervised], 'teacher_report_sha256': None, 'pseudo_sha256': None}})
    files[guard.CANDIDATE_MANIFEST] = write(root, guard.CANDIDATE_MANIFEST, {
        'schema': 'culling-practical-model/1', 'file': 'kannmu_culling.onnx',
        'bytes': (root / guard.CANDIDATE).stat().st_size, 'model': 'direct', 'format': 'fp32', 'phase': 'candidate',
        'side': 192, 'padding_rgb': [124, 116, 104], 'onnx_sha256': files[guard.CANDIDATE],
        'selection_sha256': files[guard.SELECTION], 'checkpoint_file': 'student.pt', 'checkpoint_sha256': files[guard.CHECKPOINT],
    })
    files[guard.CODEC] = write(root, guard.CODEC, {'mode': 'wasm-dct', 'side': 192, 'padding_rgb': [124, 116, 104],
                                                   'python_reference': {'faster_decode': True}})
    files[guard.EVA_PREPROCESS_LOCK] = write(root, guard.EVA_PREPROCESS_LOCK, {
        'side': 252, 'padding_rgb': [123, 117, 104], 'python_resampling': 'BILINEAR', 'canvas_quality': 'high',
    })
    files[guard.PUBLIC_MANIFEST] = write(root, guard.PUBLIC_MANIFEST, {
        'version': 'pixel-a3fcd260ab72', 'status': 'released', 'viewSide': 288, 'artifact': 'culling-a3fcd260ab72.onnx',
        'bytes': (root / guard.PUBLIC_ONNX).stat().st_size, 'sha256': files[guard.PUBLIC_ONNX], 'calibration': guard.PUBLIC_CALIBRATION,
    })
    files[guard.DATASET_AUDIT] = write(root, guard.DATASET_AUDIT, {
        'manifest_train_sha256': files[guard.UNLABELED_MANIFEST], 'blind_sha256_intersections': empty,
        'blind_evaluation_runs': 0, 'blind_sha_only_receipt': receipt,
    })
    model = {'file': 'artifacts/kannmu_culling.onnx', 'bytes': (root / guard.CANDIDATE).stat().st_size,
             'sha256': files[guard.CANDIDATE], 'checkpoint_sha256': files[guard.CHECKPOINT],
             'audit': 'artifacts/model.json', 'audit_sha256': files[guard.CANDIDATE_MANIFEST]}
    browser_model = guard.STAGE_FILES + tool + 'model.json'
    files[browser_model] = write(root, browser_model, {'schema': 'culling-practical-browser/1', 'backend': 'wasm',
        'sha256': model['sha256'], 'bytes': model['bytes'], 'mode': 'wasm-dct', 'side': 192,
        'padding_rgb': [124, 116, 104], 'codec_sha256': files[guard.CODEC]})
    stage = {'schema': 'culling-practical-web/1', 'mode': 'stage-a-candidate', 'artifact': model,
             'codec_file': 'qa/codec_lock.json', 'codec_sha256': files[guard.CODEC],
             'files': {r: files[guard.STAGE_FILES + r] for r in stageassets}}
    fingerprint = guard.sha_bytes(json.dumps(stage, separators=(',', ':'), ensure_ascii=False).encode())
    stage['fingerprint_sha256'] = fingerprint
    files[guard.STAGE] = write(root, guard.STAGE, stage)
    runtime = {'backend': 'wasm', 'requestedBackend': 'wasm', 'executionProviders': ['wasm'], 'numThreads': 1, 'proxy': False,
               'modelSha256': model['sha256'], 'codecSha256': files[guard.CODEC]}
    traces = [{'sha256': f'{i:064x}', 'score': float(i), 'milliseconds': 999} for i in range(58)]
    proof = {'status': 'COMPLETE', 'product_ok': True, 'artifact': model, 'web_fingerprint_sha256': fingerprint,
             'codec_sha256': files[guard.CODEC], 'fixtures_sha256': files[guard.BROWSER_FIXTURES], 'host': 'NiuLab-Zero',
             'browser_version': 'synthetic-only', 'browser_flags': ['--disable-gpu', '--disable-webgpu'], 'gates': {
                 'P2': {'status': 'FAIL', 'measured': {'n': 50, 'scores': [
                     {'sha256': f'{i:064x}', 'python_score': i, 'browser_score': 99-i} for i in range(50)]}},
                 'P3': {'status': 'PASS', 'measured': {'max_absolute_score_delta': 0.0, 'order_agreement': 1,
                                                       'page_file_isolation': True, 'native_cdp': True, 'n': 2,
                                                       'scores': [{'delta': 0., 'ui_score': 1., 'tool_score': 1.}]*2}},
                 **{k: {'status': 'FAIL', 'measured': {'n_prespecified': 58, 'n_measured': 58, 'n_failed': 0, 'runtime': runtime,
                                                       'raw': traces, 'e2e_vs_tensor_scores_equal': True,
                                                       'milliseconds': {'max': 999}}} for k in ('L1', 'L2')},
                 'L3': {'status': 'PASS', 'measured': {'n': 1001, 'repeated_n': 1001, 'csv_exported_rows': 1001,
                                                       'crashes': 0, 'nested': True, 'full_descending_sort': True,
                                                       'bounded_memory_no_observed_leak': True}},
             }}
    files[guard.BROWSER_PROOF] = write(root, guard.BROWSER_PROOF, proof)
    lock = {'phase': 'locked-before-blind', 'files': files, 'model_sha256': model['sha256'],
            'web_fingerprint_sha256': fingerprint, 'browser_proof': guard.BROWSER_PROOF, 'codec_lock': guard.CODEC,
            'web_stage': guard.STAGE, 'browser_fixtures': guard.BROWSER_FIXTURES}
    patch_pins = {'EVA_SHA': files[guard.EVA_ONNX], 'EVA_RESIZE_SHA': files[guard.EVA_PREPROCESS_LOCK],
                  'PUBLIC_SHA': files[guard.PUBLIC_ONNX], 'PUBLIC_BYTES': (root / guard.PUBLIC_ONNX).stat().st_size,
                  'AUDIT_SHA': files[guard.DATASET_AUDIT]}
    return lock, proof, patch_pins


class ProtocolTests(unittest.TestCase):
    def test_strict_json_paths_and_no_hidden_external_open(self):
        for raw in (b'{"z":1,"z":2}', b'{"z":NaN}', b'{"z":1e9999}'):
            with self.assertRaises(ValueError):
                guard.json_strict(raw)
        for p in ('../opaque', 'practical/qa/../../opaque', 'a\\b', 'a//b', './a', '/a', ''):
            with self.assertRaises(ValueError):
                guard.lexical_path(Path('/offline'), p)

    def test_only_hard_browser_integrity_is_gate_and_mutation_fails(self):
        with tempfile.TemporaryDirectory() as scratch:
            root = Path(scratch).resolve()
            lock, proof, pins = stub_lock(root)
            digest = write(root, guard.RELEASE_LOCK, lock)
            with patch.multiple(guard, **pins):
                self.assertEqual(guard.load_frozen(root, digest).model_sha256, lock['model_sha256'])
                # Old thresholds intentionally fail in stub P2/L1/L2. Real product evidence must pass.
                proof['gates']['P3']['measured']['page_file_isolation'] = False
                lock['files'][guard.BROWSER_PROOF] = write(root, guard.BROWSER_PROOF, proof)
                new_digest = write(root, guard.RELEASE_LOCK, lock)
                with self.assertRaisesRegex(ValueError, 'isolation'):
                    guard.load_frozen(root, new_digest)
                with self.assertRaisesRegex(ValueError, 'authorized digest'):
                    guard.load_frozen(root, digest)
                write(root, guard.CANDIDATE, b'changed')
                with self.assertRaisesRegex(ValueError, 'Changed release-lock member'):
                    guard.load_frozen(root, new_digest)

    def test_marker_exists_before_any_work_and_success_or_failure_cannot_repeat(self):
        for fail in (True, False):
            with self.subTest(fail=fail), tempfile.TemporaryDirectory() as scratch:
                root = Path(scratch).resolve()
                (root / guard.QA).mkdir(parents=True, mode=0o700)
                frozen = guard.Frozen(root, HEX, {}, HEX, HEX, {}, False, 'native-full', 'synthetic-only')

                def work(attempt_sha):
                    marker = (root / guard.RUN_MARKER)
                    self.assertEqual(marker.stat().st_mode & 0o777, 0o600)
                    self.assertEqual(guard.sha_file(marker), attempt_sha)
                    self.assertEqual(json.loads(marker.read_text())['status'], 'ALLOCATED_NEVER_RETRY')
                    if fail:
                        raise ValueError('simulated pre-truth failure')
                    return {'offline': True}

                if fail:
                    with self.assertRaisesRegex(ValueError, 'simulated'):
                        runner.run_reserved(frozen, work)
                else:
                    runner.run_reserved(frozen, work)
                report = json.loads((root / guard.REPORT).read_text())
                self.assertEqual(report['status'], 'FAILED_INCOMPLETE_ONCE' if fail else 'COMPLETE_ONCE')
                with self.assertRaises(FileExistsError):
                    runner.run_reserved(frozen, lambda _mark: self.fail('Protected opener called twice'))

    def test_reference_projection_and_membership_uses_canonical_receipt(self):
        raw = b'{"legacy-one":{"value": [5, {"nested": 2}]},"legacy-two":true}'
        self.assertEqual(set(references._top_keys(raw)), {'legacy-one', 'legacy-two'})
        p = references.Photo('b', Path('/offline/b.jpg'), 'g2', .2, 'b'*64)
        q = references.Photo('a', Path('/offline/a.jpg'), 'g1', .4, 'a'*64)
        expected = guard.sha_bytes(f'a\t{q.encoded_sha256}\nb\t{p.encoded_sha256}\n'.encode())
        self.assertEqual(references.cohort_sha([p, q]), expected)
        with tempfile.TemporaryDirectory() as scratch:
            root = Path(scratch).resolve()
            f = guard.Frozen(root, HEX, {}, HEX, HEX, {}, False, 'native-full', 'unused')
            with patch.object(references, '_read_pinned', side_effect=AssertionError('No real references')):
                with self.assertRaisesRegex(ValueError, 'Missing|Invalid'):
                    references.open_blind_corpora(f, attempt_sha256=HEX)


class StatisticsTests(unittest.TestCase):
    def test_weighted_tie_ranks_equal_duplicated_samples(self):
        target = np.array([3., 1., 3., 5., 4.])
        pred = np.array([9., 7., 7., 12., 1.])
        weights = np.array([3, 0, 2, 1, 2])
        ix = np.repeat(np.arange(len(target)), weights)
        got, = metrics._spearman(metrics._encoded(target), [metrics._encoded(pred)], weights)
        self.assertAlmostEqual(got, spearmanr(target[ix], pred[ix]).statistic, places=14)

    def test_same_group_pair_exclusion_gap_ties_and_paired_contrast(self):
        y = [.0, .1, .2, .4]
        grp = ['a', 'a', 'b', 'c']
        x = {'candidate': [.0, .1, .2, .4], 'eva02': [.0, .1, .2, .4], 'published': [1., 1., 1., 1.]}
        p = metrics.evaluate('avt', y, grp, x, draws=15)
        self.assertEqual(p['comparable_pairs'], 5)
        self.assertEqual(p['metrics']['strong_pair_agreement']['models']['published']['estimate'], .5)
        self.assertEqual(p['metrics']['strong_pair_agreement']['paired_candidate_minus_reference']['eva02']['ci95_percentile'], [0., 0.])
        self.assertIsNone(p['metrics']['spearman']['models']['published']['estimate'])
        self.assertIsNone(p['metrics']['spearman']['models']['published']['ci95_percentile'])

    def test_auc_and_score_saturation(self):
        y = [0, 0, 1, 1]
        predictors = dict(candidate=[0, 2, 2, 3], eva02=[3, 2, 1, 0], published=[1, 1, 1, 1])
        out = metrics.evaluate('commons_test', y, ['g1', 'g2', 'g2', 'g3'], predictors, draws=15)
        self.assertEqual(out['metrics']['roc_auc']['models']['candidate']['estimate'], .875)
        self.assertEqual(out['metrics']['roc_auc']['models']['eva02']['estimate'], 0.)
        self.assertEqual(out['metrics']['roc_auc']['models']['published']['estimate'], .5)
        self.assertEqual(metrics.discrimination([0, 2, 50, 98, 100])['saturated_fraction'], .8)


class InferenceTests(unittest.TestCase):
    def test_narrow_grayscale_valid_rgb_icc_fallback_only(self):
        def original(raw):
            with Image.open(BytesIO(raw)) as opened:
                return ImageCms.profileToProfile(opened, BytesIO(opened.info['icc_profile']), ImageCms.createProfile('sRGB'), outputMode='RGB')
        legacy = types.SimpleNamespace(decode_rgb=original, _flatten_on_white=lambda im, fmt: im)
        badge = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
        for genre, value, expected_fallback in (('L', 107, True), ('RGB', (107, 107, 107), False)):
            with self.subTest(genre=genre), Image.new(genre, (18, 30), value) as image, BytesIO() as raw:
                image.save(raw, format='JPEG', icc_profile=badge)
                color, fallback = inference._legacy_rgb(legacy, raw.getvalue())
                with color:
                    self.assertEqual(color.getpixel((0, 0)), (107, 107, 107))
                    self.assertEqual(fallback, expected_fallback)
        with Image.new('L', (18, 30), 107) as image, BytesIO() as raw:
            image.save(raw, format='JPEG', icc_profile=b'invalid profile')
            with self.assertRaises((ImageCms.PyCMSError, OSError)):
                inference._legacy_rgb(legacy, raw.getvalue())

    def test_real_synthetic_onnx_only(self):
        with tempfile.TemporaryDirectory() as scratch:
            root = Path(scratch).resolve()
            files = {guard.CANDIDATE: write(root, guard.CANDIDATE, _constant_graph(192, 'input', 'score', True)),
                     guard.EVA_ONNX: write(root, guard.EVA_ONNX, _constant_graph(252, 'input', 'score', True, True)),
                     guard.PUBLIC_ONNX: write(root, guard.PUBLIC_ONNX, _constant_graph(288, 'rgb_u8_nhwc', 'logit', False)),
                     guard.PHOTO_MODULE: write(root, guard.PHOTO_MODULE, b'import numpy as np\ndef prepare(raw, *, side, faster_decode): return np.ones((side,side,3), dtype=np.uint8)'),
                     guard.EVA_PIXELS: write(root, guard.EVA_PIXELS, b'import numpy as np\nfrom PIL import Image\ndef decode_rgb(raw): return Image.new("RGB", (6,4), "white")\ndef prepare_rgb(im, k): return np.zeros((252,252,3), dtype=np.uint8)\ndef _flatten_on_white(im, fmt): return im')}
            fake = guard.Frozen(root, HEX, files, HEX, HEX, {}, True, 'synthetic-only', 'unused')
            models, view, runtime = inference.create_models(fake)
            self.assertEqual(runtime['batches'], {'candidate': 16, 'eva02': 1, 'published': 1})
            path = root / 'toy.jpg'
            data = b'not an actual image; preparation stub replaces it'
            path.write_bytes(data)
            toy = references.Photo('toy', path, 'toy-group', .2, guard.sha_bytes(data))
            scores, icc_fallbacks = inference.evaluate_photos(root, [toy], models, view)
            self.assertEqual(icc_fallbacks, 0)
            self.assertEqual(scores['candidate'].tolist(), [.25])
            self.assertEqual(scores['eva02'].tolist(), [0.])
            self.assertGreater(models['published'].display(scores['published'])[0], 50.)
            path.write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'changed'):
                inference.evaluate_photos(root, [toy], models, view)


if __name__ == '__main__':
    unittest.main()
