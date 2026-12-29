// La luce dei luoghi: colori del sole, del cielo, della foschia e dell'acqua, uguali per barca, acqua e terra. Una riga di numeri per luogo e le funzioni GLSL che ne vengono fuori.
// Il Garda ha la sua, scritta in js/world.js, e non passa di qui: resta com'e' fino all'ultimo pixel.
const v3 = a => `vec3(${a.map(x => { const s = String(x); return /[.e]/.test(s) ? s : s + '.'; }).join(',')})`, f = x => (/[.e]/.test(String(x)) ? String(x) : x + '.');
// La nebbia che entra dal Golden Gate: teloni fermi nel mondo, uno dietro l'altro, col bordo alto che ribolle e va col vento. Ogni cosa che si disegna (terra, ponte, acqua, cielo) si chiede quanti ne ha davanti: niente trasparenze da ordinare, e di qua dal ponte non costa niente.
// Coordinate di three.js: x est di gioco, z sud. Telone: posto, altezza media, quanto varia, quanto copre, da dove a dove
const TELONI = [[2330, 42, 50, .58, -1750, -250], [2760, 100, 74, .72, -2700, 250], [3300, 135, 95, .80, -5600, 900], [4300, 205, 125, .86, -9000, 1800], [6000, 265, 140, .92, -14000, 4800]];
const NEBBIA_SF = /* glsl */`
uniform float uOra;
float telo(float x,float y,float H,float A,float k){ float d=uOra*.0011; float a=texture2D(uNoise,vec2(x*.00031+d*.6+k*.37,k*.21+.1)).r, b=texture2D(uNoise,vec2(x*.0013+d*1.5+k*.11,y*.0021+k*.53-d*.4)).r, c=texture2D(uNoise,vec2(x*.0052+d*3.1,y*.0074-d*2.2+k*.7)).r; float top=H+A*((a-.5)*2.1+(b-.5)*1.1)+(c-.5)*46.; float s=16.+.30*H; return smoothstep(top+s*.35,top-s,y)*(.62+.55*b)*(.80+.4*c); }
vec4 banco(vec3 V,float dist){ vec3 O=cameraPosition; float a=0., L=0., W=0.; if(V.z>.02&&O.z+V.z*dist>2330.){
${TELONI.map(([z, H, A, K, x0, x1], i) => `  { float t=(${f(z)}-O.z)/V.z; if(t>0.&&t<dist){ vec3 p=O+V*t; if(p.y<${f(H + A * 2.2 + 60)}){ float q=telo(p.x,p.y,${f(H)},${f(A)},${f(i)})*${f(K)}*smoothstep(${f(x0 - 900)},${f(x0 + 500)},p.x)*smoothstep(${f(x1 + 700)},${f(x1 - 500)},p.x)*smoothstep(0.,${f(120 + i * 130)},dist-t); W=(1.-a)*q; L+=W*clamp(.42+p.y/${f(H + A * .6)}*.62,.35,1.12); a+=W; } } }`).join(' ')}
  }
  if(V.x>.05&&O.x+V.x*dist>5900.){ float t=(5900.-O.x)/V.x; if(t>0.&&t<dist){ vec3 p=O+V*t; if(p.y<640.){ float q=telo(p.z,p.y,335.,90.,9.)*.80*smoothstep(150.,1300.,p.z)*smoothstep(0.,420.,dist-t); W=(1.-a)*q; L+=W*clamp(.50+(p.y-150.)/330.*.62,.40,1.12); a+=W; } } }
  if(a<.003) return vec4(0.); L/=a; float s=max(dot(V,uSun),0.); vec3 c=mix(vec3(.56,.65,.73),vec3(1.02,1.03,1.02),clamp(L,0.,1.12))+vec3(1.,.93,.80)*pow(s,6.)*.38; return vec4(c,min(a,.985)); }`;
