// La luce dei luoghi: colori del sole, del cielo, della foschia e dell'acqua, uguali per barca, acqua e terra. Una riga di numeri per luogo e le funzioni GLSL che ne vengono fuori.
// Il Garda ha la sua, scritta in js/world.js, e non passa di qui: resta com'e' fino all'ultimo pixel.
const v3 = a => `vec3(${a.map(x => { const s = String(x); return /[.e]/.test(s) ? s : s + '.'; }).join(',')})`, f = x => (/[.e]/.test(String(x)) ? String(x) : x + '.');
// orizzonte, zenit, sfuma: cielo pulito (quanto in fretta sale all'azzurro pieno). velo: fascia chiara bassa, quanto e' alta e quanto conta, anche verso il sole. alone: sole nell'aria
// aria: quanta luce si perde per metro (per centomila), spesso: altezza dello strato di foschia. lontano, vicino: colore che l'aria mette davanti alle cose. verso: colore verso il sole
// terra: sole (radianza di un bianco messo di fronte) e luce del cielo dall'alto, di fianco, da sotto. barca: le stesse luci per i materiali di three.js
export const LUCI = {
  sanfrancisco: {
    orizzonte: [.56, .73, .87], zenit: [.050, .195, .510], sfuma: 2.7, velo: [.84, .875, .895], veloA: 8.5, veloK: [.42, .40], alone: [1, .92, .80], aloneK: [.15, .30, 1.3], disco: [1, .95, .86],
    aria: [4.6, 5.6, 7.2], spesso: 900, vicino: [.40, .56, .74], lontano: [.70, .785, .845], verso: [.99, .93, .82], versoK: .55, riempi: 3.6e-5,
    sole: [1.32, 1.17, .95], su: [.27, .36, .49], lato: [.20, .245, .30], giu: [.10, .13, .13], barca: { sole: 0xffecd2, forza: 3.35, cielo: 0xbfd6ee, acqua: 0x35564f, mezza: 1.2 },
    acqua: { fondo: [.0060, .0330, .0330], sss: [.022, .155, .120], sole: [1, .92, .76], chiara: [.085, .200, .200] }, fondale: [.0095, .0600, .0560],
  },
  nazare: {
    orizzonte: [.52, .71, .87], zenit: [.046, .190, .520], sfuma: 2.9, velo: [.86, .875, .87], veloA: 8.0, veloK: [.36, .46], alone: [1, .90, .74], aloneK: [.16, .32, 1.35], disco: [1, .94, .82],
    aria: [5.2, 6.0, 7.6], spesso: 700, vicino: [.42, .57, .73], lontano: [.72, .79, .835], verso: [1, .90, .74], versoK: .60, riempi: 4.2e-5,
    sole: [1.34, 1.14, .88], su: [.26, .35, .49], lato: [.20, .24, .29], giu: [.11, .14, .15], barca: { sole: 0xffe8c8, forza: 3.35, cielo: 0xbbd4f0, acqua: 0x2c5a62, mezza: 1.2 },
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
export const FOSCHIA = l => /* glsl */`
vec3 haze(vec3 c, vec3 V, float dist){ float s=max(dot(V,uSun),0.), z=max(V.y*dist,0.)/${f(l.spesso)}; float k=dist*(z>.01?(1.-exp(-z))/z:1.); vec3 T=exp(-k*${v3(l.aria)}*1e-5); vec3 h=mix(${v3(l.vicino)},${v3(l.lontano)},1.-exp(-k*${f(l.riempi)})); h=mix(h,${v3(l.verso)},pow(s,4.)*${f(l.versoK)}); return c*T+h*(1.-T); }`;
// luce sulle cose ferme: sole piu' cielo. o: quanto le prende il sole, ao: quanto cielo vedono
export const LUCE = l => /* glsl */`
vec3 cieloSu(vec3 n){ return n.y>0.?mix(${v3(l.lato)},${v3(l.su)},n.y):mix(${v3(l.lato)},${v3(l.giu)},-n.y); }
vec3 luce(vec3 al, vec3 n, float o, float ao){ return al*(${v3(l.sole)}*(max(dot(n,uSun),0.)*o)+cieloSu(n)*(ao*(1.+.35*max(dot(normalize(vec3(n.x,.0001,n.z)),normalize(vec3(uSun.x,0.,uSun.z))),0.)*(1.-abs(n.y))))); }`;
// i colori dell'acqua, scritti dentro lo shader di js/world.js. costa: quanto valgono le onde alte vicino a riva (p: posto in metri di gioco)
const SPENTE = 'mix(1.,smoothstep(-925.,-800.,p.x)*(1.-smoothstep(910.,1130.,p.x))*(1.-smoothstep(1185.,1335.,p.y)),uGr)', acqua = (l, costa) => ({ sole: v3(l.acqua.sole), fondo: v3(l.acqua.fondo), sss: v3(l.acqua.sss), chiara: v3(l.acqua.chiara), costa });
export const ACQUE = { garda: { sole: 'vec3(1.,.87,.66)', fondo: 'vec3(.0035,.030,.040)', sss: 'vec3(.012,.165,.150)', chiara: 'vec3(.10,.235,.262)', costa: SPENTE }, sanfrancisco: acqua(LUCI.sanfrancisco, '1.'), nazare: acqua(LUCI.nazare, '1.') };
