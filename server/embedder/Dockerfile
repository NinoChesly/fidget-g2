# Fidget's embedder (server.py): sherpa-onnx with 3D-Speaker's ERes2Net (VoxCeleb, English, 26.5 MB, Apache License 2.0), fetched
# from sherpa-onnx's release at build time and checked by its SHA-256; the packages are pinned. One process, not root.
FROM python:3.12-slim
RUN pip install --no-cache-dir sherpa-onnx==2.0.3 numpy==2.3.5 && useradd --system --uid 10001 --no-create-home embedder
ADD --checksum=sha256:c4947caf150b8502fdd75bbe4089b971ab1ec42e90ee3ba547faca2cde44d9ee https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/3dspeaker_speech_eres2net_sv_en_voxceleb_16k.onnx /app/model.onnx
COPY server.py /app/server.py
RUN chmod 0444 /app/model.onnx /app/server.py
USER embedder
ENV MODEL=/app/model.onnx PORT=8080 PYTHONUNBUFFERED=1
EXPOSE 8080
CMD ["python", "/app/server.py"]
