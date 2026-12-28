#!/usr/bin/env python3
"""Speak a list of lines with Qwen3-TTS, loading the model only once.

--jobs is a JSON file: [{"text": ..., "output": ...wav, "speaker": ..., "language": ..., "instruction": ...}]
Silence at both ends of every line is trimmed, so the video can time turns exactly.
"""
import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

parser = argparse.ArgumentParser()
parser.add_argument('--jobs', required=True)
parser.add_argument('--model', default='Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice')
args = parser.parse_args()
jobs = json.loads(Path(args.jobs).read_text())
cuda = torch.cuda.is_available()
model = Qwen3TTSModel.from_pretrained(args.model, device_map='cuda:0' if cuda else 'cpu',
                                      dtype=torch.bfloat16 if cuda else torch.float32, attn_implementation='sdpa')
for job in jobs:
    torch.manual_seed(job.get('seed', 11))
    wavs, rate = model.generate_custom_voice(text=job['text'], language=job['language'], speaker=job['speaker'],
                                             instruct=job['instruction'])
    wav = np.asarray(wavs[0], dtype=np.float32)
    loud = np.flatnonzero(np.abs(wav) > 0.012)
    pad = int(rate * 0.06)
    wav = wav[max(0, loud[0] - pad):loud[-1] + int(rate * 0.12)]
    output = Path(job['output'])
    output.parent.mkdir(parents=True, exist_ok=True)
    sf.write(output, wav, rate)
    print(f'{len(wav) / rate:5.2f}s  {job["text"]}', flush=True)
