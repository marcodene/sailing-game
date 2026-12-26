#!/bin/bash
# Rifa' un velista da capo: corpo in MPFB 2, abiti, texture, file del gioco, .blend.
#   MPFB=/percorso/mpfb2 PY=/percorso/python ./fai.sh prodiere [lato pelle] [lato abiti] [raggi]
# MPFB: copia di github.com/makehumancommunity/mpfb2 (provata la 2.0.18). PY: un Python 3.13 con  pip install bpy==5.3.1 numpy scipy trimesh embreex opencv-python-headless
set -eo pipefail; QUI="$(cd "$(dirname "$0")" && pwd)"; CHI="${1:-prodiere}"; PY="${PY:-python3}"; T="${TMPDIR:-/tmp}/velista_$CHI"; : "${MPFB:?dove sta MPFB 2?}"; export MPFB
mkdir -p "$T/ext/user_default" "$T/config"; ln -sfn "$MPFB/src/mpfb" "$T/ext/user_default/mpfb"; export BLENDER_USER_EXTENSIONS="$T/ext" BLENDER_USER_CONFIG="$T/config"
"$PY" "$QUI/corpo.py" "$T/corpo.npz" "$QUI/$CHI.json" | grep '^corpo'
"$PY" "$QUI/bake.py" "$T/corpo.npz" "$T/fogli" "${2:-1024}" "${3:-2048}" "${4:-96}" | grep -v 'INFO\|WARN'
"$PY" "$QUI/esporta.py" "$T/fogli" "$QUI/../../data/$CHI.json" "Corpo da MakeHuman/MPFB 2 (makehumancommunity.org), CC0. Abiti e texture fatti per questo gioco."
for x in c n m; do cp "$T/fogli/T_$x.webp" "$QUI/../../data/${CHI}_p$x.webp"; cp "$T/fogli/C_$x.webp" "$QUI/../../data/${CHI}_a$x.webp"; done
"$PY" "$QUI/blend.py" "$T/fogli" "$QUI/$CHI.blend" | tail -1
