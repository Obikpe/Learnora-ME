FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends clamav clamav-daemon clamav-freshclam \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY app.py /app/app.py
COPY clamd.conf /etc/clamav/clamd.conf
COPY entrypoint.sh /app/entrypoint.sh

RUN pip install --no-cache-dir fastapi==0.115.12 uvicorn==0.34.2 \
    && chmod +x /app/entrypoint.sh \
    && mkdir -p /run/clamav /var/log/clamav /var/lib/clamav \
    && chown -R clamav:clamav /run/clamav /var/log/clamav /var/lib/clamav

EXPOSE 8080
CMD ["/app/entrypoint.sh"]
