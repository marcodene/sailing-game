#!/bin/sh
# lontano.sh GIRO_MS PERDITA_% [argomenti di pagine.py]: servitore, cavo finto e due pagine vere del gioco, tutto in uno spazio di rete isolato. PY: un Python con pyroute2 e playwright
cd "$(dirname "$0")"; G=$1; P=$2; shift 2; PY=${PY:-python3}
exec unshare -n $PY cavo.py $G ${GB:-$G} 2 $P -- sh -c 'HOST=0.0.0.0 PORTA=8151 node ../../server/node.mjs >/dev/null 2>&1 & S=$!; sleep 1; '"$PY"' pagine.py --a http://10.9.0.11:8151 --b http://10.9.0.12:8151 "$@"; E=$?; kill $S; exit $E' sh "$@"
