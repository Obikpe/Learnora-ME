FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/app
ENV INSPECTION_SHARED_ROOT=/shared

RUN apt-get update && apt-get install --yes --no-install-recommends util-linux && rm -rf /var/lib/apt/lists/* && \
    groupadd --gid 10001 inspector && useradd --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin inspector && \
    groupadd --gid 10002 parser-supervisor && useradd --uid 10002 --gid 10002 --no-create-home --shell /usr/sbin/nologin parser-supervisor

WORKDIR /app

COPY capstone-inspector/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir --disable-pip-version-check -r /app/requirements.txt

RUN mkdir -p /app/services /app/tests /shared/inbox /shared/processing /shared/outbox && \
    chown -R root:root /app && chmod -R a-w /app && \
    chown -R inspector:inspector /shared && \
    chmod 0711 /shared && \
    chmod 0770 /shared/inbox /shared/outbox && \
    chown root:parser-supervisor /shared/processing && \
    chmod 0771 /shared/processing

COPY --chown=root:root capstone-inspector/worker.py capstone-inspector/parser.py capstone-inspector/parse_once.py /app/
COPY --chown=root:root capstone-inspector/tests/ /app/tests/
COPY --chown=root:root backend-python/services/file_security.py /app/services/file_security.py
COPY --chown=root:root backend-python/services/capstone_document_evaluators.py /app/services/capstone_document_evaluators.py
COPY --chown=root:root backend-python/services/capstone_specialist_evaluators.py /app/services/capstone_specialist_evaluators.py

RUN chmod -R a-w /app

USER 10001:10001

CMD ["python", "/app/worker.py"]
