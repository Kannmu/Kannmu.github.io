#!/usr/bin/env python3
"""Run independent phase A or sealed phase B; refresh the private 18-gate report."""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import os
import re
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).parent.parent / 'model'))
from contract import require_niu, put_json, sha256, utc  # noqa: E402

A = ['M1', 'M2', 'M3', 'M4', 'S1', 'S2', 'S3', 'Q1', 'P1', 'P2', 'P3', 'L1', 'L2', 'L3']
B = ['E1', 'E2', 'E3', 'Q2']
ORDER = ('M1 M2 M3 M4 E1 E2 E3 S1 S2 S3 Q1 Q2 P1 P2 P3 L1 L2 L3').split()
LIMITS = {
    'M1': '≤ 8,000,000 B', 'M2': '≤ 6,000,000 参数', 'M3': '唯一 uint8[N,252,252,3] → float32[N]，无辅助头',
    'M4': '24,997 唯一正例；首层相对 L2 ≥ 0.01', 'E1': '175 张；Spearman ≥ 0.350', 'E2': '69 张；ROC-AUC ≥ 0.855',
    'E3': 'KonIQ-10k MOS Spearman ≥ 0.550', 'S1': '300 张；MAE ≤ 3.0、Spearman ≥ 0.920',
    'S2': '300 张；MAE ≤ 2.0、Spearman ≥ 0.960', 'S3': '300 张；MAE ≤ 1.5、Spearman ≥ 0.980',
    'Q1': '300 张；σ 1.8 px；降分比例 ≥ 85.0%、平均降幅 ≥ 4.0', 'Q2': '244 张；std ≥ 10.0、IQR ≥ 12.0、饱和 < 10.0%',
    'P1': '200 张；Spearman ≥ 0.992、最大分差 ≤ 2.0', 'P2': '50 张；Spearman ≥ 0.990、最大分差 ≤ 2.5',
    'P3': '原生 WebMCP 分差 = 0、排序 100%、页面选中文件隔离',
    'L1': '58 张；p50 ≤ 160 ms、p95 ≤ 240 ms、Max ≤ 300 ms', 'L2': '58 张；p50 ≤ 120 ms、p95 ≤ 170 ms',
    'L3': '1001 张含子目录、无崩溃及内存泄漏、完整降序并导出 CSV',
}
BASE = '61f90b6bb2052d957c3bd67e59c618ecb21d8d90'


def load(root, p):
    f = root / p
    return json.loads(f.read_text(encoding='UTF-8-sig')) if f.is_file() else None


def digest(root, p):
    f = root / p
    return sha256(f) if f.is_file() else None


def summary_row(gate, result):
    m = result['measured']
    if not m:
        return result.get('error', result.get('reason', '—')).replace('|', '/').replace('\n', ' ')

    def num(value, fmt='.4g'):
        return 'NA' if value is None else format(value, fmt)

    if gate in ('L1', 'L2'):
        t = m['milliseconds']
        if not t:
            return f'{m["n_measured"]}/58，无有效计时'
        return f'{m["n_measured"]}/58；p50 / p95 / max：{num(t["median"])} / {num(t["p95"])} / {num(t["max"])} ms'
    if gate == 'L3':
        return (f'{m["n"]} 张；CSV {m["csv_exported_rows"]} 行；崩溃 {m["crashes"]}；'
                f'清空后重复批次的 renderer PSS 差 {m["renderer_pss_growth_after_repeat_bytes"]:,} B；'
                f'批次 {m["first_batch_ms"]/1000:.2f} / {m["repeated_batch_ms"]/1000:.2f} s')
    if gate in ('S1', 'S2', 'S3'):
        return f'MAE {num(m["mae"])}；Spearman {num(m["spearman"], ".5f")}'
    if gate in ('P1', 'P2'):
        return f'Spearman {num(m["spearman"], ".5f")}；最大分差 {num(m.get("max_abs_delta", m.get("max_absolute_score_delta")))}'
    if gate == 'P3':
        return f'最大分差 {num(m["max_absolute_score_delta"])}；排序 {m["order_agreement"]:.0%}；隔离 {m["page_file_isolation"]}'
    if gate == 'Q1':
        return f'严格降分 {m["strict_drop_fraction"]:.1%}；平均降幅 {num(m["mean_drop"])}'
    if gate == 'Q2':
        return f'std {num(m["std"])}；IQR {num(m["iqr"])}；饱和 {m["saturated_fraction"]:.1%}'
    if gate == 'M4':
        return f'{m["actual_unique_unsplash_inputs"]:,} 个官方 ID；L2 {num(m["patch_relative_l2_change"], ".6f")}'
    if gate in ('M1', 'M2'):
        return f'{next(iter(m.values())):,}'
    if gate == 'M3':
        return f'{m["input_count"]} 入 / {m["output_count"]} 出；匹配 {m["signature_matches"]}'
    if gate in ('E1', 'E3'):
        return f'{m["n"]:,} 张；Spearman {num(m["spearman"], ".5f")}'
    if gate == 'E2':
        return f'{m["n"]} 张；ROC-AUC {num(m["roc_auc"], ".5f")}'
    return '—'


