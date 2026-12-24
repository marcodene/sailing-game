#!/bin/sh
# flotta.sh GIRO_MS PERDITA_% N_FINTI SEC [foto]
cd "$(dirname "$0")"; PY=${PY:-python3}; exec unshare -n $PY cavo.py $1 $1 2 $2 -- sh -c 'HOST=0.0.0.0 node ../server-node.mjs >/dev/null 2>&1 & S=$!; sleep 1; '"$PY"' flotta.py http://10.9.0.11:8151 http://10.9.0.12:8151 '"$3 $4 $5"'; E=$?; kill $S; exit $E'
