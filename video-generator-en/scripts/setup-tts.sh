#!/usr/bin/env bash
set -euo pipefail
python3.12 -m venv .venv-qwen
.venv-qwen/bin/python -m pip install --upgrade qwen-tts soundfile
.venv-qwen/bin/python -c "import torch; print('Torch:', torch.__version__, 'CUDA:', torch.cuda.is_available())"
