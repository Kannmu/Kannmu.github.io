"""Build the independent MP3 clips and their byte index from upstream recordings."""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import numpy as np
from scipy import signal
import soundfile as sf

OUT = Path(__file__).resolve().parents[3] / 'public/tools/infinite-radio'
RATE = 44100
# A part is (voice, MIDI root, upper velocity, short bow, recording, optional close mic).
# Multiple takes with the same mapping rotate in score order.


def drums(root):
    kit = root / 'virtuosity_drums/Samples'
    for key, name, layers in [
        (35, 'kick_snoff', [1, 3, 4]), (36, 'kick_snon', [1, 3, 4]),
        (37, 'snare_crossstick', [4, 10, 14]), (38, 'snare_center', [6, 16, 25, 32]),
        (40, 'snare_offcenter', [6, 16, 25, 32]),
        (41, 'ltom_center', [5, 11]), (43, 'ltom_offcenter', [5, 11]),
        (45, 'ltom_center', [11, 14]), (47, 'htom_offcenter', [5, 11]),
        (48, 'htom_center', [5, 11]), (50, 'htom_center', [11, 14]),
        (42, 'hh_closed', [1, 2, 3, 4]), (44, 'hh_pedal', [1, 2, 3]),
        (46, 'hh_open', [1, 2, 4]), (49, 'crash_crash', [1, 2, 3]),
        (51, 'ride_ride', [1, 2, 3]), (52, 'crash_sizzle', [1, 3]),
        (53, 'ride_bell', [1, 2, 3]), (55, 'flatride_crash', [1, 3]),
        (57, 'flatride_crash', [2, 4]), (59, 'flatride_ride', [1, 2, 3]),
    ]:
        drum = name.split('_')[0]
        for upper, layer in zip({2: [75, 127], 3: [52, 89, 127], 4: [39, 67, 94, 127]}[len(layers)], layers):
            for take in range(1 if 'tom' in drum or key in (55, 57) else 2):
                suffix = str(layer + take) if drum == 'snare' else str(layer)
                if drum in ('kick', 'hh', 'crash', 'ride') or key == 59:
                    suffix += f'_rr{take+1}'
                filename = f'{name}_vl{suffix}.flac'
                close = kit / (drum+'mic') / drum / (drum+'mic_'+filename) if drum in ('kick', 'snare') else None
                if key == 37:
                    close = None
                yield 0, key, upper, False, kit/'oh'/drum/('oh_'+filename), close
    for take in (1, 2):
        yield 0, 39, 127, False, root/f'VCSL/Idiophones/Struck Idiophones/Claps/Clap_rr{take}.wav', None
    for key, name in {
        54: 'tambourine/Tamb1_Shake', 56: 'cowbell/Cowbell1_Normal_v2', 58: 'vibraslap/Vibraslap1_1_Hit_71_127',
        60: 'bongoh/BongoH_Hit1_v2', 61: 'bongol/BongoL_Hit1_v2', 62: 'conga/Conga_17_HitHM1_71_127',
        63: 'conga/Conga_22_HitN_51_100', 64: 'tumba/Tumba_24_HitN_71_100',
        65: 'timbales/timb13_vl3', 66: 'timbales/timb14_vl3',
        67: 'agogo/Agogo_High_v2', 68: 'agogo/Agogo_Low_v2', 69: 'cabasa/Cabasa1_Rub_v2',
        70: 'shaker/LShaker_Shake1D', 71: 'whistle/Main_BallWhistle_Short-001', 72: 'whistle/Main_BallWhistle_Long-001',
        73: 'guiro/Guiro_Fast', 74: 'guiro/Guiro_Med', 75: 'claves/Claves1_Hit_v2',
        76: 'woodblock/woodblock_hi_vl3', 77: 'woodblock/woodblock_lo_vl3',
        78: 'cuica/Long_p7_Main_vl1', 79: 'cuica/Long_p2_Main_vl1',
        80: 'triangle/Triangle1_HitM_v1', 81: 'triangle/Triangle1_Hit_v2',
    }.items():
        if '_vl' in name:
            path = f'oh/{name}_rr1.wav'
        elif key in (71, 72):
            path = f'mid/{name}.wav'
        else:
            path = f'mid/{name}_rr1_Mid.wav'
        yield 0, key, 127, False, kit/'perc'/path, None


