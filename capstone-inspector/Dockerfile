FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/app
ENV INSPECTION_SHARED_ROOT=/shared

RUN groupadd --gid 10001 inspector && useradd --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin inspector

WORKDIR /app

COPY capstone-inspector/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir --disable-pip-version-check -r /app/requirements.txt

RUN mkdir -p /app/services /app/tests /shared/inbox /shared/processing /shared/outbox && \
    chown -R inspector:inspector /app /shared && \
    chmod 0711 /shared && \
    chmod 0770 /shared/inbox /shared/outbox && \
    chown root:root /shared/processing && \
    chmod 0701 /shared/processing

COPY --chown=inspector:inspector capstone-inspector/worker.py capstone-inspector/parser.py capstone-inspector/parse_once.py /app/
COPY --chown=inspector:inspector capstone-inspector/tests/ /app/tests/
COPY --chown=inspector:inspector backend-python/services/file_security.py /app/services/file_security.py
COPY --chown=inspector:inspector backend-python/services/capstone_document_evaluators.py /app/services/capstone_document_evaluators.py
COPY --chown=inspector:inspector backend-python/services/capstone_specialist_evaluators.py /app/services/capstone_specialist_evaluators.py

USER 10001:10001

CMD ["python", "/app/worker.py"]
