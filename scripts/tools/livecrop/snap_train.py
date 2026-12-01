"""Fit the LiveCrop snapshot model on human crop labels and border-free camera views."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import time

import numpy as np
import torch
from torch.nn import functional as F

from snap_data import SIDE, decode, proxy, sha, write_json
from snap_model import Camera, HYPOTHESES, MODES, rectangle, setup, transform, unit_tensor

DEVICE = 'cuda'
SEED = 20261201


def overlap(box, others):
    crossing = (np.minimum(box[2:], others[..., 2:]) - np.maximum(box[:2], others[..., :2])).clip(0).prod(-1)
    return crossing / ((box[2:]-box[:2]).prod() + (others[..., 2:]-others[..., :2]).prod(-1) - crossing).clip(1e-7)


def human_targets(boxes, scores):
    order = np.argsort(-scores, kind='stable')
    picks = [order[0]]
    close = order[scores[order] >= scores[picks[0]] - .52]
    for value in (.84, .9):
        distinct = [k for k in close if k not in picks and
                    max(float(overlap(boxes[k], boxes[m])) for m in picks) < value]
        picks.append(distinct[0] if distinct else picks[0])
    extent = np.prod(boxes[:, 2:]-boxes[:, :2], axis=1)
    whole = np.argmax(extent)
    if len(scores) >= 3 and extent[whole] >= .80:
        gap = max(0., float(scores[picks[0]] - scores[whole]))
        edit = np.clip(.20 + 1.55*gap, .15, .99)
        evidence = min(1., (extent[whole]-.72)*4)
    else:
        # The annotated candidates may not include the original; don't invent its score.
        edit, evidence = .5, 0.
    return boxes[picks], scores[picks], [True, picks[1] != picks[0], picks[2] != picks[0]], edit, evidence


def load_cache(path, name):
    with np.load(path / (name + '.npz')) as data:
        output = {'images': torch.from_numpy(data['images']).to(DEVICE).permute(0,3,1,2),
                  'aspect': torch.tensor(data['aspect'], device=DEVICE)}
        if 'boxes' in data:
            boxes, ratings = data['boxes'], data['ratings']
            rows = [human_targets(box[:n], score[:n]) for box, score, n in zip(boxes, ratings, data['lengths'])]
            for key, values in zip(('boxes', 'mos', 'slots', 'edit', 'evidence'), zip(*rows)):
                output[key] = torch.as_tensor(np.stack(values), device=DEVICE, dtype=torch.float32)
            output['all_boxes'] = torch.from_numpy(boxes).to(DEVICE)
            output['all_ratings'] = torch.from_numpy(ratings).to(DEVICE)
    output['count'] = len(output['images'])
    return output


def combine_annotations(data):
    if len(data) == 1:
        return data[0]
    limit = max(pack['all_boxes'].shape[1] for pack in data)
    combined = {}
    for key in data[0]:
        if key == 'count':
            continue
        rows = [pack[key] for pack in data]
        if key == 'all_boxes':
            rows = [F.pad(row,(0,0,0,limit-row.shape[1])) for row in rows]
        if key == 'all_ratings':
            rows = [F.pad(row,(0,limit-row.shape[1]),value=-math.inf) for row in rows]
        combined[key] = torch.cat(rows,dim=0)
    combined['count'] = len(combined['images'])
    return combined


def draw(batch, count, gen):
    return torch.randint(batch['count'], (count,), device=DEVICE, generator=gen)


def soft_light(pictures, gen, amount=1.):
    n = len(pictures)
    r = torch.rand((n, 12, 1, 1), device=DEVICE, generator=gen)
    color = 1 + amount*(r[:, :3]-.5)*.29
    contrast = 1 + amount*(r[:, 3:4]-.5)*.3
    exposure = amount*(r[:, 4:5]-.5)*.16
    toned = ((pictures-.45)*color*contrast + .45 + exposure).clamp(0, 1)
    blur = F.avg_pool2d(toned, 3, stride=1, padding=1, count_include_pad=False)
    blur_weight = amount*(r[:, 6:7]**3)*.66
    grey = toned.mean(1, keepdim=True)
    grey_weight = amount*(r[:, 7:8] > .92)*.75
    noise = torch.randn((n, 1, SIDE, SIDE), device=DEVICE, generator=gen)*amount*(r[:, 8:9]**3)*.035
    return (toned + (blur-toned)*blur_weight + (grey-toned)*grey_weight + noise).clamp(0, 1)


def resample(rgb, camera, gen):
    n = len(rgb)
    shift = (torch.rand((n, 1, 1, 2),device=DEVICE,generator=gen)-.5) * (1.85/SIDE)
    return F.grid_sample(rgb,(camera.uv[None]+shift)*2-1,align_corners=False,padding_mode='border')


def make_batch(weak, human, feedback, batch, gen, camera, setting):
    human_count = round(batch*setting['human_fraction'])
    feedback_count = round(batch*setting['feedback_fraction']) if feedback else 0
    weak_count = batch - human_count - feedback_count
    w = draw(weak, weak_count, gen)
    h = draw(human, human_count, gen)
    images = torch.cat((weak['images'][w], human['images'][h]), 0).float()/255
    ratios = torch.cat((weak['aspect'][w], human['aspect'][h])).clamp(.08, 12.)
    partition = torch.rand(weak_count, device=DEVICE, generator=gen)
    keep = setting['clean_fraction']
    bin_width = (1.-keep)/3
    weak_mode = torch.where(partition < keep, 0, (1+(partition-keep)/bin_width).long().clamp(1, 3))
    human_mode = torch.where(torch.rand(human_count, device=DEVICE, generator=gen) < .41,
                             torch.randint(1, 4, (human_count,), device=DEVICE, generator=gen), 0)
    modes = torch.cat((weak_mode, human_mode))
    warped, inverse, restore, edit = camera(images, ratios, modes, gen, setting['camera_severity'])
    if setting['robust_photos']:
        plain = resample(images,camera,gen)
        warped = torch.where((modes == 0)[:,None,None,None],plain,warped)
    else:
        plain = images
    label_rect = human['boxes'][h]
    human_quad = rectangle(label_rect, camera.unit)
    mapped = transform(inverse[weak_count:], human_quad)
    fits = ((mapped >= .001) & (mapped <= .999)).all((2, 3))
    warp_ok = (human_mode != 0) & fits[:, 0] & (fits | ~human['slots'][h].bool()).all(1)
    human_quad = torch.where(warp_ok[:, None, None, None], mapped, human_quad)
    images = torch.cat((warped[:weak_count], torch.where(warp_ok[:, None, None, None],
                                                       warped[weak_count:], plain[weak_count:])))
    corners = torch.cat((restore[:weak_count,None].expand(-1,HYPOTHESES,-1,-1), human_quad))
    box_size = label_rect[..., 2:] - label_rect[..., :2]
    relative_aspect = torch.cat((torch.zeros((weak_count,HYPOTHESES),device=DEVICE),
                                 (box_size[...,0]/box_size[...,1]).log()))
    weak_edit = edit[:weak_count]
    if setting['robust_photos']:
        weak_edit = torch.where(weak_mode == 0, .055, weak_edit*.92)
    crop_edit = human['edit'][h]
    edit = torch.cat((weak_edit, torch.where(warp_ok,torch.maximum(edit[weak_count:],crop_edit),crop_edit)))
    evidence = torch.cat((torch.ones(weak_count, device=DEVICE),
                          torch.where(warp_ok, 1., human['evidence'][h])*setting['crop_evidence']))
    view_mask = torch.zeros((weak_count,HYPOTHESES), device=DEVICE)
    clean_weight = .08 if setting['robust_photos'] else .40
    view_mask[:,0] = torch.where(weak_mode == 0, clean_weight, 1.)
    view_mask = torch.cat((view_mask, human['slots'][h]), 0)
    score_labels = torch.zeros_like(view_mask)
    score_labels[:weak_count,0] = torch.where(weak_mode == 0, clean_weight, 1.)
    score_labels[weak_count:] = ((human['mos'][h] - human['mos'][h][:,:1]) * 8
                                 - 12*(1-human['slots'][h])).softmax(1)
    if feedback_count:
        f = draw(feedback, feedback_count, gen)
        images = torch.cat((images, feedback['images'][f].float()/255), 0)
        ratios = torch.cat((ratios, feedback['aspect'][f]), 0)
        corners = torch.cat((corners, feedback['quad'][f][:,None].expand(-1,HYPOTHESES,-1,-1)))
        relative_aspect = torch.cat((relative_aspect, feedback['relative'][f][:,None].expand(-1,HYPOTHESES)))
        edit = torch.cat((edit, feedback['edit'][f]))
        evidence = torch.cat((evidence, feedback['weight'][f]))
        one_slot = torch.zeros((feedback_count,HYPOTHESES), device=DEVICE)
        one_slot[:,0] = 1.
        view_mask = torch.cat((view_mask, one_slot * feedback['geometry'][f,None] * feedback['weight'][f,None]))
        score_labels = torch.cat((score_labels, one_slot))
    flip = torch.rand(len(images), device=DEVICE, generator=gen) < .5
    images = torch.where(flip[:,None,None,None], images.flip(-1), images)
    mirrored = corners[:,:, [1,0,3,2],:].clone()
    mirrored[...,0] = 1 - mirrored[...,0]
    corners = torch.where(flip[:,None,None,None], mirrored, corners).reshape(len(images),HYPOTHESES,8)
    images = soft_light(images, gen)
    turns = torch.zeros(len(images), device=DEVICE, dtype=torch.long)
    if setting['orientation']:
        rand = torch.rand(len(images), device=DEVICE, generator=gen)
        turns = torch.where(rand < .60, 0, (1+(rand-.60)*7.5).long().clamp(1,3))
        for value in (1,2,3):
            images = torch.where((turns==value)[:,None,None,None], images.rot90(value,(-2,-1)), images)
        ratios = torch.where(turns%2==1,ratios.reciprocal(),ratios)
        evidence = evidence*(turns==0)
        view_mask = view_mask*(turns==0)[:,None]
        score_labels = score_labels*(turns==0)[:,None]
    return (images.contiguous(memory_format=torch.channels_last),ratios[:,None].log(),corners,
            relative_aspect,edit,evidence,view_mask,score_labels,turns)


def loss_for(model, batch, gate_weight):
    images, ratios, targets, relative, edit, evidence, view_mask, score_labels, turns = batch
    corners, shape, gate, score, orientation = model(images, ratios)
    corners, shape, gate, score = (item.float() for item in (corners, shape, gate, score))
    regression = F.smooth_l1_loss(corners, targets, reduction='none', beta=.035).mean(2)
    aspect = F.smooth_l1_loss(shape-ratios, relative, reduction='none', beta=.08)
    geometric = ((regression + .09*aspect)*view_mask).sum()/view_mask.sum().clamp_min(1)
    keep_loss = (F.binary_cross_entropy_with_logits(gate, edit, reduction='none')*evidence).sum()/evidence.sum().clamp_min(1)
    quality = -(F.log_softmax(score, 1)*score_labels).sum(1).mean()
    loss = 3.5*geometric + gate_weight*keep_loss + .09*quality
    if orientation is not None:
        loss += .29*F.cross_entropy(orientation.float(),turns,label_smoothing=.035)
    return loss


def frame_iou(estimate, known):
    a, b = estimate[..., :2], estimate[..., 2:]
    c, d = known[..., :2], known[..., 2:]
    intersection = (torch.minimum(b,d)-torch.maximum(a,c)).clamp_min(0).prod(-1)
    return intersection / ((b-a).prod(-1) + (d-c).prod(-1)-intersection).clamp_min(1e-6)


@torch.inference_mode()
def validate(model, weak, human, camera, whole=False):
    model.eval()
    physics = {}
    gen = torch.Generator(device=DEVICE).manual_seed(SEED+921)
    indices = torch.randperm(weak['count'], device=DEVICE, generator=gen)[:weak['count'] if whole else 448]
    full = camera.unit.reshape(8)
    n = len(indices)
    turns_acc = []
    for index, name in enumerate(MODES):
        crops, gate, target, log_aspect = [], [], [], []
        for ids in indices.split(128):
            ratio = weak['aspect'][ids]
            inputs, _, wanted, _ = camera(weak['images'][ids].float()/255, ratio,
                 torch.full_like(ids,index), gen, severity=1.0)
            q, r, g, score, _ = model(inputs.contiguous(memory_format=torch.channels_last), ratio[:,None].log())
            if model.orientation_enabled:
                rotated = inputs.rot90(index,(-2,-1)).contiguous(memory_format=torch.channels_last)
                maybe_reciprocal = -ratio.log() if index%2 else ratio.log()
                confidence = model(rotated,maybe_reciprocal[:,None])[-1]
                top, cls = confidence.topk(2,dim=1)
                decision = torch.where((top[:,0]-top[:,1])>=2.5,cls[:,0],0)
                turns_acc.append((index,(decision==index).float()))
            choice = score.argmax(1)
            arange = torch.arange(len(ids), device=DEVICE)
            crops.append(q[arange,choice].reshape(-1,8).clamp(0,1))
            gate.append(g)
            target.append(wanted.reshape(-1,8))
            log_aspect.append((r[arange,choice]-ratio.log()).abs())
        crops, gate, target, log_aspect = map(torch.cat, (crops,gate,target,log_aspect))
        edit = gate > 0
        mae = (crops-target).abs().mean(1)
        original = (full-target).abs().mean(1)
        chosen = torch.where(edit, mae, original)
        physics[name] = {'sources': n, 'edits': float(edit.float().mean()), 'gate_mean': float(gate.mean()),
                          'proposed_corner_mae': float(mae.mean()), 'final_corner_mae': float(chosen.mean()),
                          'identity_corner_mae': float(original.mean()), 'proposed_log_aspect_mae': float(log_aspect.mean())}
        if index:
            physics[name]['improved_sources'] = float(((original-chosen)>.005).float().mean())
    estimates, clips, gates = [], [], []
    for ids in torch.arange(human['count'], device=DEVICE).split(128):
        q, _, gate, quality, _ = model(human['images'][ids].float().div(255).contiguous(memory_format=torch.channels_last),
                                    human['aspect'][ids,None].log())
        q = q.reshape(-1,HYPOTHESES,4,2).clamp(0,1)
        box = torch.cat((q.amin(2), q.amax(2)), -1)
        chosen = box[torch.arange(len(ids),device=DEVICE), quality.argmax(1)]
        estimates.append(box)
        clips.append(chosen)
        gates.append(gate)
    proposals, edit_boxes, gates = map(torch.cat, (estimates,clips,gates))
    gold = human['boxes'][:,0]
    final = torch.where(gates[:,None]>0, edit_boxes, torch.tensor([0,0,1,1],device=DEVICE))
    matches = frame_iou(final[:,None], human['all_boxes'])
    rating_vector = human['all_ratings']
    usable = rating_vector.isfinite()
    near = (matches >= matches.masked_fill(~usable,-1).max(1,keepdim=True).values-.035) & usable
    proxy_rating = rating_vector.masked_fill(~near,0).sum(1)/near.sum(1).clamp_min(1)
    crop = {'sources': human['count'], 'first_proposal_iou': float(frame_iou(edit_boxes, gold).mean()),
            'best_of_three_iou': float(frame_iou(proposals, gold[:,None]).amax(1).mean()),
            'chosen_iou': float(frame_iou(final,gold).mean()), 'approx_rating_of_chosen_box': float(proxy_rating.mean()),
            'chosen_fraction': float((gates>0).float().mean())}
    corrections = [physics[key] for key in MODES[1:]]
    improvement = np.mean([1 - x['final_corner_mae']/max(1e-6,x['identity_corner_mae']) for x in corrections])
    value = .5*crop['first_proposal_iou'] + .38*improvement + .12*(1.-physics['keep']['edits'])
    results = {'gaic': crop, 'camera': physics, 'geometry_improvement': float(improvement), 'objective': float(value)}
    if turns_acc:
        results['synthetic_orientation_accuracy'] = {str(k):float(torch.cat([v for j,v in turns_acc if j==k]).mean())
                                                     for k in range(4)}
        results['objective'] = float(.90*value + .10*np.mean(list(results['synthetic_orientation_accuracy'].values())))
    return results


def load_feedback(path, manifest):
    if not path:
        return None
    rows = {r['id']:r for line in manifest.read_text(encoding='utf8').splitlines() if (r:=json.loads(line))}
    arrays = {name:[] for name in ('images','aspect','quad','relative','edit','weight','geometry')}
    seen = set()
    for line in path.read_text(encoding='utf8').splitlines():
        edit = json.loads(line)
        rid = edit['id']
        row = rows[rid]
        if row.get('split') not in ('dev', 'train') or rid in seen:
            raise ValueError(f'feedback requires a unique training or development source: {rid}')
        seen.add(rid)
        photo = manifest.parent / row['path']
        if sha(photo.read_bytes()) != row['sha256']:
            raise ValueError(f'feedback image differs from manifest: {rid}')
        rgb = decode(photo)
        ratio = rgb.shape[1]/rgb.shape[0]
        values = (proxy(rgb),ratio,np.asarray(edit.get('quad', [0,0,1,0,1,1,0,1]),np.float32).reshape(4,2),
                  math.log(edit.get('ratio',ratio)/ratio),edit['edit'],edit.get('weight',1.),edit.get('geometry',0.))
        for key,value in zip(arrays,values):
            arrays[key].append(value)
    packed = {key:torch.tensor(np.asarray(values),device=DEVICE,
              dtype=torch.uint8 if key=='images' else torch.float32) for key,values in arrays.items()}
    packed['images'] = packed['images'].permute(0,3,1,2)
    packed['count'] = len(seen)
    return packed


def fit(args):
    args.run.mkdir(parents=True, exist_ok=False)
    torch.manual_seed(args.seed)
    torch.set_num_threads(2)
    torch.backends.cudnn.allow_tf32 = True
    torch.backends.cudnn.benchmark = True
    torch.set_float32_matmul_precision('high')
    gen = torch.Generator(device=DEVICE).manual_seed(args.seed)
    dependencies = ['snap_train.py','snap_data.py','snap_model.py']
    source_directory = Path(__file__).parent
    settings = {k:v for k,v in vars(args).items() if not isinstance(v,Path) and k!='extra_annotations'}
    settings['extra_annotation_sha256'] = [sha(file.read_bytes()) for file in args.extra_annotations]
    settings.update({'gpu':torch.cuda.get_device_name(), 'torch':torch.__version__,
        'sampler_cache_sha256':{p.stem:sha(p.read_bytes()) for p in sorted(args.cache.glob('*.json'))
                                if p.stem.endswith(('-train', '-val'))},
        'training_code_sha256':{n:sha((source_directory/n).read_bytes()) for n in dependencies}})
    if args.resume:
        settings['initial_checkpoint_sha256'] = sha(args.resume.read_bytes())
    if args.feedback:
        settings['feedback_sha256'] = sha(args.feedback.read_bytes())
        settings['feedback_manifest_sha256'] = sha(args.dev_manifest.read_bytes())
    write_json(args.run/'settings.json', settings)
    weak, human, wval, hval = (load_cache(args.cache, name) for name in
                              ('unsplash-train','gaic-train','unsplash-val','gaic-val'))
    human = combine_annotations([human,*[load_cache(file.parent,file.stem) for file in args.extra_annotations]])
    feedback = load_feedback(args.feedback, args.dev_manifest)
    print(f'GPU {settings["gpu"]}. Sources {weak["count"]} weak / {human["count"]} human / {feedback["count"] if feedback else 0} reviewed',flush=True)
    camera = Camera(DEVICE)
    model = setup(DEVICE, pretrained=not (args.scratch or args.resume),orientation=args.orientation)
    if args.resume:
        state = torch.load(args.resume, map_location='cpu',weights_only=True)['state']
        if args.orientation and 'orientation.weight' not in state:
            missing, unexpected = model.load_state_dict(state,strict=False)
            if set(missing) != {'orientation.weight','orientation.bias'} or unexpected:
                raise ValueError('incompatible initialization checkpoint')
        else:
            model.load_state_dict(state)
    backbone = list(model.fine.parameters()) + list(model.coarse.parameters())
    backbone_ids = {id(p) for p in backbone}
    heads = [p for p in model.parameters() if id(p) not in backbone_ids]
    optimizer = torch.optim.AdamW([{'params':backbone,'lr':args.lr*.38}, {'params':heads}],
                                  lr=args.lr, weight_decay=.018, fused=True)
    best = -math.inf
    start = time.monotonic()
    for epoch in range(1, args.epochs+1):
        model.train()
        recent = torch.zeros((), device=DEVICE)
        for step in range(args.steps):
            progress = ((epoch-1)*args.steps+step)/max(1,args.steps*args.epochs-1)
            scale = min(1., .18+progress*19) * (.22 + .78*(1+math.cos(math.pi*progress))/2)
            optimizer.param_groups[0]['lr'] = args.lr*.38*scale
            optimizer.param_groups[1]['lr'] = args.lr*scale
            batch = make_batch(weak,human,feedback,args.batch,gen,camera,settings)
            optimizer.zero_grad(set_to_none=True)
            with torch.autocast(device_type=DEVICE,dtype=torch.bfloat16):
                loss = loss_for(model,batch,args.gate_weight)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),3.)
            optimizer.step()
            recent += loss.detach()
        val = validate(model,wval,hval,camera)
        val['epoch'] = epoch
        val['loss'] = float(recent/args.steps)
        val['elapsed_s'] = round(time.monotonic()-start,2)
        with (args.run/'history.jsonl').open('a',encoding='utf8') as report:
            report.write(json.dumps(val,allow_nan=False)+'\n')
        print(f'{epoch:02d}/{args.epochs} loss={val["loss"]:.4f} score={val["objective"]:.4f} '
              f'crop_iou={val["gaic"]["first_proposal_iou"]:.3f} '
              f'geometry={val["geometry_improvement"]:+.3f} clean_edits={val["camera"]["keep"]["edits"]:.3f} '
              f'elapsed={val["elapsed_s"]:.0f}s',flush=True)
        ckpt = {'state':model.state_dict(),'epoch':epoch,'validation':val}
        staged = args.run/'checkpoint.tmp'
        torch.save(ckpt, staged)
        staged.replace(args.run/'last.pt')
        if val['objective'] > best:
            best = val['objective']
            torch.save(ckpt, staged)
            staged.replace(args.run/'best.pt')
            write_json(args.run/'best.json',val)


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache',type=Path)
    parser.add_argument('run',type=Path)
    parser.add_argument('--epochs',type=int,default=22)
    parser.add_argument('--steps',type=int,default=200)
    parser.add_argument('--batch',type=int,default=144)
    parser.add_argument('--lr',type=float,default=.0011)
    parser.add_argument('--seed',type=int,default=SEED)
    parser.add_argument('--gate-weight',type=float,default=.44)
    parser.add_argument('--clean-fraction',type=float,default=.28)
    parser.add_argument('--human-fraction',type=float,default=.42)
    parser.add_argument('--camera-severity',type=float,default=1.)
    parser.add_argument('--crop-evidence',type=float,default=1.)
    parser.add_argument('--robust-photos',action='store_true')
    parser.add_argument('--orientation',action='store_true')
    parser.add_argument('--feedback-fraction',type=float,default=.15)
    parser.add_argument('--scratch',action='store_true')
    parser.add_argument('--resume',type=Path)
    parser.add_argument('--feedback',type=Path)
    parser.add_argument('--dev-manifest',type=Path)
    parser.add_argument('--extra-annotations',type=Path,action='append',default=[])
    args = parser.parse_args()
    if bool(args.feedback) != bool(args.dev_manifest):
        parser.error('--feedback and --dev-manifest are required together')
    if not 0. < args.human_fraction < 1. or not 0. <= args.feedback_fraction < 1.-args.human_fraction:
        parser.error('human and feedback fractions must leave space for geometry samples')
    if args.batch < 12 or min(args.epochs,args.steps) < 1:
        parser.error('expected positive training size and a batch of at least twelve')
    fit(args)


if __name__ == '__main__':
    cli()
