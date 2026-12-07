"""Validate the frozen practical candidate without opening any blind references."""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
from pathlib import Path, PurePosixPath
import math
import re
import socket

SHA = re.compile(r'[a-f0-9]{64}')
PRACTICAL = 'practical/'
QA = PRACTICAL + 'qa/'
CANDIDATE = PRACTICAL + 'artifacts/kannmu_culling.onnx'
CANDIDATE_MANIFEST = PRACTICAL + 'artifacts/model.json'
CHECKPOINT = PRACTICAL + 'artifacts/student.pt'
SELECTION = PRACTICAL + 'artifacts/selection.json'
TRAIN_INPUT_SELECTION = QA + 'train_input_selection.json'
UNLABELED_MANIFEST = 'manifests/manifest_train.jsonl'
SUPERVISED_FILE_OPTIONS = {'supervised.jsonl', 'avt_supervised.jsonl'}
PSEUDO = PRACTICAL + 'data/pseudo_appeal.jsonl'
TEACHER = PRACTICAL + 'data/teacher_report.json'
CODEC = QA + 'codec_lock.json'
BROWSER_PROOF = QA + 'browser.json'
BROWSER_FIXTURES = QA + 'browser_fixtures.json'
STAGE = PRACTICAL + 'web-stage/stage.json'
STAGE_FILES = PRACTICAL + 'web-stage/site/'
PHOTO_MODULE = PRACTICAL + 'code/model/photo.py'
RELEASE_LOCK = QA + 'release_lock.json'
RUN_MARKER = QA + 'stage_b_once.json'
REPORT = QA + 'stage_b.json'
EVA_ONNX = 'artifacts/kannmu_culling_int8.onnx'
EVA_PREPROCESS_LOCK = 'preflight/resize_parity_lock.json'
EVA_PIXELS = 'code/resize/pixel_reference.py'
PUBLIC_ONNX = PRACTICAL + 'baselines/public.onnx'
PUBLIC_MANIFEST = PRACTICAL + 'baselines/public.json'
DATASET_AUDIT = 'manifests/dataset_audit.json'
# Original experiment pins, established before this protocol was written.
EVA_SHA = 'ba166664c2e6354b2f2a775f6752387a8d1336aa24a55c609e36381c308daa76'
EVA_RESIZE_SHA = '76dce97417bd796dc9ddeaeb6e287ebed3977fd8b13430ace9df857c0d741a16'
PUBLIC_SHA = 'a3fcd260ab721144169568135142321f31984fdd0dc2697802d8489b60b00f2d'
AUDIT_SHA = '85599a666736994afbe1e6db8ce0b3a6b8b2f4a01c2b92838f5bb31ace91dc34'
PUBLIC_BYTES = 3_721_747
PUBLIC_CALIBRATION = {'slope': 0.20668462624901884, 'intercept': -0.42267754198244833}
COUNTS = {'avt': 175, 'commons_test': 69, 'koniq10k': 10_073}
CAND_SIDE = 192
CAND_PAD = [124, 116, 104]
EVAL_SOURCE = tuple(PRACTICAL + 'code/eval/' + name for name in (
    'evaluate_once.py', 'inference.py', 'integrity.py', 'metrics.py', 'references.py'))
REQUIRED_FILES = {CANDIDATE, CANDIDATE_MANIFEST, CHECKPOINT, SELECTION, CODEC, BROWSER_PROOF, STAGE, PHOTO_MODULE,
                  EVA_ONNX, EVA_PREPROCESS_LOCK, EVA_PIXELS, PUBLIC_ONNX, PUBLIC_MANIFEST, DATASET_AUDIT,
                  UNLABELED_MANIFEST, *EVAL_SOURCE}
NONBLIND_DATA_LOCK_ENTRIES = {PSEUDO, TEACHER, *(
    PRACTICAL + 'data/' + name for leaf in SUPERVISED_FILE_OPTIONS for name in (leaf, leaf.removesuffix('.jsonl') + '_audit.json'))}


