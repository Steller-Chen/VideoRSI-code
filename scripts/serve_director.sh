#!/usr/bin/env bash
# Serves the VideoRSI director with vLLM on 127.0.0.1:${PORT:-8000} (OpenAI-compatible API for Codex CLI).
#   MODEL_PATH  local directory of the director weights (required)
#   TP          tensor-parallel size, i.e. the number of GPUs to use (default 1)
set -euo pipefail
: "${MODEL_PATH:?set MODEL_PATH to the director weights}"
exec vllm serve "$MODEL_PATH" \
  --served-model-name videorsi-director --host 127.0.0.1 --port "${PORT:-8000}" \
  --tensor-parallel-size "${TP:-1}" --max-model-len 131072 \
  --reasoning-parser qwen3 --enable-auto-tool-choice --tool-call-parser qwen3_coder
