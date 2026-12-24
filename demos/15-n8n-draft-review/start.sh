#!/bin/sh
set -eu
cd /lab
export N8N_ENCRYPTION_KEY="$(node -p "require('crypto').randomBytes(32).toString('hex')")"
n8n start >/tmp/init.log 2>&1 &
pid=$!
until node -e "fetch('http://127.0.0.1:5678/healthz/readiness').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; do
  kill -0 "$pid" || { tail /tmp/init.log; exit 1; }
  sleep 1
done
kill -TERM "$pid"
wait "$pid" || true
node workflow.mjs
n8n import:credentials --input=/tmp/mock-key.json
n8n import:workflow --input=/tmp/flows.json
n8n publish:workflow --id=MB15DraftReview1
n8n publish:workflow --id=MB15SilentReply1
n8n publish:workflow --id=MB15LastNodeTest
node fixture.mjs &
exec n8n start