def require_host(root: Path) -> Path:
    allowed = Path.home() / 'Work/KannmuCulling/aesthetic-minimal'
    if socket.gethostname().casefold() != 'niulab-zero' or root.resolve(strict=True) != allowed.resolve(strict=True):
        raise ValueError('Run only in the private NiuLab-Zero minimal experiment')
    root = root.resolve(strict=True)
    if root != allowed or root.stat().st_mode & 0o077:
        raise ValueError('Use the unaliased owner-only Niu-Lab experiment')
    if Path(__file__).absolute() != root / 'practical/code/eval/integrity.py':
        raise ValueError('Run the exact private evaluation source snapshot')
    qa = root / QA
    if not qa.is_dir() or qa.resolve(strict=True) != qa or qa.stat().st_mode & 0o077:
        raise ValueError('Use the unaliased owner-only practical QA directory')
    return root


def is_sha(value):
    return isinstance(value, str) and SHA.fullmatch(value) is not None


def sha_bytes(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def sha_file(path: Path) -> str:
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def json_strict(raw: bytes):
    def object_pairs(items):
        obj = {}
        for k, v in items:
            if k in obj:
                raise ValueError('Duplicate key in JSON input')
            obj[k] = v
        return obj

    def reject(_):
        raise ValueError('Non-finite number in JSON input')

    def finite_float(value):
        x = float(value)
        if not math.isfinite(x):
            reject(value)
        return x

    return json.loads(raw.decode('utf-8-sig'), object_pairs_hook=object_pairs,
                      parse_constant=reject, parse_float=finite_float)


def lexical_path(root, key):
    if not isinstance(key, str) or not key or '\\' in key or '\x00' in key:
        raise ValueError('Malformed relative release path')
    parts = PurePosixPath(key)
    if parts.is_absolute() or parts.as_posix() != key or any(p in {'.', '..'} for p in parts.parts):
        raise ValueError('Noncanonical relative release path')
    return root.joinpath(*parts.parts)


def private_file(root, key):
    p = lexical_path(root, key)
    if not p.is_file() or p.resolve(strict=True) != p or not p.is_relative_to(root):
        raise ValueError(f'Invalid regular private file: {key}')
    return p


def stop_if_reserved(root):
    # The first/legacy protocol must never have evaluated these same cohorts either.
    legacy = ('qa/stage_b_once.json', 'qa/stage_b.json', 'qa/blind_avt_predictions.json',
              'qa/blind_commons_test_predictions.json', 'qa/blind_koniq10k_predictions.json')
    for key in (RUN_MARKER, REPORT, *legacy):
        p = lexical_path(root, key)
        if p.exists() or p.is_symlink():
            raise FileExistsError('A terminal blind attempt/report already exists; retry forbidden')


def _allowed_lock_entry(key):
    if (key in {RUN_MARKER, REPORT, RELEASE_LOCK}
            or any(part.startswith(('blind_', 'stage_b', 'historical_prediction')) for part in key.split('/'))):
        return False
    return key in REQUIRED_FILES | NONBLIND_DATA_LOCK_ENTRIES or key.startswith((
        PRACTICAL + 'artifacts/', PRACTICAL + 'baselines/', PRACTICAL + 'code/',
        PRACTICAL + 'qa/', PRACTICAL + 'web-stage/', PRACTICAL + 'preview-repo/'))


@dataclass(frozen=True)
class Frozen:
    root: Path
    lock_sha256: str
    files: dict[str, str]
    model_sha256: str
    web_fingerprint_sha256: str
    receipt: dict
    faster_decode: bool
    codec_mode: str
    browser_version: str
    lineage: dict | None = None

    def read(self, key):
        if key not in self.files:
            raise ValueError(f'File is not listed in the authorized lock: {key}')
        raw = private_file(self.root, key).read_bytes()
        if sha_bytes(raw) != self.files[key]:
            raise ValueError(f'Changed locked bytes: {key}')
        return raw


def _require_receipt(data):
    if data['blind_sha256_intersections'] != {k: 0 for k in COUNTS} or data['blind_evaluation_runs'] != 0:
        raise ValueError('Original independent SHA-only audit does not establish zero overlaps')
    receipt = data['blind_sha_only_receipt']
    if set(receipt) != set(COUNTS) or any(row['files'] != COUNTS[k] or not is_sha(row['image_membership_sha256'])
                                         for k, row in receipt.items()):
        raise ValueError('Independent receipt does not describe the original three reference memberships')
    return receipt


def _require_candidate(meta, lock, files):
    if (meta['schema'] != 'culling-practical-model/1' or meta['phase'] != 'candidate' or meta['file'] != 'kannmu_culling.onnx'
            or meta['side'] != CAND_SIDE or meta['padding_rgb'] != CAND_PAD or meta['format'] not in {'fp32', 'qdq'}
            or meta['model'] not in {'direct', 'distilled'} or type(meta['bytes']) is not int or meta['bytes'] < 1
            or meta['onnx_sha256'] != lock['model_sha256'] or meta['onnx_sha256'] != files[CANDIDATE]
            or meta['selection_sha256'] != files[SELECTION] or meta['checkpoint_file'] != 'student.pt'
            or meta['checkpoint_sha256'] != files[CHECKPOINT]):
        raise ValueError('Candidate manifest must bind the same 192 image graph and immutable checkpoint')


def _require_lineage(root, files, read_json, locked_bytes, meta, dataset, reference_receipt):
    """Use admissions, training metadata and old unlabelled source only, not references."""
    def must_pin(key):
        if key not in files:
            raise ValueError(f'Missing exact nonblind training provenance lock: {key}')
        return files[key]

    selector = lexical_path(root, TRAIN_INPUT_SELECTION)
    if selector.exists() or selector.is_symlink():
        must_pin(TRAIN_INPUT_SELECTION)
        supervised_file = read_json(TRAIN_INPUT_SELECTION)['supervised_file']
    else:
        supervised_file = 'supervised.jsonl'
    if supervised_file not in SUPERVISED_FILE_OPTIONS:
        raise ValueError('Unexpected student supervision source')

    zero = {k: 0 for k in COUNTS}

    def verify_supervision(filename):
        manifest = PRACTICAL + 'data/' + filename
        audit = PRACTICAL + 'data/' + filename.removesuffix('.jsonl') + '_audit.json'
        must_pin(audit)
        admitted = read_json(audit)
        if (admitted['schema'] != 'culling-practical-supervised-audit/1' or admitted['status'] != 'ADMITTED'
                or admitted['manifest_sha256'] != must_pin(manifest)
                or admitted['blind_intersections'] != zero or admitted['opaque_source_id_intersections'] != zero
                or admitted['blind_reference_membership'] != reference_receipt):
            raise ValueError('Supervision admission is not disjoint from unchanged reference membership')
        return admitted['manifest_sha256'], files[audit]

    supervised_sha, supervised_audit_sha = verify_supervision(supervised_file)
    if dataset['manifest_train_sha256'] != files[UNLABELED_MANIFEST]:
        raise ValueError('Original audited Pixabay-independent unlabeled source differs')
    select = read_json(SELECTION)
    mode = meta['model']
    training_path = PRACTICAL + 'artifacts/training/' + mode + '.json'
    must_pin(training_path)
    trained = read_json(training_path)
    if (select['mode'] != mode or select['variant'] != meta['format'] or select['member_sha256'] != supervised_sha
            or select['onnx_sha256'] != meta['onnx_sha256'] or trained['mode'] != mode
            or trained['checkpoint_sha256'] != meta['checkpoint_sha256'] or trained['inputs']['cohort_sha256'] != supervised_sha):
        raise ValueError('Frozen checkpoint and selected model do not derive from audited nonblind supervision')
    if mode == 'direct':
        if trained['inputs']['teacher_report_sha256'] is not None or trained['inputs']['pseudo_sha256'] is not None:
            raise ValueError('Unexpected distillation input in direct candidate')
    else:
        # Teacher fits AVT-only even if the student also uses an admitted real
        # technical-quality axis. The train loader rebinds every pseudo row to
        # the same earlier signed exact-id/file/group/SHA pool before any fitting.
        teacher_supervised_sha, teacher_audit_sha = verify_supervision('avt_supervised.jsonl')
        if (must_pin(TEACHER) != trained['inputs']['teacher_report_sha256']
                or must_pin(PSEUDO) != trained['inputs']['pseudo_sha256']):
            raise ValueError('Distillation receipts do not bind the exact trained pseudo rows')
        teacher = read_json(TEACHER)
        if (teacher['status'] != 'READY' or teacher['hashes']['pseudo_appeal_sha256'] != files[PSEUDO]
                or teacher['hashes']['admitted_unlabeled_manifest_sha256'] != files[UNLABELED_MANIFEST]
                or teacher['hashes']['supervised_manifest_sha256'] != teacher_supervised_sha
                or teacher['hashes']['avt_independent_admission_sha256'] != teacher_audit_sha
                or teacher['blind']['source_reads'] != 0 or teacher['blind']['scoring_runs'] != 0
                or teacher['blind']['admission_sha256_intersections'] != zero):
            raise ValueError('Distillation source changed or lacks its original nonblind attestation')
        # Defense in depth: rebind the pseudo row IDs and locators without
        # opening any image, target outside the admit pool, or old prediction file.
        fields = ('domain', 'group', 'path', 'sha256')
        admitted = {}
        for raw in locked_bytes(UNLABELED_MANIFEST).splitlines():
            if not raw.strip():
                continue
            row = json_strict(raw)
            if row['id'] in admitted:
                raise ValueError('Repeated original unlabeled image ID')
            admitted[row['id']] = tuple(row[k] for k in fields)
        seen = set()
        for raw in locked_bytes(PSEUDO).splitlines():
            if not raw.strip():
                continue
            row = json_strict(raw)
            ident = row['id']
            if (ident in seen or admitted.get(ident) != tuple(row[k] for k in fields)
                    or row['split'] != 'train' or row['axis'] != 'appeal'):
                raise ValueError('Pseudo-label row does not rebind to the original audited train pool')
            seen.add(ident)
        if not seen or len(seen) != teacher['pseudo']['rows']:
            raise ValueError('Incomplete selected pseudo-label pool')
    return {'mode': mode, 'student_supervised_manifest': supervised_file, 'student_supervised_sha256': supervised_sha,
            'student_supervised_audit_sha256': supervised_audit_sha, 'training_receipt_sha256': files[training_path],
            'unlabeled_calibration_pool_sha256': files[UNLABELED_MANIFEST], 'selection_sha256': files[SELECTION]}


def _require_baselines(public_meta, old_resize):
    if (public_meta['version'] != 'pixel-a3fcd260ab72' or public_meta['status'] != 'released'
            or public_meta['viewSide'] != 288 or public_meta['artifact'] != 'culling-a3fcd260ab72.onnx'
            or public_meta['bytes'] != PUBLIC_BYTES or public_meta['sha256'] != PUBLIC_SHA
            or public_meta['calibration'] != PUBLIC_CALIBRATION):
        raise ValueError('Published manifest is not the fixed originally served side-288 model')
    if (old_resize['side'] != 252 or old_resize['padding_rgb'] != [123, 117, 104]
            or old_resize['python_resampling'] != 'BILINEAR' or old_resize['canvas_quality'] != 'high'):
        raise ValueError('Previous EVA-02 tensor geometry/decoder lock differs')


def _require_stage(stage, lock, actual_files):
    artifact = stage['artifact']
    if (stage['schema'] != 'culling-practical-web/1' or stage['fingerprint_sha256'] != lock['web_fingerprint_sha256']
            or artifact['file'] != 'artifacts/kannmu_culling.onnx' or artifact['sha256'] != lock['model_sha256']
            or stage['codec_sha256'] != actual_files[CODEC]):
        raise ValueError('Actual staged preview does not bind candidate and chosen codec')
    # The Node staging manifest uses compact JSON.stringify in insertion order.
    body = {k: v for k, v in stage.items() if k != 'fingerprint_sha256'}
    encoded = json.dumps(body, separators=(',', ':'), ensure_ascii=False, allow_nan=False).encode('utf-8')
    if sha_bytes(encoded) != stage['fingerprint_sha256']:
        raise ValueError('Canonical web stage fingerprint differs')
    if (artifact['checkpoint_sha256'] != actual_files[CHECKPOINT] or artifact['audit'] != 'artifacts/model.json'
            or artifact['audit_sha256'] != actual_files[CANDIDATE_MANIFEST] or stage['codec_file'] != 'qa/codec_lock.json'
            or stage['mode'] != 'stage-a-candidate'):
        raise ValueError('Staged model metadata does not bind the checkpoint, source manifest and codec')
    minimum_assets = {f'tools/kannmu-culling/{filename}' for filename in (
        'index.html', 'zh/index.html', 'app.mjs', 'rank.mjs', 'worker.mjs', 'webmcp.mjs', 'model.mjs',
        'model.json', 'photo-ops.mjs', 'practical-preprocess.mjs', 'runtime/ort/ort.wasm.min.mjs',
        'runtime/ort/ort-wasm-simd-threaded.wasm')}
    entries = stage['files']
    if not isinstance(entries, dict) or not minimum_assets <= set(entries):
        raise ValueError('No complete served web byte inventory')
    for relative, digest in entries.items():
        # Enforce path and equality to SHA-verified bytes in the release inventory.
        expected = STAGE_FILES + relative
        if not is_sha(digest) or actual_files.get(expected) != digest:
            raise ValueError(f'Unpinned served web/codec asset: {relative}')


def _require_browser(proof, lock, artifact, fixtures_sha, codec_sha):
    if (proof['status'] != 'COMPLETE' or proof['product_ok'] is not True
            or proof['artifact']['sha256'] != artifact['sha256'] or proof['artifact']['sha256'] != lock['model_sha256']
            or proof['web_fingerprint_sha256'] != lock['web_fingerprint_sha256'] or proof['codec_sha256'] != codec_sha
            or proof['fixtures_sha256'] != fixtures_sha or proof['host'].casefold() != 'niulab-zero'
            or not isinstance(proof['browser_version'], str) or not proof['browser_version']
            or not {'--disable-gpu', '--disable-webgpu'} <= set(proof['browser_flags'])):
        raise ValueError('Real completed Chromium UI proof did not test these locked bytes')
    gates = proof['gates']
    if not {'P2', 'P3', 'L1', 'L2', 'L3'} <= set(gates):
        raise ValueError('Incomplete real browser parity, WebMCP, latency or album evidence')
    p2, p3, l1, l2, l3 = (gates[k]['measured'] for k in ('P2', 'P3', 'L1', 'L2', 'L3'))
    if (p2['n'] != 50 or len(p2['scores']) != 50 or len({r['sha256'] for r in p2['scores']}) != 50
            or not all(is_sha(r['sha256']) and all(type(r[k]) in (int, float) and math.isfinite(r[k]) and 0 <= r[k] <= 100
                                               for k in ('browser_score', 'python_score')) for r in p2['scores'])):
        raise ValueError('No complete measured photo-to-browser parity cohort')
    if (gates['P3']['status'] != 'PASS' or p3['max_absolute_score_delta'] != 0 or p3['order_agreement'] != 1
            or p3['page_file_isolation'] is not True or p3['native_cdp'] is not True
            or p3['n'] < 2 or p3['n'] != len(p3['scores'])
            or any(r['delta'] != 0 or r['ui_score'] != r['tool_score'] for r in p3['scores'])):
        raise ValueError('Strict raw score/order equality and native WebMCP isolation are required')
    for measured in (l1, l2):
        runtime = measured['runtime']
        times = measured['raw']
        if ((measured['n_prespecified'], measured['n_measured'], measured['n_failed']) != (58, 58, 0)
                or len(times) != 58 or len({t['sha256'] for t in times}) != 58
                or any(not is_sha(t['sha256']) or type(t['milliseconds']) not in (int, float) or t['milliseconds'] < 0
                       or type(t['score']) not in (int, float) or not 0 <= t['score'] <= 100 for t in times)
                or runtime['backend'] != 'wasm' or runtime['executionProviders'] != ['wasm']
                or runtime['numThreads'] != 1 or runtime['proxy'] is not False or runtime['codecSha256'] != codec_sha
                or runtime['modelSha256'] != artifact['sha256'] or runtime['requestedBackend'] != 'wasm'):
            raise ValueError('Requires 58 complete same-artifact original-file and tensor timings using unaccelerated WASM/1')
    if (l2['e2e_vs_tensor_scores_equal'] is not True
            or [(r['sha256'], r['score']) for r in l1['raw']] != [(r['sha256'], r['score']) for r in l2['raw']]):
        raise ValueError('Both timing paths must score the same original files without changing the predictions')
    if (gates['L3']['status'] != 'PASS' or (l3['n'], l3['repeated_n'], l3['csv_exported_rows'], l3['crashes']) != (1001, 1001, 1001, 0)
            or l3['nested'] is not True or l3['full_descending_sort'] is not True or l3['bounded_memory_no_observed_leak'] is not True):
        raise ValueError('Requires real nested album sorting, complete CSV and bounded repeat memory')


def load_frozen(root: Path, expected_lock_sha256: str) -> Frozen:
    """Lock integrity only. No path to a blind input is referenced here."""
    stop_if_reserved(root)
    if not is_sha(expected_lock_sha256):
        raise ValueError('Explicit preauthorized release-lock SHA-256 must be lowercase hex')
    raw_lock = private_file(root, RELEASE_LOCK).read_bytes()
    if sha_bytes(raw_lock) != expected_lock_sha256:
        raise ValueError('Release lock SHA differs from explicit preauthorized digest')
    lock = json_strict(raw_lock)
    if (lock['phase'] != 'locked-before-blind' or lock['browser_proof'] != BROWSER_PROOF
            or lock['codec_lock'] != CODEC or lock['web_stage'] != STAGE
            or not is_sha(lock['model_sha256']) or not is_sha(lock['web_fingerprint_sha256'])):
        raise ValueError('Invalid pre-blind release-lock contract')
    fixture_path = lock.get('browser_fixtures', BROWSER_FIXTURES)
    if not isinstance(fixture_path, str) or not fixture_path.startswith(QA) or fixture_path == BROWSER_PROOF:
        raise ValueError('Invalid original nonblind browser fixture pointer')
    files = lock['files']
    if not isinstance(files, dict) or not (REQUIRED_FILES | {fixture_path}) <= set(files):
        raise ValueError('Missing checkpoint, model, proof, baseline, source, codec or audit in lock')
    for key, expected in files.items():
        if not _allowed_lock_entry(key) or not is_sha(expected):
            raise ValueError('Unrecognized release-lock entry')
    for key, pinned in {EVA_ONNX: EVA_SHA, EVA_PREPROCESS_LOCK: EVA_RESIZE_SHA,
                        PUBLIC_ONNX: PUBLIC_SHA, DATASET_AUDIT: AUDIT_SHA}.items():
        if files[key] != pinned:
            raise ValueError(f'Original artifact or dataset receipt differs: {key}')
    for key, digest in files.items():
        if sha_file(private_file(root, key)) != digest:
            raise ValueError(f'Changed release-lock member: {key}')

    def locked_bytes(key):
        raw = private_file(root, key).read_bytes()
        if sha_bytes(raw) != files[key]:
            raise ValueError(f'Changed release member while checking: {key}')
        return raw

    def read_json(key):
        return json_strict(locked_bytes(key))

    if private_file(root, PUBLIC_ONNX).stat().st_size != PUBLIC_BYTES:
        raise ValueError('Public baseline length mismatch')
    dataset = read_json(DATASET_AUDIT)
    receipt = _require_receipt(dataset)
    manifest = read_json(CANDIDATE_MANIFEST)
    _require_candidate(manifest, lock, files)
    lineage = _require_lineage(root, files, read_json, locked_bytes, manifest, dataset, receipt)
    _require_baselines(read_json(PUBLIC_MANIFEST), read_json(EVA_PREPROCESS_LOCK))
    stage = read_json(STAGE)
    _require_stage(stage, lock, files)
    model_bytes = private_file(root, CANDIDATE).stat().st_size
    if stage['artifact']['bytes'] != model_bytes or manifest['bytes'] != model_bytes:
        raise ValueError('The source and serving manifests disagree with exact candidate size')
    codec = read_json(CODEC)
    mode = codec['mode']
    faster = codec['python_reference']['faster_decode']
    if (codec['side'] != CAND_SIDE or codec['padding_rgb'] != CAND_PAD
            or mode not in {'wasm-dct', 'native-full', 'native-webcodecs', 'native-hints'} or type(faster) is not bool):
        raise ValueError('Locked preprocessing must describe the real chosen codec and Python reference')
    staged_browser_model = read_json(STAGE_FILES + 'tools/kannmu-culling/model.json')
    if (staged_browser_model['schema'] != 'culling-practical-browser/1' or staged_browser_model['backend'] != 'wasm'
            or staged_browser_model['sha256'] != lock['model_sha256'] or staged_browser_model['mode'] != mode
            or staged_browser_model['side'] != CAND_SIDE or staged_browser_model['padding_rgb'] != CAND_PAD
            or staged_browser_model['codec_sha256'] != files[CODEC] or staged_browser_model['bytes'] != model_bytes):
        raise ValueError('The actually served browser model manifest changed model, codec or provider')
    browser = read_json(BROWSER_PROOF)
    _require_browser(browser, lock, stage['artifact'], files[fixture_path], files[CODEC])
    # No metric threshold from the earlier EMA attempt is a pass/fail criterion now.
    stop_if_reserved(root)
    return Frozen(root, expected_lock_sha256, files, lock['model_sha256'], lock['web_fingerprint_sha256'], receipt,
                  faster, mode, browser['browser_version'], lineage)
