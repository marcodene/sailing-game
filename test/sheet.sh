#!/bin/bash
# sheet.sh out.jpg cols q1 q2 ... : scatta e monta
out=$1; cols=$2; shift 2; i=0; echo "[" > /tmp/s/j.json; files=""; for q in "$@"; do [ $i -gt 0 ] && echo "," >> /tmp/s/j.json; echo "[\"/tmp/s/p$i.jpg\",\"$q\",${W:-960},${H:-600}]" >> /tmp/s/j.json; files="$files /tmp/s/p$i.jpg"; i=$((i+1)); done; echo "]" >> /tmp/s/j.json
python3 test/shot.py /tmp/s/j.json 2>&1 | grep -v -i "agent-proxy\|google\|allowed\|README\|host you\|log: world\|^ *$\|404"
python3 - $out $cols $files <<'P'
import sys,cv2,numpy as np
o,c,f=sys.argv[1],int(sys.argv[2]),sys.argv[3:]; im=[cv2.imread(x) for x in f]; h,w=im[0].shape[:2]
while len(im)%c: im.append(np.zeros_like(im[0]))
S=np.vstack([np.hstack(im[i:i+c]) for i in range(0,len(im),c)]); k=min(1,1900/S.shape[1]); cv2.imwrite(o,cv2.resize(S,None,fx=k,fy=k,interpolation=cv2.INTER_AREA),[1,88])
P
