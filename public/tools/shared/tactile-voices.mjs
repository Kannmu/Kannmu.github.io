// Extracted by scripts/tools/tactile-field/extract-voices.mjs
const PRESETS = {
    ceramic: {
        duration: .185,
        gain: .43,
        cutoff: 5850,
        modes: [
            [
                780,
                .60,
                33
            ],
            [
                1875,
                .34,
                24
            ]
        ],
        noise: [
            .34,
            3.8,
            460,
            6900
        ]
    },
    metal: {
        duration: .46,
        gain: .35,
        cutoff: 7800,
        modes: [
            [
                515,
                .47,
                105
            ],
            [
                1140,
                .38,
                90
            ],
            [
                2045,
                .26,
                72
            ],
            [
                3317,
                .23,
                45
            ],
            [
                4995,
                .17,
                26
            ],
            [
                6860,
                .09,
                14
            ]
        ],
        noise: [
            .53,
            5,
            800,
            8800
        ]
    },
    wood: {
        duration: .115,
        gain: .43,
        cutoff: 2850,
        modes: [
            [
                195,
                .68,
                23
            ],
            [
                405,
                .36,
                16
            ],
            [
                682,
                .20,
                10
            ],
            [
                1150,
                .14,
                7
            ]
        ],
        noise: [
            .47,
            8,
            140,
            2800
        ]
    },
    glass: {
        duration: .265,
        gain: .32,
        cutoff: 9250,
        modes: [
            [
                1480,
                .56,
                49
            ],
            [
                2635,
                .29,
                61
            ],
            [
                4210,
                .23,
                38
            ],
            [
                5987,
                .15,
                23
            ],
            [
                7630,
                .10,
                14
            ]
        ],
        noise: [
            .23,
            2.8,
            1750,
            9800
        ]
    },
    silicone: {
        duration: .135,
        gain: .44,
        cutoff: 3400,
        modes: [
            [
                135,
                .23,
                19
            ],
            [
                428,
                .23,
                8
            ],
            [
                950,
                .15,
                6
            ]
        ],
        sweep: [
            455,
            106,
            .68,
            17
        ],
        noise: [
            .17,
            7,
            150,
            2100
        ]
    },
    'silicone-release': {
        duration: .097,
        gain: .32,
        cutoff: 3100,
        modes: [
            [
                295,
                .32,
                13
            ],
            [
                665,
                .22,
                8
            ],
            [
                1430,
                .08,
                5
            ]
        ],
        sweep: [
            220,
            500,
            .47,
            10
        ],
        noise: [
            .26,
            4,
            420,
            4000
        ]
    },
    switch: {
        duration: .083,
        gain: .38,
        cutoff: 6650,
        modes: [
            [
                365,
                .50,
                11
            ],
            [
                1110,
                .24,
                6
            ],
            [
                2580,
                .20,
                3.8
            ]
        ],
        noise: [
            .90,
            2.5,
            870,
            9300
        ],
        afterClick: [
            21,
            .29
        ]
    },
    'switch-release': {
        duration: .059,
        gain: .28,
        cutoff: 5900,
        modes: [
            [
                490,
                .45,
                8
            ],
            [
                1250,
                .19,
                5
            ],
            [
                3110,
                .19,
                3
            ]
        ],
        noise: [
            .75,
            2,
            570,
            7400
        ],
        afterClick: [
            16,
            .18
        ]
    },
    stone: {
        duration: .145,
        gain: .41,
        cutoff: 3250,
        modes: [
            [
                265,
                .55,
                21
            ],
            [
                663,
                .32,
                13
            ],
            [
                1140,
                .17,
                7
            ]
        ],
        noise: [
            .69,
            10,
            290,
            3710
        ],
        afterClick: [
            13,
            .15
        ]
    },
    spring: {
        duration: .32,
        gain: .34,
        cutoff: 5100,
        modes: [
            [
                328,
                .26,
                46
            ],
            [
                872,
                .19,
                33
            ],
            [
                1747,
                .14,
                21
            ]
        ],
        sweep: [
            465,
            208,
            .58,
            52,
            [
                28,
                93,
                34
            ]
        ],
        noise: [
            .46,
            4,
            420,
            4700
        ]
    }
};
function randomSequence(seed) {
    return ()=>{
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return (seed >>> 0) / 4294967296;
    };
}
function decay(rate, ms) {
    return Math.exp(-1000 / (rate * ms));
}
function pole(rate, hz) {
    return 1 - Math.exp(-2 * Math.PI * Math.min(hz, rate * .45) / rate);
}
function synthesize(context, preset, seed, pitch, tail) {
    const rate = Math.min(context.sampleRate, 48000);
    const length = Math.ceil(preset.duration * tail * rate);
    const buffer = context.createBuffer(1, length, rate);
    const samples = buffer.getChannelData(0);
    for (const [baseHz, gain, ms] of preset.modes){
        const hz = baseHz * pitch;
        if (hz >= rate * .45) continue;
        const omega = 2 * Math.PI * hz / rate;
        const damp = decay(rate, ms * tail);
        const recurrence = 2 * Math.cos(omega) * damp;
        const square = damp * damp;
        let previous = 0;
        let current = gain * Math.sin(omega) * damp;
        for(let i = 1; i < length; i++){
            samples[i] += current;
            const next = recurrence * current - square * previous;
            previous = current;
            current = next;
        }
    }
    if (preset.sweep) {
        const [from, to, gain, ms, wobble] = preset.sweep;
        const glide = decay(rate, 7);
        const damp = decay(rate, ms * tail);
        const radians = 2 * Math.PI / rate;
        const wobbleStep = (wobble?.[0] ?? 0) * radians;
        const wobbleDecay = wobble ? decay(rate, wobble[2] * tail) : 0;
        let wobbleDepth = wobble?.[1] ?? 0;
        let phase = 0;
        let bend = from - to;
        let amplitude = gain;
        for(let i = 0; i < length; i++){
            samples[i] += Math.sin(phase) * amplitude;
            const flutter = wobble ? Math.sin(i * wobbleStep) * wobbleDepth : 0;
            phase += (to + bend + flutter) * pitch * radians;
            bend *= glide;
            wobbleDepth *= wobbleDecay;
            amplitude *= damp;
        }
    }
    const rng = randomSequence(seed);
    const [noiseGain, noiseMs, lowCut, highCut] = preset.noise;
    const lowPole = pole(rate, lowCut);
    const highPole = pole(rate, highCut);
    const noiseDecay = decay(rate, noiseMs);
    const extraFrame = preset.afterClick ? Math.round(rate * preset.afterClick[0] / 1000) : -1;
    const attack = Math.max(1, Math.round(rate * .00045));
    const fade = Math.max(1, Math.round(rate * .012));
    let slow = 0;
    let fast = 0;
    let envelope = noiseGain;
    let peak = 0;
    for(let i = 0; i < length; i++){
        const white = 2 * rng() - 1;
        slow += (white - slow) * lowPole;
        fast += (white - fast) * highPole;
        if (i === extraFrame) envelope += noiseGain * (preset.afterClick?.[1] ?? 0);
        const edge = Math.min(1, i / attack, (length - 1 - i) / fade);
        const sample = (samples[i] + (fast - slow) * envelope) * edge;
        envelope *= noiseDecay;
        samples[i] = sample;
        peak = Math.max(peak, Math.abs(sample));
    }
    const scale = peak > 0 ? .9 / peak : 0;
    for(let i = 0; i < length; i++)samples[i] *= scale;
    return buffer;
}
export { PRESETS, synthesize };
