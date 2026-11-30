FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 RAASTA_DB=/app/data/raasta.sqlite PORT=8765
RUN useradd -m -u 10001 raasta && mkdir -p /app/data && chown raasta /app/data
COPY server.py ward.py ./
COPY static/ static/
USER raasta
EXPOSE 8765
CMD ["python","server.py"]
