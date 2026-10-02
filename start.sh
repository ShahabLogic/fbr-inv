#!/usr/bin/env bash
# FBR Suite — one-command dev launcher
set -e
cd "$(dirname "$0")"

echo "== backend =="
if ! python3 -c "import django" 2>/dev/null; then
  pip install -r backend/requirements.txt
fi
(cd backend && python3 manage.py migrate --noinput && python3 manage.py runserver 0.0.0.0:8001) &
echo $! > .backend.pid

echo "== frontend =="
if [ ! -d frontend/node_modules ]; then
  (cd frontend && npm install)
fi
(cd frontend && HOSTNAME=0.0.0.0 npm run dev) &
echo $! > .frontend.pid

echo ""
echo "App:     http://localhost:3000  (login: admin / admin)"
echo "API:     http://localhost:8001/api"
echo "Stop:    kill \$(cat .backend.pid .frontend.pid)"
wait
