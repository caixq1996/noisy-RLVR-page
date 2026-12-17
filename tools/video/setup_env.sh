#!/bin/bash
# Separate venv for the noisy-RLVR explainer (English Kokoro TTS needs spaCy's en_core_web_sm). CPU only.
set -e
ROOT=/data1/rkp00052/rku00084/project-pages/noisy-RLVR-video
UVDIR=/data1/rkp00052/rku00084/giil-mirror/uv
export UV_PYTHON_INSTALL_DIR=$UVDIR/python UV_CACHE_DIR=/data1/rkp00052/rku00084/videos/.uvcache
cd $ROOT
[ -d venv ] || $UVDIR/uv venv -q -p 3.11 venv
. venv/bin/activate
$UVDIR/uv pip install -q --index-url https://download.pytorch.org/whl/cpu "torch==2.15.0"
$UVDIR/uv pip install -q numpy scipy soundfile imageio-ffmpeg "kokoro>=0.9.4" "misaki[en]>=0.9.4" playwright==1.66.0 pymupdf
$UVDIR/uv pip install -q https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl
python -c "import torch, kokoro, misaki, imageio_ffmpeg, soundfile, spacy, en_core_web_sm, playwright; print('torch', torch.__version__); print('ffmpeg', imageio_ffmpeg.get_ffmpeg_exe())"
echo SETUP_DONE
