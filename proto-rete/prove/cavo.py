# Un cavo con ritardo, irregolarita' e pacchetti persi, dentro uno spazio di rete isolato: TCP e' quello vero di Linux e ritrasmette davvero.
# unshare -n python3 cavo.py GIRO_MS_A GIRO_MS_B IRREG_MS PERDITA_% -- comando...   (serve pyroute2)
# Chi si collega a 10.9.0.11 passa dal cavo A, chi si collega a 10.9.0.12 dal cavo B; il servitore ascolta su 10.9.0.1.
import fcntl, heapq, os, random, select, socket, struct, subprocess, sys, threading, time
from pyroute2 import IPRoute
i = sys.argv.index('--'); ga, gb, irr, per = [float(v) for v in sys.argv[1:i]]; cmd = sys.argv[i + 1:]; GIRO = {1: ga, 2: gb}
tun = os.open('/dev/net/tun', os.O_RDWR); fcntl.ioctl(tun, 0x400454ca, struct.pack('16sH', b'cavo0', 0x0001 | 0x1000))
ip = IPRoute(); ip.link('set', index=ip.link_lookup(ifname='lo')[0], state='up'); k = ip.link_lookup(ifname='cavo0')[0]; ip.addr('add', index=k, address='10.9.0.1', prefixlen=24); ip.link('set', index=k, state='up', mtu=1500)
W = lambda a: struct.unpack('!HH', a); somma = lambda c, v, n: ((lambda s: ~((s & 0xffff) + (s >> 16)) & 0xffff)((lambda s: (s & 0xffff) + (s >> 16))((~c & 0xffff) + sum(~x & 0xffff for x in v) + sum(n))))
R = random.Random(4); coda, ult, n, CONTI, fermo = [], {}, 0, {}, False
def gira():
    global n
    while not fermo:
        t = time.monotonic(); att = max(0, coda[0][0] - t) if coda else .2; r, _, _ = select.select([tun], [], [], min(att, .2)); t = time.monotonic()
        while coda and coda[0][0] <= t: os.write(tun, heapq.heappop(coda)[2])
        if not r: continue
        p = bytearray(os.read(tun, 65536))
        if p[0] >> 4 != 4 or p[16:19] != b'\x0a\x09\x00': continue
        d = p[19]; su = 10 < d < 100; c = d - 10 if su else d - 110
        if c not in GIRO: continue
        q = CONTI.setdefault((c, su), [0, 0, 0]); q[0] += 1; q[1] += len(p)
        if R.random() * 100 < per: q[2] += 1; continue
        v = W(p[12:16]) + W(p[16:20]); p[12:16] = bytes((10, 9, 0, 110 + c if su else 10 + c)); p[16:20] = b'\x0a\x09\x00\x01'; w = W(p[12:16]) + W(p[16:20]); h = (p[0] & 15) * 4
        p[10:12] = struct.pack('!H', somma(struct.unpack('!H', p[10:12])[0], v, w))
        o = h + (16 if p[9] == 6 else 6)
        if p[9] in (6, 17) and struct.unpack('!H', p[o:o + 2])[0]: p[o:o + 2] = struct.pack('!H', somma(struct.unpack('!H', p[o:o + 2])[0], v, w))
        a = max(t + (GIRO[c] / 2 + abs(R.gauss(0, irr))) / 1000, ult.get((c, su), 0)); ult[(c, su)] = a; n += 1; heapq.heappush(coda, (a, n, bytes(p)))
T = threading.Thread(target=gira, daemon=True); T.start(); t0 = time.monotonic(); e = subprocess.call(cmd); dt = time.monotonic() - t0; fermo = True
for (c, su), (np, b, x) in sorted(CONTI.items()): print(f'  cavo {"AB"[c - 1]} {"giocatore->servitore" if su else "servitore->giocatore"}: {np / dt:.0f} pacchetti/s, {b / dt:.0f} B/s con testate IP e TCP, persi {x} su {np}')
sys.exit(e)
