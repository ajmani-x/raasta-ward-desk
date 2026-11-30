"""Private CPU speech worker. Accept short, bounded audio clips; keep no recording."""
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
import logging
import os
from threading import BoundedSemaphore
from urllib.parse import parse_qs, urlsplit

import av
from faster_whisper import WhisperModel
import numpy as np

MAX_BYTES = 6 * 1024 * 1024
SAMPLE_RATE = 16000
MAX_SECONDS = 30
MODEL_ID = 'Systran/faster-whisper-small'
MODEL_REVISION = '536b0662742c02347bc0e980a01041f333bce120'


class InvalidAudio(ValueError):
    pass


def samples_from_clip(data):
    """Decode in memory, enforcing the time limit on decoded frames as well as bytes."""
    samples = []
    count = 0
    # Bound demuxer selection: accept self-contained browser recording formats only.
    if data.startswith(b'RIFF') and data[8:12] == b'WAVE':
        fmt = 'wav'
    elif data.startswith(b'\x1a\x45\xdf\xa3'):
        fmt = 'matroska'
    elif data.startswith(b'OggS'):
        fmt = 'ogg'
    elif data[4:8] in (b'ftyp', b'moov'):
        fmt = 'mov'
    else:
        raise InvalidAudio('Unsupported audio. Record again using WAV, WebM, Ogg or MP4.')
    try:
        with closing(av.open(BytesIO(data), format=fmt, options={'protocol_whitelist': 'pipe'})) as container:
            if not container.streams.audio:
                raise InvalidAudio('No sound track was found.')
            resampler = av.AudioResampler(format='flt', layout='mono', rate=SAMPLE_RATE)
            for frame in container.decode(container.streams.audio[0]):
                if frame.samples / max(frame.sample_rate, 1) > MAX_SECONDS:
                    raise InvalidAudio('Please record no more than 30 seconds at a time.')
                frame.pts = None
                for out in resampler.resample(frame):
                    count += out.samples
                    if count > MAX_SECONDS * SAMPLE_RATE:
                        raise InvalidAudio('Please record no more than 30 seconds at a time.')
                    samples.append(out.to_ndarray().ravel())
            for out in resampler.resample(None):
                count += out.samples
                samples.append(out.to_ndarray().ravel())
    except (av.FFmpegError, ZeroDivisionError, OverflowError) as exc:
        raise InvalidAudio('The recording could not be decoded. Please try again.') from exc
    if count > MAX_SECONDS * SAMPLE_RATE:
        raise InvalidAudio('Please record no more than 30 seconds at a time.')
    if count < int(.2 * SAMPLE_RATE):
        raise InvalidAudio('No clear speech was heard. Please repeat the observation.')
    audio = np.concatenate(samples)
    if not np.isfinite(audio).all() or np.max(np.abs(audio)) < .001:
        raise InvalidAudio('No clear speech was heard. Please repeat the observation.')
    return audio


def recognize(model, data, language):
    audio = samples_from_clip(data)
    segments, info = model.transcribe(audio, language=None if language == 'auto' else language,
                                      task='transcribe', beam_size=3, condition_on_previous_text=False,
                                      vad_filter=True, vad_parameters={'min_silence_duration_ms': 500})
    text = ' '.join(s.text.strip() for s in segments).strip()
    if not text:
        raise InvalidAudio('No clear speech was heard. Please repeat the observation.')
    return {'text': text, 'language': info.language, 'engine': 'faster-whisper'}


class SpeechHandler(BaseHTTPRequestHandler):
    server_version = 'RaastaSpeech/1'

    def setup(self):
        super().setup()
        self.connection.settimeout(45)

    def respond(self, status, payload):
        encoded = json.dumps(payload, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(encoded)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        if urlsplit(self.path).path == '/health':
            return self.respond(200, {'available': True, 'engine': 'faster-whisper'})
        self.respond(404, {'error': 'Route not found.'})

    def do_POST(self):
        path = urlsplit(self.path)
        if path.path != '/transcribe':
            return self.respond(404, {'error': 'Route not found.'})
        language = parse_qs(path.query).get('lang', ['auto'])[0]
        if language not in {'auto', 'en', 'hi'}:
            return self.respond(400, {'error': 'Language must be auto, en or hi.'})
        try:
            size = int(self.headers.get('Content-Length', ''))
        except ValueError:
            return self.respond(411, {'error': 'Specify the recording length.'})
        if not 0 < size <= MAX_BYTES:
            return self.respond(413, {'error': 'Record a clip smaller than 6 MiB.'})
        if not self.server.slot.acquire(blocking=False):
            return self.respond(429, {'error': 'Speech worker is busy. Please try again.'})
        try:
            data = self.rfile.read(size)
            if len(data) != size:
                raise InvalidAudio('The recording did not finish uploading.')
            result = recognize(self.server.model, data, language)
        except (InvalidAudio, ValueError) as exc:
            return self.respond(422, {'error': str(exc)})
        except TimeoutError:
            return self.respond(408, {'error': 'Recording upload timed out.'})
        except Exception:
            logging.exception('Speech recognition failed')
            return self.respond(503, {'error': 'Speech worker could not process this recording.'})
        finally:
            self.server.slot.release()
        self.respond(200, result)


def main():
    model_path = os.environ.get('WHISPER_MODEL', MODEL_ID)
    model = WhisperModel(model_path, device='cpu', compute_type='int8',
                         revision=MODEL_REVISION if model_path == MODEL_ID else None,
                         download_root=os.environ.get('WHISPER_CACHE', '/models'), cpu_threads=2)
    with ThreadingHTTPServer((os.environ.get('SPEECH_BIND', '0.0.0.0'), int(os.environ.get('SPEECH_PORT', '8091'))), SpeechHandler) as server:
        server.model = model
        server.slot = BoundedSemaphore(1)
        print('Local multilingual speech worker ready.', flush=True)
        server.serve_forever()


if __name__ == '__main__':
    main()
