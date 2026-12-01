"""Train a source-conditioned visual preference head for snapshot recomposition."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import time

import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from torchvision.models import MobileNet_V3_Small_Weights, mobilenet_v3_small

from snap_data import SIDE, decode, proxy, sha, write_json
from snap_model import Camera, UNIT, load_checkpoint, rectangle, valid_projection
from snap_train import combine_annotations, load_cache, soft_light

DEVICE = 'cuda'
VIEW_SIDE = 48
SEED = 451921


def project(corners, grid):
    """Map normalized output pixel centers into each source quadrilateral."""
    x,y = corners.unbind(-1)
    a,b,c,d = x.unbind(-1)
    e,f,g,h = y.unbind(-1)
    dx1,dx2,dx3 = b-c,d-c,a-b+c-d
    dy1,dy2,dy3 = f-g,h-g,e-f+g-h
    determinant = dx1*dy2-dx2*dy1
    safe = torch.where(determinant.abs()<1e-5, -torch.full_like(determinant,1e-5), determinant)
    px = (dx3*dy2-dx2*dy3)/safe
    py = (dx1*dy3-dx3*dy1)/safe
    u,v = grid.unbind(-1)
    den = (1 + px[...,None,None]*u + py[...,None,None]*v).clamp_min(.04)
    nx = ((b-a+px*b)[...,None,None]*u + (d-a+py*d)[...,None,None]*v + a[...,None,None])/den
    ny = ((f-e+px*f)[...,None,None]*u + (h-e+py*h)[...,None,None]*v + e[...,None,None])/den
    return torch.stack((nx,ny),-1)*2-1


class ViewPreference(nn.Module):
    """One shared appearance encoder for the original and each rendered candidate."""

    def __init__(self, semantic=False, pretrained=False):
        super().__init__()
        self.view_side = 80 if semantic else VIEW_SIDE
        blocks = []
        for a,b in ((3,16),(16,24),(24,32),(32,48)):
            blocks.extend((nn.Conv2d(a,b,3,stride=2,padding=1,bias=False),nn.BatchNorm2d(b),nn.Hardswish()))
        self.features = nn.Sequential(*blocks) if semantic else None
        if semantic:
            weights = MobileNet_V3_Small_Weights.IMAGENET1K_V1 if pretrained else None
            self.semantic = mobilenet_v3_small(weights=weights).features[:9]
            self.semantic_map = nn.Sequential(nn.Conv2d(48,20,1),nn.BatchNorm2d(20),nn.Hardswish())
            self.register_buffer('view_mean',torch.tensor([.485,.456,.406]).view(1,3,1,1))
            self.register_buffer('view_std',torch.tensor([.229,.224,.225]).view(1,3,1,1))
            self.appearance = nn.Sequential(nn.Linear(5*5*(48+20),96),nn.LayerNorm(96),nn.Hardswish())
        else:
            self.semantic = None
            self.appearance = nn.Sequential(*blocks,nn.Flatten(),nn.Linear(3*3*48,80),nn.LayerNorm(80),nn.Hardswish())
        self.compare = nn.Sequential(nn.Linear((96 if semantic else 80)*3+2,96),nn.LayerNorm(96),nn.Hardswish(),nn.Dropout(.16),
                                     nn.Linear(96,48),nn.Hardswish(),nn.Linear(48,1))
        line = (torch.arange(self.view_side,dtype=torch.float32)+.5)/self.view_side
        y,x = torch.meshgrid(line,line,indexing='ij')
        self.register_buffer('grid',torch.stack((x,y),-1))
        self.register_buffer('full',torch.tensor(UNIT).reshape(1,1,4,2))

    def forward(self, images, corners, ratios):
        # Grid and inverse projection stay FP32 during training/autocast.
        grid = project(corners.float(),self.grid)
        n,k = corners.shape[:2]
        sources = images[:,None].expand(-1,k,-1,-1,-1).reshape(-1,3,SIDE,SIDE)
        views = F.grid_sample(sources,grid.reshape(-1,self.view_side,self.view_side,2),
                             align_corners=False,padding_mode='border').contiguous(memory_format=torch.channels_last)
        rgb = views*2-1
        if self.semantic is not None:
            semantics = self.semantic_map(self.semantic((views-self.view_mean)/self.view_std))
            appearance = torch.cat((self.features(rgb),semantics),1).flatten(1)
        else:
            appearance = rgb
        encoded = self.appearance(appearance).reshape(n,k,-1)
        original = encoded[:,:1].expand_as(encoded)
        signal = torch.cat((encoded,encoded-original,encoded*original,ratios[...,None],
                            (ratios-ratios[:,:1])[...,None]),dim=-1)
        score = self.compare(signal).squeeze(-1)
        return score-score[:,:1]


class FusedSnapshot(nn.Module):
    """One image tensor, up to six learned edit proposals, and their preference scores."""

    def __init__(self, geometry, preference):
        super().__init__()
        self.geometry = geometry
        self.preference = preference
        if preference.semantic is not None:
            self.register_buffer('rotations',torch.stack([torch.as_tensor(UNIT).roll(k,0) for k in (1,2,3)]))
        else:
            self.rotations = None

    def forward(self,image,log_aspect):
        corner,aspect,gate,quality,turns = self.geometry(image,log_aspect)
        batch = image.shape[0]
        full = self.preference.full.expand(batch,-1,-1,-1)
        proposal = corner.reshape(batch,-1,4,2).clamp(0,1)
        # Midpoints of learned edits offer a less committed version of the same prediction.
        mild = full+.55*(proposal-full)
        corners = torch.cat((full,proposal,mild),dim=1)
        ratios = torch.cat((log_aspect,aspect,log_aspect+.55*(aspect-log_aspect)),dim=1)
        if self.rotations is not None:
            corners = torch.cat((corners,self.rotations[None].expand(batch,-1,-1,-1)),dim=1)
            ratios = torch.cat((ratios,-log_aspect,log_aspect,-log_aspect),dim=1)
        score = self.preference(image,corners,ratios)
        return corners,ratios,score,gate,quality,turns


def rescale_quads(quads, rectangle_min, rectangle_max):
    return (quads-rectangle_min[:,None,None,:])/(rectangle_max-rectangle_min)[:,None,None,:].clamp_min(.01)


def geometry_pack(images,corners,ratios,ratings,valid,weight):
    return images,corners,ratios,ratings,valid,weight


def human_group(data, count, gen, unit):
    rng = lambda shape: torch.rand(shape,device=DEVICE,generator=gen)
    idx = torch.randint(data['count'],(count,),device=DEVICE,generator=gen)
    boxes = data['all_boxes'][idx]
    scores = data['all_ratings'][idx]
    available = scores.isfinite()
    area = (boxes[...,2:]-boxes[...,:2]).prod(-1).masked_fill(~available,-1)
    log_aspect = data['aspect'][idx].log()
    parent_selector = area - rng(area.shape)*.38
    parent = boxes[torch.arange(count,device=DEVICE),parent_selector.argmax(1)]
    parent_mos = scores[torch.arange(count,device=DEVICE),parent_selector.argmax(1)]
    within = ((boxes[...,:2]>=parent[:,None,:2]-.002)&(boxes[...,2:]<=parent[:,None,2:]+.002)).all(-1)&available
    nested = (rng((count,)) < .64)&(within.sum(1)>=6)
    parent = torch.where(nested[:,None],parent,torch.as_tensor([0,0,1,1],device=DEVICE))
    px,py = (parent[:,2:]-parent[:,:2]).unbind(-1)
    log_input = log_aspect+(px/py).log()
    limit = torch.where(nested[:,None],within,available)
    best = scores.masked_fill(~limit,-99.).argmax(1)
    selected = [best]
    for _ in range(5):
        selected.append(rng(scores.shape).masked_fill(~limit,-99.).argmax(1))
    selected = torch.stack(selected,dim=1)
    chosen = boxes.gather(1,selected[...,None].expand(-1,-1,4))
    q = rescale_quads(rectangle(chosen,unit),parent[:,:2],parent[:,2:]).clamp(0,1)
    xx,yy = (chosen[...,2:]-chosen[...,:2]).unbind(-1)
    scales = torch.cat((log_input[:,None],log_aspect[:,None]+(xx/yy).log()),dim=1)
    native = data['images'][idx].float()/255
    axis = (torch.arange(SIDE,device=DEVICE)+.5)/SIDE
    y,x = torch.meshgrid(axis,axis,indexing='ij')
    position = parent[:,None,None,:2]+torch.stack((x,y),-1)*(parent[:,None,None,2:]-parent[:,None,None,:2])
    images = F.grid_sample(native,position*2-1,align_corners=False,padding_mode='border')
    full = unit.expand(count,1,-1,-1)
    ratings = torch.cat((parent_mos[:,None],scores.gather(1,selected)),dim=1)
    finite = torch.ones_like(ratings,dtype=torch.bool)
    finite[:,0] = nested  # Official GAIC never rates the whole untransformed image.
    return geometry_pack(images,torch.cat((full,q),1),scales,ratings,finite,torch.full((count,),1.,device=DEVICE))


def synthetic_group(data,count,gen,camera):
    rng = lambda shape: torch.rand(shape,device=DEVICE,generator=gen)
    idx = torch.randint(data['count'],(count,),device=DEVICE,generator=gen)
    modes = torch.randint(0,4,(count,),device=DEVICE,generator=gen)
    aspect = data['aspect'][idx]
    source = data['images'][idx].float()/255
    rendered,_,correct,need = camera(source,aspect,modes,gen)
    full = camera.unit.expand(count,4,2)
    targeted = full+.53*(correct-full)
    noise = (rng(correct.shape)-.5)*.10
    wrong = (correct+noise).clamp(0,1)
    sizes = .39+.56*rng((count,3,2))
    offset = (1-sizes)*rng((count,3,2))
    rects = offset[:,:,None,:]+camera.unit*sizes[:,:,None,:]
    q = torch.cat((torch.stack((full,correct,targeted,wrong),dim=1),rects),dim=1)
    ratio = aspect.log()[:,None]
    ratios = torch.cat((ratio.expand(-1,4),ratio+(sizes[...,0]/sizes[...,1]).log()),dim=1)
    distance = (q-correct[:,None]).abs().mean((2,3))
    opinion = -7*distance
    # Photos deliberately rotated or shifted require the corresponding inverse;
    # small and ambiguous transforms carry a softer ranking margin.
    weights = torch.where(modes==0,.45,.38+.45*need)
    return geometry_pack(rendered,q,ratios,opinion,torch.ones_like(opinion,dtype=torch.bool),weights)


def read_feedback(groups):
    data = []
    for manifest, labels in groups:
        manifest,labels = Path(manifest),Path(labels)
        photos = {x['id']:x for line in manifest.read_text(encoding='utf8').splitlines() if (x:=json.loads(line))}
        for line in labels.read_text(encoding='utf8').splitlines():
            row = json.loads(line)
            original = photos[row['id']]
            if original['split'] not in ('dev','train'):
                raise ValueError(f'preference feedback requires development or train data: {row["id"]}')
            file = (manifest.parent/original['path']).resolve()
            if not file.is_relative_to(manifest.parent.resolve()) or sha(file.read_bytes()) != original['sha256']:
                raise ValueError(f'feedback bytes changed: {row["id"]}')
            rgb = decode(file)
            aspect = rgb.shape[1]/rgb.shape[0]
            input_option = {'quad':list(np.asarray(UNIT).flatten()),'ratio':aspect,'rating':0.}
            choices = [input_option, *row['edits']]
            if len(choices)>7:
                raise ValueError('at most six edits per feedback photo')
            valid = [True]*len(choices)+[False]*(7-len(choices))
            choices += [input_option]*(7-len(choices))
            quad = np.array([item['quad'] for item in choices],'f4').reshape(7,4,2)
            if not all(valid_projection(q) for q in quad):
                raise ValueError(f'feedback has invalid edit: {row["id"]}')
            data.append((proxy(rgb),quad,np.log([item['ratio'] for item in choices]),
                         [item['rating'] for item in choices],valid,row.get('weight',1.)))
    return [torch.as_tensor(np.stack(rows),device=DEVICE,dtype=kind) for rows,kind in
            zip(zip(*data),(torch.uint8,torch.float32,torch.float32,torch.float32,torch.bool,torch.float32))]


def feedback_group(data,count,gen):
    idx = torch.randint(len(data[0]),(count,),device=DEVICE,generator=gen)
    rgb,q,ar,y,v,w = [a[idx] for a in data]
    return geometry_pack(rgb.permute(0,3,1,2).float()/255,q,ar,y,v,w)


def load_camera_sources(manifest):
    from snap_eval import verified_rows
    images,ratios = [],[]
    for row,rgb in verified_rows(manifest):
        if row['split'] != 'train':
            raise ValueError(f'camera domain requires a train-only manifest: {row["id"]}')
        ratios.append(rgb.shape[1]/rgb.shape[0])
        images.append(proxy(rgb))
    return {'images':torch.from_numpy(np.stack(images)).to(DEVICE).permute(0,3,1,2),
            'aspect':torch.tensor(ratios,device=DEVICE),'count':len(images)}


def orientation_group(data, count, gen, camera):
    indices = torch.randint(data['count'], (count,), generator=gen, device=DEVICE)
    pixels = data['images'][indices].float() / 255
    ratios = data['aspect'][indices].log()
    turns = torch.randint(0, 4, (count,), generator=gen, device=DEVICE)
    for i in (1, 2, 3):
        pixels = torch.where((turns == i)[:, None, None, None], pixels.rot90(i, (-2, -1)), pixels)
    ratios = torch.where(turns % 2 == 1, -ratios, ratios)
    order = [0, 1, 2, 3, 0, 0, 0]
    choices = torch.stack([camera.unit.roll(i, 0) for i in order]).expand(count, -1, -1, -1)
    options = torch.as_tensor(order, device=DEVICE)
    candidate_ratios = torch.where(options % 2 == 1, -ratios[:, None], ratios[:, None])
    ratings = .80 * (turns[:, None] == options).float()
    valid = (torch.arange(7, device=DEVICE) < 4).expand(count, -1)
    weights = torch.full((count,), .65, device=DEVICE)
    return geometry_pack(pixels, choices, candidate_ratios, ratings, valid, weights)


def pair_loss(preference, batch):
    pixels,q,ratios,goal,valid,weights = batch
    s = preference(pixels,q,ratios).float()
    gap = goal[:,:,None]-goal[:,None,:]
    informative = (gap.abs()>.055).float()
    if preference.semantic is not None:
        informative = torch.maximum(informative,.13*(weights[:,None,None]>1).float())
    robust_weight = informative*valid[:,:,None]*valid[:,None,:]*weights[:,None,None]
    delta = s[:,:,None]-s[:,None,:]
    # Larger human or geometric preference gaps carry more weight than slight ones.
    target = (.5 + .47*torch.tanh(gap*2.7)).clamp(.02,.98)
    raw = F.binary_cross_entropy_with_logits(delta,target,reduction='none')
    return (raw*robust_weight).sum()/robust_weight.sum().clamp_min(1.)


def fit(args):
    torch.manual_seed(args.seed)
    torch.set_num_threads(2)
    torch.backends.cudnn.benchmark = True
    torch.set_float32_matmul_precision('high')
    generator = torch.Generator(device=DEVICE).manual_seed(args.seed)
    check_generator = torch.Generator(device=DEVICE).manual_seed(200921)
    args.run.mkdir(parents=True,exist_ok=False)
    info = {'epochs':args.epochs,'steps':args.steps,'seed':args.seed,'lr':args.lr,'semantic':args.semantic,
            'device':torch.cuda.get_device_name(),'feedback':[{
                'manifest_sha256':sha(Path(m).read_bytes()),'labels_sha256':sha(Path(l).read_bytes())} for m,l in args.feedback],
            'source_sha256':sha(Path(__file__).read_bytes())}
    info['extra_annotation_sha256'] = [sha(file.read_bytes()) for file in args.extra_annotations]
    write_json(args.run/'settings.json',info)
    train,weak,val = (load_cache(args.cache,name) for name in ('gaic-train','unsplash-train','gaic-val'))
    train = combine_annotations([train,*[load_cache(file.parent,file.stem) for file in args.extra_annotations]])
    feedback = read_feedback(args.feedback)
    real_camera = load_camera_sources(args.camera_sources) if args.camera_sources else None
    if args.camera_sources:
        info['real_camera_sha256'] = sha(args.camera_sources.read_bytes())
        write_json(args.run/'settings.json',info)
    camera = Camera(DEVICE)
    model = ViewPreference(semantic=args.semantic,pretrained=args.pretrained).to(device=DEVICE,memory_format=torch.channels_last)
    optim = torch.optim.AdamW(model.parameters(),lr=args.lr,weight_decay=.017,fused=True)
    test_samples = [human_group(val,48,check_generator,camera.unit) for _ in range(12)]
    best = math.inf
    start = time.monotonic()
    print(f'Fitting on {train["count"]} human-crop sources, {weak["count"]} reference photos, {len(feedback[0])} reviewed photos',flush=True)
    for epoch in range(1,args.epochs+1):
        model.train()
        cumulative = torch.zeros((),device=DEVICE)
        for _ in range(args.steps):
            groups = [human_group(train,36,generator,camera.unit),synthetic_group(weak,20,generator,camera),
                      feedback_group(feedback,18,generator)]
            if real_camera:
                photo_batch = synthetic_group(real_camera,12,generator,camera)
                groups.append((*photo_batch[:-1],photo_batch[-1]*.70))
            if args.semantic:
                groups.append(orientation_group(weak, 12, generator, camera))
            pixels,q,ratios,ratings,valid,weight = map(torch.cat,zip(*groups))
            pixels = soft_light(pixels,generator,amount=.60)
            optim.zero_grad(set_to_none=True)
            with torch.autocast(device_type=DEVICE,dtype=torch.bfloat16):
                loss = pair_loss(model,(pixels,q,ratios,ratings,valid,weight))
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(),3.)
            optim.step()
            cumulative += loss.detach()
        model.eval()
        with torch.inference_mode():
            criterion = float(torch.stack([pair_loss(model,sample) for sample in test_samples]).mean())
        rec = {'epoch':epoch,'train':float(cumulative/args.steps),'validation':criterion,'elapsed_s':time.monotonic()-start}
        with (args.run/'history.jsonl').open('a',encoding='utf8') as file:
            file.write(json.dumps(rec)+'\n')
        print(f'{epoch:02d} loss={rec["train"]:.3f} / held crop pairs={criterion:.3f}, {rec["elapsed_s"]:.0f}s',flush=True)
        ckpt = {'state':model.state_dict(),'epoch':epoch,'validation':rec,'semantic':args.semantic}
        torch.save(ckpt,args.run/'last.pt')
        if criterion<best:
            best = criterion
            torch.save(ckpt,args.run/'best.pt')
            write_json(args.run/'best.json',rec)
        elif epoch >= 8:
            optim.param_groups[0]['lr'] = args.lr*(.25+.75*(1+math.cos(math.pi*epoch/args.epochs))*.5)


def fused(geometry,rank,device):
    net,_ = load_checkpoint(geometry,device)
    artifact = torch.load(rank,map_location='cpu',weights_only=True)
    judge = ViewPreference(semantic=artifact.get('semantic',False)).to(device=device,memory_format=torch.channels_last)
    judge.load_state_dict(artifact['state'])
    return FusedSnapshot(net,judge).eval()


def choose_rank(corners, log_ratios, scores, gate, turns, edge, margin, trust):
    """Choose only a valid edit with a positive learned advantage over identity."""
    full = np.asarray(UNIT)
    result = [{'quad':full.flatten().tolist(),'ratio':float(np.exp(log_ratios[0])),'score':0.}]
    for index in range(1,len(scores)):
        q = np.asarray(corners[index])
        r = float(np.exp(np.clip(log_ratios[index],-2.3,2.3)))
        # A small amount of the original proposal model's confidence is retained.
        bias = trust*gate
        if index >= 7:
            turn = index - 6
            # A learned orientation classifier provides independent evidence.
            # Require genuine turn evidence as well as positive visual preference.
            alternatives = np.delete(turns,turn)
            evidence = float(turns[turn]-alternatives.max())
            if evidence < margin:
                continue
            bias = .24*evidence
        value = float(scores[index]+bias-edge)
        if valid_projection(q) and np.max(np.abs(q-full))>=.012:
            result.append({'quad':q.flatten().tolist(),'ratio':r,'score':value})
    if turns is not None and len(scores) == 7:
        best, alternative = np.argsort(-turns,kind='stable')[:2]
        if best and turns[best]-turns[alternative] >= margin:
            q = np.roll(full,int(best),axis=0)
            ratio = float(np.exp(-log_ratios[0] if best%2 else log_ratios[0]))
            result.append({'quad':q.flatten().tolist(),'ratio':ratio,
                           'score':float(turns[best]-turns[alternative]-margin)})
    return sorted(result,key=lambda option:option['score'],reverse=True)


def hashes(args):
    return {key:sha(getattr(args,key).read_bytes()) for key in ('geometry','rank','manifest')}

def code_hashes():
    directory = Path(__file__).parent
    return {name:sha((directory/name).read_bytes()) for name in
            ('snap_rank.py','snap_model.py','snap_eval.py','snap_data.py')}


def lock(args):
    data = {'sha256':hashes(args),'score_margin':args.margin,'turn_margin':args.turn_margin,'prior_weight':args.trust,
           'protocol_sha256':sha(args.protocol.read_bytes()),'code_sha256':code_hashes()}
    with args.output.open('x',encoding='utf8') as record:
        record.write(json.dumps(data,indent=2)+'\n')


@torch.inference_mode()
def predict(args):
    from snap_eval import verified_rows
    margin, rotate, trust = args.margin,args.turn_margin,args.trust
    if args.lock:
        seal = json.loads(args.lock.read_text(encoding='utf8'))
        if seal['sha256']!=hashes(args) or seal['code_sha256']!=code_hashes():
            raise ValueError('frozen run digest mismatch')
        margin,rotate,trust = seal['score_margin'],seal['turn_margin'],seal['prior_weight']
    torch.set_num_threads(2)
    net = fused(args.geometry,args.rank,args.device)
    with args.output.open('x',encoding='utf8') as out:
        for row,rgb in verified_rows(args.manifest,bool(args.lock)):
            pic = torch.from_numpy(proxy(rgb)[None]).to(args.device).permute(0,3,1,2).float()/255
            aspect = torch.tensor([[math.log(rgb.shape[1]/rgb.shape[0])]],device=args.device)
            outputs = net(pic.contiguous(memory_format=torch.channels_last),aspect)
            q,ar,score,gate,_,turn = [value[0].cpu().numpy() if value is not None else None for value in outputs]
            choices = choose_rank(q,ar,score,gate,turn,margin,rotate,trust)
            out.write(json.dumps({'id':row['id'],'sha256':row['sha256'],'gate':float(gate),'choices':choices,
                                  'raw_score':score.tolist(),'raw_quad':q.reshape(len(q),8).tolist(),
                                  'raw_ratio':np.exp(ar).tolist(),'turn_logits':turn.tolist() if turn is not None else None},
                                 allow_nan=False)+'\n')


def export(args):
    import onnx
    import onnxruntime as ort
    torch.set_num_threads(2)
    net = fused(args.geometry,args.rank,'cpu')
    image = torch.rand((1,3,SIDE,SIDE),generator=torch.Generator().manual_seed(SEED))
    aspect = torch.tensor([[.22]])
    names = ['corners','log_ratios','preference_logits','edit_logit','proposal_logits','turn_logits']
    if not net.geometry.orientation_enabled:
        names.pop()
    torch.onnx.export(net,(image,aspect),str(args.output),opset_version=17,dynamo=False,
                      input_names=['rgb','log_aspect'],output_names=names)
    onnx.checker.check_model(onnx.load(args.output))
    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    session = ort.InferenceSession(str(args.output),options,providers=['CPUExecutionProvider'])
    timing, errors = [], np.zeros(len(names))
    for i in range(35):
        input_image = image.roll(i,dims=-1).contiguous()
        input_ratio = aspect + (i-17)*.03
        feed = {'rgb':input_image.numpy(),'log_aspect':input_ratio.numpy()}
        with torch.inference_mode():
            reference = [o.numpy() for o in net(input_image,input_ratio) if o is not None]
        start = time.perf_counter()
        values = session.run(names,feed)
        if i>=5:
            timing.append((time.perf_counter()-start)*1000.)
        errors = np.maximum(errors,[np.abs(a-b).max() for a,b in zip(reference,values)])
    if errors.max()>.002:
        raise ValueError(f'ONNX parity failure: {errors.tolist()}')
    write_json(args.report,{'sha256':sha(args.output.read_bytes()),'bytes':args.output.stat().st_size,
                'parameters':sum(p.numel() for p in net.parameters()),'max_abs_error':dict(zip(names,errors.tolist())),
                'onnxruntime_cpu_single_thread_ms':{'p50':float(np.percentile(timing,50)),
                                                    'p95':float(np.percentile(timing,95)),'runs':len(timing)}})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    subs = parser.add_subparsers(required=True)
    train = subs.add_parser('fit')
    train.set_defaults(func=fit)
    train.add_argument('cache',type=Path)
    train.add_argument('run',type=Path)
    train.add_argument('--feedback',nargs=2,action='append',required=True,metavar=('MANIFEST','RANKS'))
    train.add_argument('--epochs',type=int,default=20)
    train.add_argument('--steps',type=int,default=160)
    train.add_argument('--seed',type=int,default=SEED)
    train.add_argument('--lr',type=float,default=.0012)
    train.add_argument('--camera-sources',type=Path)
    train.add_argument('--semantic',action='store_true')
    train.add_argument('--pretrained',action='store_true')
    train.add_argument('--extra-annotations',type=Path,action='append',default=[])
    for subname, run in (('predict',predict),('lock',lock),('export',export)):
        sub = subs.add_parser(subname)
        sub.set_defaults(func=run)
        sub.add_argument('geometry',type=Path)
        sub.add_argument('rank',type=Path)
        if subname!='export':
            sub.add_argument('manifest',type=Path)
            sub.add_argument('--margin',type=float,default=.28)
            sub.add_argument('--turn-margin',type=float,default=2.65)
            sub.add_argument('--trust',type=float,default=.12)
        sub.add_argument('output',type=Path)
        if subname=='lock':
            sub.add_argument('--protocol',type=Path,required=True)
        if subname=='predict':
            sub.add_argument('--lock',type=Path)
            sub.add_argument('--device',choices=('cpu','cuda'),default='cuda')
        if subname=='export':
            sub.add_argument('--report',type=Path,required=True)
    args = parser.parse_args()
    args.func(args)


if __name__=='__main__':
    main()