def recordings(root):
    yield from drums(root)
    for voice, keys, folder, pattern, layers, takes in [
        (1, range(21, 61, 3), 'karoryfer.meatbass/Samples/pizz', '{}_vl{}_rr{}.wav',
         [(48, 1), (90, 3), (127, 4)], 2),
        (2, [37, 40, *range(42, 85, 3)], 'karoryfer.shinyguitar/Samples/electric', '{}_vl{}_rr1_2.wav',
         [(48, 1), (90, 3), (127, 4)], 1),
        (3, range(21, 109, 3), 'SalamanderGrandPiano/Samples', '{}v{}.flac',
         [(40, 3), (66, 7), (93, 10), (127, 14)], 1),
        (5, range(36, 85, 3), 'karoryfer-bigcat.cello/Samples/sus', '{}_{}_d.wav',
         [(74, 'mp'), (127, 'f')], 1),
        (5, range(36, 85, 3), 'karoryfer-bigcat.cello/Samples/staccato', '{}_{}_1.wav',
         [(74, 'mp'), (127, 'mf')], 1),
        (6, range(49, 80, 2), 'karoryfer.weresax/Samples/alto', '{}_{}_rr{}_cnd.wav',
         [(68, 'p'), (127, 'f')], 2),
    ]:
        for key in keys:
            names = 'C C# D D# E F F# G G# A A# B' if voice == 3 else 'C Db D Eb E F Gb G Ab A Bb B'
            note = names.split()[key % 12] + str(key//12 - (2 if voice in (5, 6) else 1))
            for upper, layer in layers:
                for take in range(1, takes+1):
                    name = pattern.format(note if voice in (3, 5) else note.lower(), layer, take)
                    if 'staccato' in folder and key % 12 in (3, 6) and key >= 48:
                        name = name.replace('mp_1', 'mp1')
                    yield voice, key, upper, 'staccato' in folder, root/folder/name, None
    for key in [29, 35, 40, 45, 50, 55, 59, 62, 65, 71, 76, 81, 86, 91, 96]:
        name = 'C D E F G A B'.split()[[0, 2, 4, 5, 7, 9, 11].index(key % 12)] + str(key//12-1)
        for upper, layer in ([(36, 1)] if key < 81 else []) + [(67, 2), (103, 4), (127, 5)]:
            yield 4, key, upper, False, root/f'jlearman.jRhodes3d/jRhodes3d-st/A_{key:03}__{name}_{layer}-ST.flac', None


def read(path):
    with sf.SoundFile(path) as src:
        rate = src.samplerate
        data = src.read(5*rate, always_2d=True, dtype='float32')
    return signal.resample_poly(data, RATE, rate, axis=0) if rate != RATE else data


def prepare(part):
    voice, key, _, short, path, close = part
    x = read(path)
    if close:
        mic = read(close)
        length = min(len(x), len(mic))
        x = x[:length] + mic[:length] * (.85 * np.max(abs(x)) / np.max(abs(mic)))
    # The kit has two toms. Tune their center hits around the original
    # off-center recordings to give all six GM surfaces distinct pitches.
    if not voice and key in (41, 45, 48, 50):
        ratio = {41: 1122, 45: 891, 48: 944, 50: 841}[key]
        x = signal.resample_poly(x, ratio, 1000, axis=0)
    # Trim only the pre-roll. Preserve the hammer, breath and bow transients.
    onset = np.argmax(abs(x).max(axis=1) > abs(x).max()*.022)
    x = x[max(0, min(onset, RATE//14)-RATE//250):]
    length = [1.55, 2.45, 2.65, 3.65, 3.15, 2.85, 2.95][voice]
    if voice == 0 and key in (46, 49, 51, 52, 53, 55, 57, 59, 81):
        length = 3.7
    x = x[:round(RATE*length)]
    if voice == 2:
        # Roll off the direct archtop pickup like a clean jazz amp.
        x = signal.sosfilt(signal.butter(2, 4200, fs=RATE, output='sos'), x, axis=0)
    # Match the body of each note, with a separate peak ceiling for percussion.
    window = x[:RATE//2]
    strength = np.sqrt(np.mean(window**2))
    if strength < 1e-6:
        raise ValueError(f'Silent sample: {path}')
    x *= min(.78/abs(x).max(), .115/strength)
    start = end = 0
    if voice and not short and key < 96:
        # Phase-align a pair of sustain windows before crossfading. Keep a
        # small guard after loopEnd for codec padding and decoder resampling.
        end = len(x) - RATE//10
        fade = RATE//5
        target = end*3//5
        a = x[target-fade:target+RATE//12].mean(axis=1)
        b = x[end-fade:end].mean(axis=1)
        start = target + int(signal.correlate(a, b, mode='valid').argmax())
        # Shift both ends together to a flat part of the waveform. This
        # minimizes rounding error when the device plays at a different rate.
        slope = np.abs(np.diff(x[start-1:start+128], axis=0)).max(axis=1)
        shift = int((slope[:-1]+slope[1:]).argmin())
        start += shift
        end += shift
        mix = np.sin(np.linspace(0, np.pi/2, fade))[:, None]**2
        x[end-fade:end] += (x[start-fade:start]-x[end-fade:end])*mix
        x[end:] = x[start:start+len(x)-end]
    fade = min(len(x)//3, int(RATE*(.04 if end else .28)))
    x[-fade:] *= np.linspace(1, 0, fade)[:, None]
    return x, round(start/RATE, 6), round(end/RATE, 6)


def main(root):
    parts = sorted(recordings(Path(root)), key=lambda p: p[:4])
    index = [[] for _ in range(7)]
    bank = bytearray()
    with TemporaryDirectory() as tmp, ThreadPoolExecutor(5) as pool:
        def encode(job):
            i, part = job
            x, start, end = prepare(part)
            # Seekable output writes gapless metadata on every independent clip.
            file = Path(tmp)/f'{i}.mp3'
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(RATE),
                            '-ac', str(x.shape[1]), '-i', '-', '-codec:a', 'libmp3lame', '-q:a', '4',
                            '-map_metadata', '-1', str(file)], input=x.astype('<f4').tobytes(), check=True)
            return file.read_bytes(), start, end

        for part, (clip, start, end) in zip(parts, pool.map(encode, enumerate(parts))):
            voice, key, upper, short = part[:4]
            index[voice].append([key, upper, int(short), len(bank), len(clip), start, end])
            bank.extend(clip)
    publish(index, bank)


def publish(index, bank):
    # Keep all takes for a key together. No shard crosses an instrument boundary.
    folder = OUT/'recordings'
    folder.mkdir(exist_ok=True)
    parts = []
    def emit(start, stop):
        data = bank[start:stop]
        digest = sha256(data).hexdigest()
        file = f'{digest[:16]}.bin'
        (folder/file).write_bytes(data)
        parts.append(dict(offset=start, bytes=len(data), sha256=digest, file=file))

    for rows in index:
        start = rows[0][3]
        for i, (key, _, _, offset, size, *_) in enumerate(rows):
            end = offset + size
            if i+1 == len(rows) or (rows[i+1][0] != key and end-start >= 192*1024):
                emit(start, end)
                start = end
    keep = {part['file'] for part in parts}
    for path in folder.glob('*.bin'):
        if path.name not in keep:
            path.unlink()
    meta = dict(bytes=len(bank), sha256=sha256(bank).hexdigest(), parts=parts)
    (OUT/'samples.mjs').write_text(
        '// Generated by samples.py. Each row is [key, maxVelocity, shortBow, byteOffset, bytes, loopStart, loopEnd].\n'
        'export const bank = '+json.dumps(meta)+';\nexport default [\n'+
        ',\n'.join('  '+json.dumps(rows, separators=(',', ':')) for rows in index)+'\n];\n', encoding='utf8')
    print(meta['sha256'], len(parts), [len(rows) for rows in index])


if __name__ == '__main__':
    main(*sys.argv[1:])
