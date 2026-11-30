"""Rebuild two synthetic example clips from pinned Kokoro assets. See README.md."""
import argparse
import ctypes as C
import json
from pathlib import Path
import wave

import espeakng_loader
import numpy as np
import onnxruntime as ort

ROOT = Path(__file__).resolve().parents[1] / 'static' / 'audio'
SAMPLES = {
    'en': ('en-us', 'af_heart', 'At the bridge behind the milk booth, two bikes crossed. A van turned back.'),
    'hi': ('hi', 'hf_alpha', 'दूध के बूथ के पीछे वाले पुल से दो बाइक निकल गईं। एक वैन वापस मुड़ गई।'),
}


def phonemes(lib, voice, text):
    if lib.espeak_SetVoiceByName(voice.encode()):
        raise RuntimeError(f'Voice was unavailable: {voice}')
    source = C.c_char_p(text.encode())
    parts = []
    while source.value:
        ipa = lib.espeak_TextToPhonemes(C.byref(source), 1, 2)
        if not ipa:
            break
        parts.append(ipa.decode().strip())
    return ', '.join(parts)


def main():
    p = argparse.ArgumentParser()
    p.add_argument('models', type=Path, help='Directory with model_quantized.onnx, tokenizer.json, af_heart.bin, hf_alpha.bin')
    p.add_argument('--output', type=Path, default=ROOT)
    args = p.parse_args()
    lib = espeakng_loader.load_library()
    if lib.espeak_Initialize(2, 0, str(Path(espeakng_loader.get_data_path()).parent).encode(), 0) <= 0:
        raise RuntimeError('Could not initialize phonemizer')
    lib.espeak_TextToPhonemes.restype = C.c_char_p
    vocab = json.loads((args.models / 'tokenizer.json').read_text())['model']['vocab']
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    session = ort.InferenceSession(str(args.models / 'model_quantized.onnx'), options, providers=['CPUExecutionProvider'])
    args.output.mkdir(parents=True, exist_ok=True)
    for lang, (voice, style, text) in SAMPLES.items():
        ipa = phonemes(lib, voice, text).replace('tʃ', 'ʧ').replace('dʒ', 'ʤ')
        tokens = [vocab[c] for c in ipa if c in vocab]
        styles = np.fromfile(args.models / f'{style}.bin', dtype=np.float32).reshape(-1, 256)
        result, *_ = session.run(None, {
            'input_ids': np.array([[0, *tokens, 0]], dtype=np.int64),
            'style': styles[len(tokens)].reshape(1, 256),
            'speed': np.array([1.0], dtype=np.float32),
        })
        pcm = np.clip(result.ravel(), -1, 1)
        with wave.open(str(args.output / f'report-{lang}.wav'), 'wb') as out:
            out.setparams((1, 2, 24000, 0, 'NONE', 'not compressed'))
            out.writeframes((pcm * 32767).astype('<i2').tobytes())
    lib.espeak_Terminate()


if __name__ == '__main__':
    main()
