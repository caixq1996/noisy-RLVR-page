#!/bin/bash
# Python environment for the explainer video (CPU only). Run from the folder that holds this script.
# English Kokoro TTS needs spaCy's en_core_web_sm; torch 2.15 keeps spaCy's optional transformer plugin importable.
set -e
python3.11 -m venv venv
. venv/bin/activate
pip install --index-url https://download.pytorch.org/whl/cpu "torch==2.15.0"
pip install numpy scipy soundfile imageio-ffmpeg "kokoro>=0.9.4" "misaki[en]>=0.9.4" playwright==1.66.0
pip install https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl
python -c "import torch, kokoro, misaki, imageio_ffmpeg, soundfile, spacy, en_core_web_sm, playwright; print('ok')"