def apply_strict_reference(root, gates, artifact):
    audit = load(root, 'qa/fp32_reference_audit.json')
    if (not audit or not artifact or audit['candidate_sha256'] != artifact['int8']['sha256']
            or audit['ema_sha256'] != artifact['ema_sha256']
            or audit['old_p1_pairs_sha256'] != digest(root, 'qa/P1_pairs.json')
            or audit['old_p2_fixtures_sha256'] != digest(root, 'qa/browser_fixtures.json')):
        return None
    summary = {}
    for key in ('P1', 'P2'):
        old = gates[key]
        if old['pass'] is None or old['measured'] is None:
            raise ValueError('Strict FP32 can only recheck actually measured INT8 scores')
        rows = audit['reference_check'][key]
        checked = rows['same_threshold_ieee_result']
        minimum, maximum = (.992, 2.) if key == 'P1' else (.990, 2.5)
        passed = checked['spearman'] is not None and checked['spearman'] >= minimum and checked['max_abs_delta'] <= maximum
        if checked['n'] != (200 if key == 'P1' else 50) or passed != rows['same_threshold_pass']:
            raise ValueError('Invalid strict reference audit receipts')
        measured = old['measured'] | checked | {'reference_precision': 'IEEE FP32 (cuDNN Conv and cuBLAS matmul TF32 disabled)'}
        if key == 'P2':
            ieee = {r['sha256']: r['score'] for r in rows['ieee_values']}
            new = [r | {'python_score': ieee[r['sha256']], 'score_delta': r['browser_score'] - ieee[r['sha256']]}
                   for r in old['measured']['scores']]
            measured.update(scores=new, max_absolute_score_delta=checked['max_abs_delta'], absolute_delta_distribution={
                'n': 50, 'min': min(abs(r['score_delta']) for r in new), 'median': checked['p50_p90_p95_p99_abs_delta'][0],
                'p95': checked['p50_p90_p95_p99_abs_delta'][2], 'max': checked['max_abs_delta'], 'mean': checked['mae'],
            })
        gates[key] = old | {'status': 'PASS' if passed else 'FAIL', 'pass': passed, 'measured': measured}
        summary[key] = {'previous_tf32_permitted_max_reference_error': rows['recorded_vs_ieee_abs_max'],
                        'status_unchanged': old['pass'] == passed}
    return {'path': 'qa/fp32_reference_audit.json', 'sha256': digest(root, 'qa/fp32_reference_audit.json'), 'summary': summary}


