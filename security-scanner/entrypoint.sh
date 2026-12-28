#!/bin/sh
set -eu

mkdir -p /run/clamav /var/log/clamav /var/lib/clamav
chown -R clamav:clamav /run/clamav /var/log/clamav /var/lib/clamav

# A fresh signature database is required before the scanner is considered ready.
freshclam --stdout --no-warnings
freshclam --daemon --checks=12 --log=/var/log/clamav/freshclam.log &

clamd --config-file=/etc/clamav/clamd.conf &

ready=0
i=0
while [ "$i" -lt 90 ]; do
  if python -c "import socket; s=socket.create_connection(('127.0.0.1',3310),2); s.sendall(b'zPING\\0'); r=s.recv(32); s.close(); raise SystemExit(0 if b'PONG' in r else 1)" 2>/dev/null; then
    ready=1
    break
  fi
  i=$((i + 1))
  sleep 2
done

if [ "$ready" -ne 1 ]; then
  echo "ClamAV did not become ready; refusing to start the scanning API." >&2
  exit 1
fi

exec uvicorn app:app --host 0.0.0.0 --port "${PORT:-8080}" --workers 1 --timeout-keep-alive 10
