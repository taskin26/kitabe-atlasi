// Gemini ile yazıt okuma (Kitabe'nin motoru)
import { Capacitor, CapacitorHttp } from '@capacitor/core';

export const VARSAYILAN_MODEL = 'gemini-3.5-flash-lite';
// Ücretsiz kullanımda Flash-Lite modellerinin günlük hakkı çok daha geniş.
// Seçilen model dolarsa ya da bulunamazsa sıradakiler denenir.
export const YEDEK_MODELLER = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
const zincir = model => [model, ...YEDEK_MODELLER].filter((m, i, d) => m && d.indexOf(m) === i);
async function modelleDene(anahtar, model, govde, sure) {
  let son;
  for (const m of zincir(model)) {
    const r = await istekTekrarli(adres(m), anahtar, govde, sure);
    if (r.ok) return { r, model: m };
    son = { kod: 'http', durum: r.status, mesaj: r.j?.error?.message || '' };
    if (r.status !== 429 && r.status !== 404) throw son; // anahtar hatası vb.: diğer modeller de aynı sonucu verir
  }
  throw son;
}
export const DILLER = [['oto', 'Otomatik'], ['osm', 'Osmanlıca'], ['lat', 'Latince'], ['grc', 'Antik Yunanca'], ['byz', 'Bizans Yunancası']];
const DIL_ADI = { oto: 'dili kendin belirle (Osmanlı Türkçesi, Arapça, Farsça, Latince, Antik Yunanca, Bizans Yunancası veya başka)', osm: 'Osmanlı Türkçesi (Arap harfli; Arapça/Farsça ibareler içerebilir)', lat: 'Latince', grc: 'Antik Yunanca', byz: 'Bizans (Orta Çağ) Yunancası' };

export function istem(dil, trans, gorunen) {
  return `Sen tarihî yazıtlar ve belgeler konusunda uzman bir epigraf ve paleografsın. Ekteki fotoğraftaki yazıyı oku.
Yazının dili: ${DIL_ADI[dil] || DIL_ADI.oto}.
Kurallar:
- Uydurma yapma. Okuyamadığın harf ya da kelimeleri özgün metinde ve okunuşta [?] ile, kırık/eksik kısımları [...] ile göster.
${gorunen
  ? '- YALNIZCA fotoğrafta gerçekten görünen harfleri oku. Yazıt bilinen bir esere benzese bile ezberinden ya da başka kaynaklardan tamamlama YAPMA; görünmeyen her yeri [?] veya [...] olarak bırak. Çeviriyi yalnızca okunan kısma göre yap. Eksik yerlerin olası anlamını istersen açıklamada "olası" diye ayrıca belirt.'
  : '- Kırık ya da eksik yerleri epigrafi kurallarına göre tamamlayabilirsin, ama tamamladığın her yeri özgün metinde ve okunuşta köşeli parantez [ ] içinde göster ve belirsiz listesinde belirt.'}
- Tahmin ettiğin okumaları "belirsiz" listesinde açıkça belirt.
- Tarih geçiyorsa (Hicri, Rumi, Roma konsüllük yılı, Bizans endiksiyonu, dünya yılı vb.) Miladi karşılığını ver.
- Kısaltmaları (ör. Latincede IMP, COS) açıklamada aç.
- Türkçe yaz; çeviri sade, günümüz Türkçesiyle ve kolay anlaşılır olsun.
Yalnızca şu alanları içeren JSON döndür:
{"bulundu": fotoğrafta okunacak yazı varsa true yoksa false,
 "dil": "yazının dili",
 "tur": "kitabe, mezar taşı, belge, mektup, sikke, el yazması, tapu, diğer…",
 "yazi": "yazı türü/hat (ör. nesih, sülüs, talik, rika, divani; kapital, unsiyal…)",
 "ozgun": "yazının özgün alfabesiyle, satır satır",
 "transkripsiyon": ${trans ? '"Latin harfleriyle okunuşu, satır satır (Osmanlıcada yaygın transkripsiyon harfleriyle)"' : '"" (boş bırak)'},
 "ceviri": "günümüz Türkçesiyle anlamı",
 "aciklama": "2-5 cümle: ne olduğu, kim için/kim tarafından, ne zaman, ilginç bir not",
 "tarih": "Miladi tarih ya da dönem tahmini, bilinmiyorsa boş",
 "guven": "yüksek | orta | düşük",
 "belirsiz": ["emin olunamayan yerler hakkında kısa notlar"],
 "eser_mi": fotoğraftaki nesne taşınır ya da taşınmaz bir tarihî eser ise (taş yazıt, kitabe, mezar taşı, stel, lahit, mil taşı, sikke, mozaik vb.) true; kâğıt aile belgesi, mektup, tapu, kitap sayfası ya da modern bir kopya ise false,
 "bilinen": "bu yazıtın yayımlanmış/kayıtlı bilinen bir eser olduğundan eminsen 'evet', değilsen 'bilinmiyor'",
 "bilinen_not": "bilinen bir eserse kısaca hangisi olduğu (yeri, müzesi ya da yayın adı); değilse boş"}`;
}

export async function kucult(blob, max = 2000, kalite = .88) {
  const bmp = await createImageBitmap(blob);
  const o = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * o); c.height = Math.round(bmp.height * o);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', kalite));
}
export const base64 = blob => new Promise((r, j) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.onerror = j; f.readAsDataURL(blob); });
export const dataUrl = async blob => 'data:image/jpeg;base64,' + await base64(blob);