def refresh(root, closure_error=None):
    artifact = load(root, 'artifacts/export_audit.json')
    train = load(root, 'artifacts/train_summary.json')
    data = load(root, 'manifests/dataset_audit.json')
    proof_resize = load(root, 'preflight/resize_parity_lock.json')
    proof_graph = load(root, 'preflight/export_probe/export_audit.json')
    py = load(root, 'qa/stage_a_python.json')
    web = load(root, 'qa/stage_a_browser.json')
    blind = load(root, 'qa/stage_b.json')
    stage = load(root, 'web-stage/stage.json')
    locked = load(root, 'qa/release_lock.json')
    once = load(root, 'qa/stage_b_once.json')
    gates = {k: {'status': 'NOT_RUN', 'pass': None, 'measured': None, 'threshold': LIMITS[k]} for k in ORDER}
    active_sha = artifact['int8']['sha256'] if artifact and not artifact['probe_only'] else None
    if active_sha:
        if py and py.get('int8_sha256') == active_sha:
            gates.update({k: py['gates'][k] for k in A if k in py['gates']})
        if web and stage and web.get('artifact', {}).get('sha256') == active_sha and web.get('web_fingerprint_sha256') == stage.get('fingerprint_sha256'):
            gates.update({k: web['gates'][k] for k in A if k in web['gates']})
        if blind and once and locked and blind.get('int8_sha256') == active_sha and blind.get('lock_sha256') == digest(root, 'qa/release_lock.json'):
            gates.update({k: blind['gates'][k] for k in B if k in blind['gates']})
    reference_audit = apply_strict_reference(root, gates, artifact) if active_sha else None
    passes = sum(g['pass'] is True for g in gates.values())
    fails = [k for k, g in gates.items() if g['pass'] is False]
    nonblind = sum(gates[k]['pass'] is True for k in A)
    status = ('PASS_RELEASE' if passes == 18 else 'BLIND_FINISHED_NOT_QUALIFIED' if blind else
              'STAGE_A_FAILED' if fails else 'STAGE_A_PASSED' if nonblind == 14 else
              'INCOMPLETE')
    if closure_error and status in {'INCOMPLETE', 'STAGE_A_PASSED'}:
        status = 'BLIND_FINISHED_NOT_QUALIFIED' if once else 'EXECUTION_ERROR'
    probe_resize = None if not proof_resize else {k: proof_resize[k] for k in ('python_resampling', 'canvas_quality', 'side', 'padding_rgb',
                                                                                 'mean_absolute_pixel_error', 'timings')}
    acquisition = root / 'logs/coco_acquisition.log'
    ledger_match = re.findall(r'COCO ZIP (?:resume: )?(\d+)/(\d+) chunks', acquisition.read_text() if acquisition.is_file() else '')
    release_info = load(root, 'qa/local_commit.json')
    commit = release_info['commit'] if passes == 18 and release_info else None
    result = {
        'task': 'kannmu-culling-aesthetic-minimal', 'status': status, 'passed': passes == 18,
        'stage_a_pass_count': nonblind, 'failure_ids': fails, 'formal_gates_passed': passes,
        'formal_gates_not_run': sum(g['status'] == 'NOT_RUN' for g in gates.values()),
        'execution_error': closure_error, 'blind_attempt_allocated': bool(once), 'blind_completion': blind.get('status') if blind else None,
        'recorded_utc': utc(), 'host': 'NiuLab-Zero', 'git': {'branch': 'task/culling-aesthetic-minimal', 'source_base_commit': BASE,
                                                            'release_commit': commit, 'pushed': False, 'published': False},
        'dataset_audit': data, 'coco_ranges_at_last_logged_checkpoint': list(map(int, ledger_match[-1])) if ledger_match else None,
        'pointers_and_retry': {'retry_basis': load(root, 'qa/attempts/a1_retry_basis.json'),
                               'failure_diagnosis': load(root, 'qa/failure_attribution.json'), 'strict_fp32_reference_audit': reference_audit,
                               'p2_same_tensor_diagnostic': ({'path': 'qa/p2_tensor_attribution.json',
                                    'sha256': digest(root, 'qa/p2_tensor_attribution.json')} if (root / 'qa/p2_tensor_attribution.json').is_file() else None)},
        'training_summary': train, 'release_lock_sha256': digest(root, 'qa/release_lock.json'),
        'resize': probe_resize, 'resize_lock_sha256': digest(root, 'preflight/resize_parity_lock.json'),
        'preflight_export': proof_graph, 'export': artifact,
        'stage_a_sample_logs': {k: {'path': f'qa/{k}_pairs.json', 'sha256': digest(root, f'qa/{k}_pairs.json')}
                                for k in ('S1', 'S2', 'S3', 'Q1', 'P1')
                                if gates[k]['pass'] is not None and (root / f'qa/{k}_pairs.json').is_file()},
        'sha256': {name: digest(root, path) for name, path in {
            'eligible_unsplash_manifest': 'preflight/unsplash_eligible.jsonl', 'train_manifest': 'manifests/manifest_train.jsonl',
            'dataset_audit': 'manifests/dataset_audit.json', 'final_ema': 'artifacts/model_final_ema.pt',
            'fp32_onnx': 'artifacts/kannmu_culling_fp32.onnx', 'int8_onnx': 'artifacts/kannmu_culling_int8.onnx',
            'web_stage': 'web-stage/stage.json', 'stage_a_python': 'qa/stage_a_python.json',
            'stage_a_browser': 'qa/stage_a_browser.json', 'stage_b': 'qa/stage_b.json',
        }.items()},
        'gates': gates,
    }
    put_json(root / 'verification_report.json', result)
    notice = [f'# Kannmu Culling 极简方案：{status}', '',
              f'**正式通过 {passes}/18（阶段 A {nonblind}/14）。** 未执行 {result["formal_gates_not_run"]} 项；一次性盲测启动：{"是" if once else "否"}。',
              f'隔离分支 `task/culling-aesthetic-minimal`，基线 `{BASE}`；交付 commit：{f"`{commit}`" if commit else "无"}。未推送，未触碰公开站点与权重。', '']
    if closure_error:
        notice += [f'执行错误：{closure_error}', '']
    if proof_graph:
        pad = proof_graph['padding']['int8']
        notice += [f'修订填充预检：`{pad["nearest_uint8"]}` 是最近 uint8；标准化 `{pad["onnx_z"]}`；'
                   f'ONNX/PyTorch 最大差 `{pad["onnx_vs_fp32_max_abs"]:.3g}`，ONNX/解析式 `{pad["onnx_vs_analytic_max_abs"]:.3g}`。'
                   '预训练诊断不计入正式门禁。', '']
    if probe_resize:
        err = probe_resize['mean_absolute_pixel_error']
        timing = probe_resize['timings']['chromium_by_quality'][probe_resize['canvas_quality']]['all']
        notice += [f'唯一缩放锁：Pillow `{probe_resize["python_resampling"]}` + Chromium Canvas `{probe_resize["canvas_quality"]}`，'
                   f'整帧等比 252、居中填充。下采样等权 MAE `{err["downsample"]:.4f}` RGB 字节，Unsplash 样图 `{err["unsplash"]:.4f}`；'
                   f'探针预处理 p50/P95/max `{timing["median_ms"]:.2f}/{timing["p95_ms"]:.2f}/{timing["max_ms"]:.2f}` ms（不含模型，不是 L1）。'
                   '详见 [原生缩放锁](<preflight/resize_parity_lock.json>)。', '']
    if data:
        notice += [f'已准入 {data["unique_train_ids"]:,} 条，COCO 五桶实际 `{data["coco"]["selected"]}`，完整训练集与盲测的 '
                   f'SHA-256 交集 `{data["blind_sha256_intersections"]}`。见 [数据审计](<manifests/dataset_audit.json>)。', '']
    if ledger_match and not data:
        done, total = ledger_match[-1]
        notice += [f'COCO 下载最后记录 `{done}/{total}` 个分块，正式训练准入尚未完成。', '']
    if active_sha:
        notice += [f'候选 INT8 SHA-256 `{active_sha}`；第 8 轮 EMA SHA-256 `{artifact["ema_sha256"]}`。', '']
    retry = result['pointers_and_retry']['retry_basis']
    if retry:
        notice += [f'首次阶段 A 未通过：`{retry["first_failed_gates"]}`。复跑只将 patch 投影基础学习率乘以 3，'
                   'Transformer 的 48 个权重矩阵使用逐通道动态 QUInt8；不改门禁、语料、尺寸、主干或轮数。'
                   '见 [首次正式验收](<qa/attempts/phase-a-first/VERIFICATION.md>)。', '']
    diagnosis = result['pointers_and_retry']['failure_diagnosis']
    if diagnosis:
        notice += ['故障归因、样本分组和延迟拆分见 [定量归因](<qa/failure_attribution.json>)。']
        findings = diagnosis['findings']
        if 'S1' in findings and gates['S1']['pass'] is False:
            row = findings['S1']['examples'][0]
            notice += [f'- S1：最大分差 `{abs(row["delta"]):.2f}`；该样本严格 4:3 中心裁切后保留 `{row["retained_area_fraction"]:.0%}` 面积。']
        if 'Q1' in findings and gates['Q1']['pass'] is False:
            blur = findings['Q1']
            notice += [f'- Q1：按原图长边换算，σ 在输入视图中的中位约 `{blur["resized_sigma_px_by_geometry_p50_p95_max"][0]:.4f}` px；'
                       f'实测输入 RGB 误差的逐图中位 `{blur["pixel_mae_p50_p95_max"][0]:.4f}` 字节。']
        if 'L1' in findings and gates['L1']['pass'] is False:
            large = findings['L1']['slowest_originals'][0]
            notice += [f'- L1：最大 `{large["mp"]:.2f}` MP 的计时原图耗时 `{large["e2e_ms"]:.1f}` ms；'
                       f'同图纯推理 `{large["model_ms"]:.1f}` ms，配对估算的非模型开销 `{large["approx_other_ms"]:.1f}` ms，原图未跳过。']
        notice += ['']
    if reference_audit:
        unchanged = all(x['status_unchanged'] for x in reference_audit['summary'].values())
        notice += ['P1/P2 用同一批已实测 INT8 输出，与关闭 cuDNN/MatMul TF32 的严格 IEEE FP32 参考重新比较；'
                   f'保留原始记录，门禁结论{"不变" if unchanged else "已按严格参考重算"}。见 [FP32 参考审计](<qa/fp32_reference_audit.json>)。', '']
    if result['pointers_and_retry']['p2_same_tensor_diagnostic']:
        fractions = load(root, 'qa/p2_tensor_attribution.json')['p50_p95_max_abs']
        notice += ['50 张 P2 原图的预处理、量化和运行时拆分见 [同张量诊断](<qa/p2_tensor_attribution.json>)。'
                   f'固定浏览器模型只换输入张量时最大改变 `{fractions["same_browser_native_preprocessing_delta"][2]:.2f}` 分；'
                   f'固定张量只换 INT8 运行时时最大改变 `{fractions["same_tensor_runtime_delta"][2]:.2f}` 分。此诊断不改变正式 P2 结果。', '']
    notice += ['| 门禁 | 状态 | 固定阈值 | 实测 |', '|---|---|---|---|']
    notice += [f'| {k} | {gates[k]["status"]} | {LIMITS[k]} | {summary_row(k, gates[k])} |' for k in ORDER]
    notice += ['', '逐项实测、错误分布、性能分位数和 SHA-256 见 [verification_report.json](<verification_report.json>)。']
    if stage and stage.get('mode') == 'stage-a-candidate':
        notice += ['', '## Niu-Lab 私有预览', '', '```sh', 'R="$HOME/Work/KannmuCulling/aesthetic-minimal"',
                   '"$HOME/.nvm/versions/node/v22.22.0/bin/node" "$R/preview-repo/scripts/tools/kannmu-culling/minimal/web/preview.mjs" --run-root "$R" --port 7419',
                   '```', '只在 `127.0.0.1:7419` 服务。未通过全部门禁的模型不发布。']
    else:
        notice += ['', '正式候选私有预览尚未完成；诊断原型不作交付。']
    target = root / 'VERIFICATION.md'
    temp = target.with_suffix('.tmp')
    temp.write_text('\n'.join(notice) + '\n', encoding='UTF-8')
    temp.replace(target)
    return result


