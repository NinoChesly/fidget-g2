# Fidget's embedder: a voice's print. POST /embed with 16 kHz 16-bit mono PCM (little-endian) as the body gives back
# {"print": [192 numbers], "secs": seconds of sound}, the speaker embedding of 3D-Speaker's ERes2Net (VoxCeleb, English) through
# sherpa-onnx, scaled to length 1. GET /health answers ok once the model is loaded. Nothing is logged or kept: each request's sound
# lives only while it is embedded.
import json, os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import numpy as np
import sherpa_onnx

MODEL = os.environ.get('MODEL', '/app/model.onnx')
PORT = int(os.environ.get('PORT', '8080'))
MAX_BYTES = 30 * 32000          # at most 30 s of sound in one request
MIN_BYTES = 8000                # at least a quarter of a second

extractor = sherpa_onnx.SpeakerEmbeddingExtractor(sherpa_onnx.SpeakerEmbeddingExtractorConfig(model=MODEL, num_threads=int(os.environ.get('THREADS', '1'))))


def embed(pcm: bytes) -> list:
    x = np.frombuffer(pcm[: len(pcm) & ~1], dtype='<i2').astype(np.float32) / 32768.0
    stream = extractor.create_stream()
    stream.accept_waveform(16000, x)
    stream.input_finished()
    e = np.array(extractor.compute(stream), dtype=np.float32)
    n = float(np.linalg.norm(e))
    return (e / n).tolist() if n > 0 else e.tolist()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # nothing is logged
        pass

    def reply(self, status: int, body: dict) -> None:
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header('content-type', 'application/json')
        self.send_header('content-length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == '/health':
            return self.reply(200, {'ok': True, 'dim': extractor.dim})
        self.reply(404, {'error': 'not found'})

    def do_POST(self):
        if self.path != '/embed':
            return self.reply(404, {'error': 'not found'})
        size = int(self.headers.get('content-length') or 0)
        if size < MIN_BYTES or size > MAX_BYTES:
            self.rfile.read(min(size, MAX_BYTES))
            return self.reply(400, {'error': 'sound must be 0.25 to 30 s'})
        pcm = self.rfile.read(size)
        self.reply(200, {'print': embed(pcm), 'secs': len(pcm) / 32000})


if __name__ == '__main__':
    ThreadingHTTPServer(('0.0.0.0', PORT), Handler).serve_forever()