// Il pulviscolo di sale sopra i frangenti di Praia do Norte: vela la spiaggia e le dune dietro, basso e a folate. La curva della riva e' quella letta sull'ortofoto (tools/luoghi.py, RIVA_NZ)
const SALE_NZ = /* glsl */`
uniform float uOra;
vec4 banco(vec3 V,float dist){ if(dist>7000.) return vec4(0.); vec3 P=cameraPosition+V*dist; float y=-P.z; if(y>120.||P.x>-900.||P.y>70.) return vec4(0.); float q=(P.x+1335.5-.2032*y+1.404e-4*y*y)*.93, n=texture2D(uNoise,vec2(P.x*.0011+uOra*.0035,P.z*.0011+uOra*.0021)).r, m=texture2D(uNoise,vec2(P.z*.0043-uOra*.006,P.y*.011+uOra*.004)).r; float k=smoothstep(330.,60.,q)*exp(min(q,0.)/260.)*smoothstep(120.,-160.,y); float a=.46*k*exp(-max(P.y,0.)/(11.+16.*n))*(.45+1.1*m); float s=max(dot(V,uSun),0.); return vec4(vec3(.93,.965,.985)+vec3(.35,.30,.22)*pow(s,6.),clamp(a,0.,.8)); }`;
// orizzonte, zenit, sfuma: cielo pulito (quanto in fretta sale all'azzurro pieno). velo: fascia chiara bassa, quanto e' alta e quanto conta, anche verso il sole. alone: sole nell'aria
// aria: quanta luce si perde per metro (per centomila), spesso: altezza dello strato di foschia. lontano, vicino: colore che l'aria mette davanti alle cose. verso: colore verso il sole
// terra: sole (radianza di un bianco messo di fronte) e luce del cielo dall'alto, di fianco, da sotto; rimb: quel che rimanda in piu' sulle pareti il suolo al sole (solo case e ponti, la terra cotta ce l'ha gia'). barca: le stesse luci per i materiali di three.js
export const LUCI = {
  sanfrancisco: {
    nebbia: NEBBIA_SF, orizzonte: [.47, .76, 1.08], zenit: [.045, .205, .640], sfuma: 2.5, velo: [.96, 1.04, 1.10], veloA: 9.5, veloK: [.44, .38], alone: [1, .92, .80], aloneK: [.15, .30, 1.3], disco: [1, .95, .86],
    aria: [4.4, 5.4, 7.0], spesso: 900, vicino: [.42, .61, .83], lontano: [.77, .885, .985], verso: [1.03, .98, .88], versoK: .55, riempi: 3.6e-5,
    sole: [1.36, 1.21, .98], su: [.31, .42, .57], lato: [.265, .32, .385], giu: [.12, .155, .155], rimb: [.050, .036, .018], barca: { sole: 0xffecd2, forza: 3.35, cielo: 0xbfd6ee, acqua: 0x35564f, mezza: 1.2 },
    acqua: { fondo: [.0085, .0350, .0320], sss: [.030, .152, .108], sole: [1, .92, .76], chiara: [.100, .205, .195] }, fondale: [.0095, .0600, .0560],
  },
  nazare: {
    nebbia: SALE_NZ, orizzonte: [.57, .80, 1.02], zenit: [.056, .225, .620], sfuma: 2.9, velo: [.95, 1.0, 1.02], veloA: 8.0, veloK: [.36, .46], alone: [1, .90, .74], aloneK: [.16, .32, 1.35], disco: [1, .94, .82],
    aria: [5.2, 6.0, 7.6], spesso: 700, vicino: [.44, .62, .82], lontano: [.79, .895, .97], verso: [1.05, .96, .80], versoK: .60, riempi: 4.2e-5,
    sole: [1.38, 1.18, .91], su: [.30, .41, .57], lato: [.26, .315, .38], giu: [.13, .165, .18], rimb: [.065, .046, .024], barca: { sole: 0xffe8c8, forza: 3.35, cielo: 0xbbd4f0, acqua: 0x2c5a62, mezza: 1.2 },
    acqua: { fondo: [.0026, .0260, .0420], sss: [.010, .150, .160], sole: [1, .89, .70], chiara: [.085, .215, .250] }, fondale: [.0055, .0560, .0720],
  },
};
// cielo senza nuvole: stessa firma di quello del Garda (skyBase, cloudN)
export const CIELO = l => /* glsl */`
uniform vec3 uSun; uniform sampler2D uNoise; uniform float uLow;
vec3 skyBase(vec3 d){ float h=max(d.y,0.); float s=max(dot(d,uSun),0.);
  vec3 c=mix(${v3(l.orizzonte)},${v3(l.zenit)},1.-exp(-h*${f(l.sfuma)})); c=mix(c,${v3(l.velo)},exp(-h*${f(l.veloA)})*(${f(l.veloK[0])}+${f(l.veloK[1])}*pow(s,3.)));
  c+=${v3(l.alone)}*(pow(s,5.)*${f(l.aloneK[0])}+pow(s,40.)*${f(l.aloneK[1])}+pow(s,400.)*${f(l.aloneK[2])}); return c; }
float cloudN(vec2 p){ return texture2D(uNoise,p).r*.55+texture2D(uNoise,p*2.7+.3).r*.28+texture2D(uNoise,p*6.1+.7).r*.17; }`;
export const FOSCHIA = l => (l.nebbia || '') + /* glsl */`
vec3 aria(vec3 c, vec3 V, float dist){ float s=max(dot(V,uSun),0.), z=max(V.y*dist,0.)/${f(l.spesso)}; float k=dist*(z>.01?(1.-exp(-z))/z:1.); vec3 T=exp(-k*${v3(l.aria)}*1e-5); vec3 h=mix(${v3(l.vicino)},${v3(l.lontano)},1.-exp(-k*${f(l.riempi)})); h=mix(h,${v3(l.verso)},pow(s,4.)*${f(l.versoK)}); return c*T+h*(1.-T); }
vec3 haze(vec3 c, vec3 V, float dist){ c=aria(c,V,dist); ${l.nebbia ? 'vec4 n=banco(V,dist); c=mix(c,n.rgb,n.a); ' : ''}return c; }`;
// luce sulle cose ferme: sole piu' cielo. o: quanto le prende il sole, ao: quanto cielo vedono
export const LUCE = l => /* glsl */`
const vec3 SOLE=${v3(l.sole)};
vec3 cieloSu(vec3 n){ return n.y>0.?mix(${v3(l.lato.map((x, i) => +(x + l.rimb[i]).toFixed(4)))},${v3(l.su)},n.y):mix(${v3(l.lato.map((x, i) => +(x + l.rimb[i]).toFixed(4)))},${v3(l.giu)},-n.y); }
vec3 luce(vec3 al, vec3 n, float o, float ao){ return al*(SOLE*(max(dot(n,uSun),0.)*o)+cieloSu(n)*(ao*(1.+.35*max(dot(normalize(vec3(n.x,.0001,n.z)),normalize(vec3(uSun.x,0.,uSun.z))),0.)*(1.-abs(n.y))))); }`;
// i colori dell'acqua, scritti dentro lo shader di js/world.js. costa: quanto valgono le onde alte vicino a riva (p: posto in metri di gioco). riva: metri di schiuma contro la sabbia e contro la roccia. basso: l'orizzonte e' aperto e la terra ci sta come una striscia sottile e scura: dove il riflesso passa per l'orizzontale non deve pescarla, se no sulle creste chiare compaiono trattini scuri (sul Garda li' c'e' sempre montagna)
const SPENTE = 'mix(1.,smoothstep(-925.,-800.,p.x)*(1.-smoothstep(910.,1130.,p.x))*(1.-smoothstep(1185.,1335.,p.y)),uGr)', acqua = (l, costa) => ({ sole: v3(l.acqua.sole), fondo: v3(l.acqua.fondo), sss: v3(l.acqua.sss), chiara: v3(l.acqua.chiara), costa, basso: 1 });
export const ACQUE = { garda: { sole: 'vec3(1.,.87,.66)', fondo: 'vec3(.0035,.030,.040)', sss: 'vec3(.012,.165,.150)', chiara: 'vec3(.10,.235,.262)', costa: SPENTE }, sanfrancisco: { ...acqua(LUCI.sanfrancisco, '1.'), riva: [2.5, 3.5] }, nazare: { ...acqua(LUCI.nazare, '1.'), riva: [9, 13] } };
// il cielo di un luogo: base, cirri sottili, disco del sole, e davanti la nebbia se c'e'
export const VOLTA = l => /* glsl */`varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 c=skyBase(d); float s=max(dot(d,uSun),0.); vec2 p=d.xz/(max(d.y,0.)+.16);
  if(uLow<.5&&d.y>.02){ float a=cloudN(p*vec2(.050,.12)+.2), b=cloudN(p*vec2(.21,.052)+.63); float ci=smoothstep(.50,.90,a*.75+b*.25)*.42*smoothstep(.05,.40,d.y); c=mix(c,vec3(1.05,1.05,1.04)*(1.+.5*pow(s,8.)),ci); }
  c+=${v3(l.disco)}*smoothstep(.99965,.9999,dot(d,uSun))*18.; ${l.nebbia ? 'vec4 n=banco(d,60000.); c=mix(c,n.rgb,n.a); ' : ''}gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