def call(command, env=None):
    subprocess.run(command, env=env, check=True)


def run_phase_a(root, *, browser_only=False):
    source = Path(__file__).resolve().parent
    py = [sys.executable, '-B', str(source / 'stage_a.py'), str(root)]
    if not browser_only:
        call(py)
    call(py + ['--browser-fixtures'])
    repo = root / 'preview-repo'
    web = repo / 'scripts/tools/kannmu-culling/minimal/web'
    tools = root.parent / 'aesthetic-end2end/browser-tools'
    chrome = tools / 'chromium/chrome-linux64/chrome'
    node = Path.home() / '.nvm/versions/node/v22.22.0/bin/node'
    call([node, web / 'stage.mjs', '--repo', repo, '--run-root', root, '--base', root / 'preview-base',
          '--gpu-runtime', tools / 'node_modules/onnxruntime-web/dist'])
    env = os.environ | {'PLAYWRIGHT_ROOT': str(tools / 'node_modules/playwright'), 'CHROME_PATH': str(chrome)}
    args = [node, web / 'chromium.mjs', '--run-root', root, '--fixtures', root / 'qa/browser_fixtures.json',
            '--out', root / 'qa/stage_a_browser.json']
    completed = subprocess.run(args, env=env, check=False)
    if completed.returncode:
        measured = load(root, 'qa/stage_a_browser.json')
        if (completed.returncode != 1 or not measured or measured['status'] != 'FAIL'
                or set(measured['gates']) != {'P2', 'P3', 'L1', 'L2', 'L3'}
                or any(g['status'] not in {'PASS', 'FAIL'} for g in measured['gates'].values())):
            completed.check_returncode()


def main():
    cmd = argparse.ArgumentParser(description=__doc__)
    cmd.add_argument('private_experiment', type=Path)
    cmd.add_argument('phase', choices=('A', 'browser', 'B', 'report'))
    args = cmd.parse_args()
    os.umask(0o077)
    root = require_niu(args.private_experiment)
    try:
        if args.phase in ('A', 'browser'):
            if (root / 'qa/stage_b_once.json').exists():
                raise ValueError('Stage A tuning or retry after blind open is forbidden')
            run_phase_a(root, browser_only=args.phase == 'browser')
        elif args.phase == 'B':
            ready = refresh(root)
            if ready['stage_a_pass_count'] != 14 or ready['blind_attempt_allocated']:
                raise ValueError('Require 14/14 Phase A and unused single blind run')
            evaluator = Path(__file__).resolve().with_name('stage_b.py')
            for action in ('seal', 'evaluate'):
                call([sys.executable, '-B', evaluator, root, action])
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        refresh(root, str(error))
        raise
    report = refresh(root)
    print(json.dumps({k: report[k] for k in ('status', 'formal_gates_passed', 'stage_a_pass_count', 'failure_ids')},
                     ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
