#!/bin/bash
# shots.sh out.jpg cols nomi...
out=$1; c=$2; shift 2; python3 test/scenes.py /tmp/s/m.json "$@"; python3 test/play.py /tmp/s/m.json 2>&1 | grep -v "agent-proxy\|google\|allowed\|README\|host \|connections through"
python3 - $out $c "$@" <<'P'
import sys,cv2,numpy as np
o,c,n=sys.argv[1],int(sys.argv[2]),sys.argv[3:]; im=[cv2.imread(f'/tmp/s/{x}.jpg') for x in n]
while len(im)%c: im.append(np.zeros_like(im[0]))
S=np.vstack([np.hstack(im[i:i+c]) for i in range(0,len(im),c)]); k=min(1,1950/S.shape[1]); cv2.imwrite(o,cv2.resize(S,None,fx=k,fy=k,interpolation=cv2.INTER_AREA),[1,88])
P
