#!/usr/bin/env python3
"""Write the concise private product report without changing any evaluation records."""
from __future__ import annotations

import argparse
from pathlib import Path
import os
import sys

sys.path.insert(0,str(Path(__file__).parent.parent/'model'))
from common import load, require_root, save_json, sha, utc  # noqa: E402


def fetch(root, path):
    p = root/path
    return load(p) if p.is_file() else None


def latest(root, code_commit=None):
    candidate = fetch(root,'artifacts/model.json')
    selected = fetch(root,'artifacts/selection.json')
    product = fetch(root,'qa/browser.json')
    independent = fetch(root,'qa/stage_b.json')
    original = load(root.parent/'verification_report.json')
    raw_data = fetch(root,'data/supervised_audit.json')
    codec = fetch(root,'qa/codec_lock.json')
    if not candidate or not selected:
        raise ValueError('The actual selected candidate and its nonblind comparison are required')
    if (sha(root/'artifacts/kannmu_culling.onnx') != candidate['onnx_sha256']
            or sha(root/'artifacts/student.pt') != candidate['checkpoint_sha256']
            or sha(root/'artifacts/selection.json') != candidate['selection_sha256']):
        raise ValueError('Practical artifacts differ from actual selected graph')
    if product and product['artifact']['sha256'] != candidate['onnx_sha256']:
        raise ValueError('Browser evidence is for a different model')
    if independent:
        lock = fetch(root,'qa/release_lock.json')
        if (not lock or independent['model_sha256'] != candidate['onnx_sha256']
                or independent['release_lock_sha256'] != sha(root/'qa/release_lock.json')
                or independent['attempt_marker_sha256'] != sha(root/'qa/stage_b_once.json')
                or not product or independent['web_fingerprint_sha256'] != product['web_fingerprint_sha256']):
            raise ValueError('Blind evaluation is not the unique outcome for these locked product bytes')
    state = 'VALIDATED_PRIVATE' if independent and independent['status']=='COMPLETE_ONCE' and product and product['product_ok'] else 'PRIVATE_NOT_FULLY_VALIDATED'
    data = {'schema':'culling-practical-delivery/1','status':state,'written_utc':utc(),
       'scope':'NiuLab-Zero private research only','git':{'branch':'task/culling-aesthetic-minimal','local_commit':code_commit,
         'public_deployed':False,'pushed':False},'candidate':candidate, 'selection':selected,'admitted_supervision':raw_data,
       'teacher_digest':sha(root/'data/teacher_report.json') if (root/'data/teacher_report.json').is_file() else None,
       'codec':codec,'browser':product,'same_images_public_browser':fetch(root,'qa/public_browser_reference.json'),
       'blind_run':independent,'real_blur_development':fetch(root,'qa/development_quality.json'),
       'legacy_verification_sha256':sha(root.parent/'verification_report.json'),
       'legacy_reports_original_requirements_not_reclassified':True,
       'evidence_sha256':{k:sha(root/k) for k in ('qa/codec_lock.json','qa/browser.json','qa/public_browser_reference.json','qa/release_lock.json','qa/stage_b_once.json','qa/stage_b.json','web-stage/stage.json') if (root/k).is_file()}}
    save_json(root/'verification_report.json',data)
    models = selected['candidates']
    ctx = models[selected['mode']]
    score = ctx['comparison'][selected['variant']]['stats']
    doc = ['# Kannmu Culling：私有选片验证','',f'**{state}**。原 18 项硬指标已按新要求解除；原报告保持不变。',
           '适用场景：快速浏览批量候选照片，不替代技术画质检查或人对连拍的最终判断。照片留在浏览器；只在 Niu-Lab 私有目录运行；未更新或推送公网。','',
           '## 模型和数据','',
           f'- 私有候选：192×192 全帧 MobileNetV4-small，`{selected["mode"]}` / `{selected["variant"]}`，'
           f'{candidate["parameters"]:,} 参数，ONNX {candidate["bytes"]:,} B；0–100 评分只表示本模型的排序，不是淘汰决定。',
           '- 美学：AVT 500px/AADB 的独立组开发划分（254 拟合、79 开发）。合成训练对仅监督附加的技术轴；CERTH 是发布者的真实清晰/天然模糊分类，不是美学 MOS。',
           '- 蒸馏候选使用了以真人评分拟合的 SigLIP 教师，以及 8,000 张来自已校验语料的软标签。外部基准的标签没有用于拟合、模型选择、校准或部署前更新。',
           f'- 候选 ONNX SHA-256 `{candidate["onnx_sha256"]}`；源 checkpoint `{candidate["checkpoint_sha256"]}`。','',
           '| 非盲测 AVT / 同域等权 | Spearman | 强偏好对一致率 |','|---|---:|---:|']
    for key in ('direct','distilled'):
        val=models[key]['comparison'][models[key]['edition']]['stats']
        doc.append(f'| {key} | {val["macro_spearman"]:.4f} | {val["macro_strong_pair"]:.1%} |')
    for key, val in selected['private_baselines'].items():
        doc.append(f'| {key} | {val["macro_spearman"]:.4f} | {val["macro_strong_pair"]:.1%} |')
    doc += ['',f'选定候选开发结果 **{score["macro_spearman"]:.4f}**。候选和 epoch 选择基于此处，不把它当作盲测。']
    quant = ctx['comparison']['qdq']
    if selected['variant'] == 'fp32':
        doc += [f'不部署静态 INT8：同图 QDQ 对 FP32 的 Spearman 为 {quant["vs_onnx_fp32_rank"]:.4f}，'
                f'开发人评相关下降 {quant["macro_rho_loss"]:.4f}。因此采用 {candidate["bytes"]:,} B 的 FP32，文件比旧候选和公开模型更大。']
    blur = data['real_blur_development']
    if blur and blur['model_sha256'] == candidate['onnx_sha256']:
        doc += [f'170 张 CERTH 天然模糊/清晰开发图，**部署分数** AUC {blur["deployment_score_roc_auc"]:.4f}。'
                '这是实际摄影的二元技术诊断，不代表 MOS 或真正同场景连拍取舍。']
    doc += ['', '## 同一批原图：Chromium CPU/WASM','']
    if product and product.get('gates',{}).get('L1',{}).get('measured') is not None:
        g=product['gates']; l1=g['L1']['measured']['milliseconds']; l2=g['L2']['measured']['milliseconds']
        old1=original['gates']['L1']['measured']['milliseconds']; old2=original['gates']['L2']['measured']['milliseconds']
        def line(label,x): return '| '+label+' | '+' / '.join(f'{x[k]:.2f}' for k in ('median','p95','max'))+' |'
        doc += ['| 路径 | 中位 / P95 / 最大（毫秒） |','|---|---:|',line('前一轮 EVA02 端到端',old1),line('实用候选端到端',l1),
                line('前一轮 EVA02 纯模型',old2),line('实用候选纯模型',l2),'',
                f'58 张原始 JPEG 都计时（3 张独立预热）。全程 CPU/WASM 一线程、禁用 GPU；中位端到端减少 {1-l1["median"]/old1["median"]:.1%}。'
                f'本机冷初始化 {g["L1"]["measured"]["cold_init_ms"]:.1f} ms，不含耗时最久的大图；未测外网下载。',
                f'P2 50 张原图 Python→Chromium Spearman {g["P2"]["measured"]["spearman"]:.5f}，最大分差 {g["P2"]["measured"]["max_absolute_score_delta"]:.3f}；不是字节相同的预处理。']
        if g['P3'].get('measured') and g['L3'].get('measured'):
            a=g['P3']['measured']; b=g['L3']['measured']
            doc += [f'原生 WebMCP/UI 同一批 {a["n"]} 图分差 {a["max_absolute_score_delta"]}，顺序一致 {a["order_agreement"]:.0%}，文件隔离 {a["page_file_isolation"]}。',
                    f'嵌套 1,001 张批次用时 {b["first_batch_ms"]/1000:.2f} / {b["repeated_batch_ms"]/1000:.2f} s；CSV {b["csv_exported_rows"]} 行，'
                    f'崩溃 {b["crashes"]}，重复清空测试未观察到泄漏：{b["bounded_memory_no_observed_leak"]}。']
    else:
        doc += ['正式 Chromium 结果尚未完整。不能把解码探针当成端到端测试。']
    public_ref = data['same_images_public_browser']
    if public_ref and public_ref['candidate_model_sha256'] == candidate['onnx_sha256']:
        common = public_ref['common_scored_variants_ms']
        doc += [f'同一批原图的公开版浏览器对照只成功评分 {public_ref["public_scored"]}/{public_ref["total_originals"]} 张，'
                f'一张因旧版尺寸上限被拒绝；两者共同的公开版端到端中位/P95/最大为 '
                f'{common["public"]["median"]:.1f}/{common["public"]["p95"]:.1f}/{common["public"]["max"]:.1f} ms，'
                f'实用候选为 {common["practical"]["median"]:.1f}/{common["practical"]["p95"]:.1f}/{common["practical"]["max"]:.1f} ms。']
    doc += ['', '## 固定三套图的一次性独立评价','']
    if independent and independent.get('status')=='COMPLETE_ONCE':
        md = independent['metrics']
        doc += ['| 指标 | 实用候选 | EVA02 | 当前公开版本 | 相对公开差值的配对 95% CI |', '|---|---:|---:|---:|---:|']
        for gate,key,name in (('E1','spearman','AVT 175 人评 Spearman'),('E1','strong_pair_agreement','AVT 强偏好对一致率'),
                              ('E2','roc_auc','Commons 69 ROC-AUC'),('E3','spearman','KonIQ-10k 技术 MOS Spearman')):
            m=md[gate]['metrics'][key]; values=[m['models'][k]['estimate'] for k in ('candidate','eva02','published')]
            ci=m['paired_candidate_minus_reference']['published']['ci95_percentile']
            fmt = lambda x: f'{x:.4f}' if x is not None else '—'
            doc.append(f'| {name} | '+ ' | '.join(map(fmt,values))+' | '+('/'.join(map(fmt,ci)) if ci else '—')+' |')
        av = md['E1']['metrics']['spearman']['paired_candidate_minus_reference']
        comparison = av['eva02']; prod = av['published']
        doc += ['']
        if prod['ci95_percentile'][0] > 0:
            doc += [f'AVT 相对公开版的提升是 {prod["estimate"]:+.3f}；配对区间未跨 0。']
        if comparison['ci95_percentile'][0] <= 0 <= comparison['ci95_percentile'][1]:
            doc += [f'相对 EVA02 的 AVT 点估计差 {comparison["estimate"]:+.3f}，配对 95% CI '
                    f'[{comparison["ci95_percentile"][0]:+.3f},{comparison["ci95_percentile"][1]:+.3f}]；没有证据说更准。']
        doc += ['技术画质是明显短板。本候选不作为旧公开模型的画质替代，也不自动丢弃任何原图。']
        q = md['Q2']['models']['candidate']
        doc += ['',f'AVT + Commons 共 244 张：分数标准差 {q["score_std_population"]:.2f}，IQR {q["score_iqr"]:.2f}，饱和 {q["saturated_fraction"]:.1%}。',
                'AVT 是同一评分研究中的新照片源，不是独立人评研究的复现。Commons 是编辑二元代理，KonIQ 是技术画质；旧公开模型在过去接触过一部分 KonIQ。没有真实连拍选片真值。']
    else:
        doc += [f'一次性评价：{independent["status"] if independent else "NOT_RUN"}；未取得独立结果，不作结论。']
    doc += ['', '## 试用（Niu-Lab 私有研究）','', '```sh','R="$HOME/Work/KannmuCulling/aesthetic-minimal/practical"',
            '"$HOME/.nvm/versions/node/v22.22.0/bin/node" "$R/preview-repo/scripts/tools/kannmu-culling/minimal/practical/integration/preview.mjs" --run-root "$R" --port 7422',
            '```','浏览器通过 Niu-Lab 本机 `http://127.0.0.1:7422/tools/kannmu-culling/` 或等端口 SSH 本地转发访问。',
            f'任务分支 `task/culling-aesthetic-minimal`；本地源码提交：{code_commit or "无"}。','',
            '来源：[AVT 评分研究](https://doi.org/10.1109/ACCESS.2023.3292588) · '
            '[CERTH 官方照片数据库](https://mklab.iti.gr/results/certh-image-blur-dataset/) · '
            '[MobileNetV4 small 权重与许可](https://huggingface.co/timm/mobilenetv4_conv_small.e2400_r224_in1k)。','',
            '机器可读：[完整验证结果](<verification_report.json>)。']
    destination=root/'VERIFICATION.md'; temp=destination.with_suffix('.next')
    temp.write_text('\n'.join(doc)+'\n',encoding='UTF-8');temp.replace(destination)
    print(state,flush=True)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path);parser.add_argument('--local-commit')
    args=parser.parse_args();os.umask(0o077)
    latest(require_root(args.root),args.local_commit)