// Veritabanına sığacak boyutta fotoğraf: önce 1400 px, gerekirse küçülterek
export async function atlasFotosu(blob) {
  for (const [m, k] of [[1400, .8], [1200, .72], [1000, .65], [800, .6]]) {
    const u = await dataUrl(await kucult(blob, m, k));
    if (u.length <= 850000) return u;
  }
  return dataUrl(await kucult(blob, 640, .55));
}

function jsonBul(t) {
  const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw { kod: 'json' };
  return JSON.parse(s.slice(a, b + 1));
}

async function istek(url, anahtar, govde, sure) {
  if (Capacitor.isNativePlatform()) {
    try {
      const r = await CapacitorHttp.request({ url, method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': anahtar }, data: govde, connectTimeout: 20000, readTimeout: sure });
      let j = r.data; if (typeof j === 'string') { try { j = JSON.parse(j); } catch { j = null; } }
      return { ok: r.status >= 200 && r.status < 300, status: r.status, j };
    } catch (e) { throw { kod: /timeout|timed out/i.test(String(e?.message)) ? 'zaman' : 'ag' }; }
  }
  const ctrl = new AbortController(); const zam = setTimeout(() => ctrl.abort(), sure);
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': anahtar }, body: JSON.stringify(govde), signal: ctrl.signal });
    let j = null; try { j = await r.json(); } catch { }
    return { ok: r.ok, status: r.status, j };
  } catch (e) { throw { kod: e?.name === 'AbortError' ? 'zaman' : 'ag' }; }
  finally { clearTimeout(zam); }
}
const bekle = ms => new Promise(r => setTimeout(r, ms));
// Gemini yoğunken (500/503) iki kez daha dener
async function istekTekrarli(url, anahtar, govde, sure) {
  let r;
  for (const ms of [0, 2500, 6000]) {
    if (ms) await bekle(ms);
    r = await istek(url, anahtar, govde, sure);
    if (r.ok || ![500, 502, 503, 504].includes(r.status)) return r;
  }
  return r;
}
const adres = model => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

export async function geminiOku({ blob, anahtar, model, dil, trans, gorunen }) {
  const govde = {
    contents: [{ role: 'user', parts: [{ text: istem(dil, trans, gorunen) }, { inline_data: { mime_type: 'image/jpeg', data: await base64(blob) } }] }],
    generationConfig: { responseMimeType: 'application/json' }
  };
  const { r, model: kullanilan } = await modelleDene(anahtar, model, govde, 90000);
  const parca = r.j?.candidates?.[0]?.content?.parts || [];
  const metin = parca.filter(p => !p.thought).map(p => p.text || '').join('');
  if (!metin) throw { kod: 'bos' };
  return { ...jsonBul(metin), _model: kullanilan };
}
export async function baglantiDene(anahtar, model) {
  const { model: kullanilan } = await modelleDene(anahtar, model, { contents: [{ role: 'user', parts: [{ text: 'Sadece "tamam" yaz.' }] }] }, 30000);
  return kullanilan;
}

export function okumaHatasi(e, model) {
  if (e?.kod === 'ag') return 'İnternete bağlanılamadı. Bağlantınızı kontrol edin.';
  if (e?.kod === 'zaman') return 'Cevap çok gecikti. Tekrar deneyin.';
  if (e?.kod === 'json' || e?.kod === 'bos') return 'Okuma sonucu anlaşılamadı. Tekrar deneyin.';
  if (e?.kod === 'http') {
    const m = e.mesaj || '';
    if (e.durum === 400 && /api key/i.test(m)) return 'Gemini API anahtarı geçersiz. Ayarlardan kontrol edin.';
    if (e.durum === 403) return 'Bu API anahtarının yetkisi yok. Ayarlardan anahtarı kontrol edin.';
    if (e.durum === 404) return 'Gemini modeli bulunamadı. Ayarlardaki model adını boşaltıp kaydedin.';
    if (e.durum === 429) return 'Tüm modellerin ücretsiz günlük hakkı doldu. Hak her gün Türkiye saatiyle 10:00–11:00 civarında yenilenir.';
    if (e.durum >= 500) return `Gemini şu an cevap vermiyor (${e.durum}${m ? ': ' + m.slice(0, 120) : ''}). Biraz sonra tekrar deneyin.`;
    return 'Okuma yapılamadı (' + e.durum + '). ' + m.slice(0, 160);
  }
  return 'Okuma tamamlanamadı. Tekrar deneyin.';
}

export const bilinenMi = v => String(v.bilinen || '').toLocaleLowerCase('tr').startsWith('evet') || v.bilinen === true;
export const ilkBuyuk = s => s ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s;

// Okunan dilden harita rengi için kısa kod
export function dilKodu(secilen, dilYazi) {
  if (secilen && secilen !== 'oto') return secilen;
  const d = String(dilYazi || '').toLocaleLowerCase('tr');
  if (/osman|arap|fars/.test(d)) return 'osm';
  if (/latin/.test(d)) return 'lat';
  if (/bizans|orta ?çağ|ortaçağ/.test(d)) return 'byz';
  if (/yunan|grek|greek/.test(d)) return 'grc';
  return 'diger';
}
export const DIL_ETIKET = { osm: 'Osmanlıca / Arapça', lat: 'Latince', grc: 'Antik Yunanca', byz: 'Bizans Yunancası', diger: 'Diğer' };
export const DIL_RENK = { osm: '#0e8a86', lat: '#c8402a', grc: '#0f4c81', byz: '#8a3ea8', diger: '#6b7280' };
