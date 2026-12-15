import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/marcellus/400.css';
import '@fontsource/amiri/arabic-400.css';
import '@fontsource/amiri/arabic-700.css';
import '@fontsource/noto-serif/greek-600.css';
import './style.css';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { Preferences } from '@capacitor/preferences';
import * as db from './db.js';
import { VARSAYILAN_MODEL, DILLER, kucult, dataUrl, atlasFotosu, geminiOku, baglantiDene, okumaHatasi, bilinenMi, ilkBuyuk, dilKodu, DIL_ETIKET, DIL_RENK } from './okuma.js';
import { konumAl, konumHatasi, kabaKonum, yerAdi } from './konum.js';
import { haritaKur, kumeKur, isaretci, igne, TURKIYE } from './harita.js';

const native = Capacitor.isNativePlatform();
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const IKON = {
  ayar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></svg>',
  oku: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="4"/></svg>',
  harita: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
  liste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/></svg>'
};
const YER_TURU = [['muze', 'Müzede'], ['dini', 'Cami, türbe ya da mezarlıkta'], ['acik', 'Açık alanda (ören yeri, köy, tarla)'], ['diger', 'Başka bir yerde / bilmiyorum']];

let dil = 'oto', resim = null, son = null, sonDil = 'oto', mesgul = false, konusuyor = false;
let anahtar = '', model = VARSAYILAN_MODEL, ad = '';
let oturum = null, yonUid = null, yazitlar = [], benim = [], tum = [], konumlar = {};
let secKonum = null, eklendiId = null, gorunum = 'oku', listeSekme = 'hepsi', aramaMetni = '';
const filtre = new Set(Object.keys(DIL_ETIKET));
const acikModallar = [];
let dinleyiciler = [];
const yonetici = () => !!(oturum && yonUid && oturum.uid === yonUid);

/* ---------------- Ayarlar (telefonda saklanır) ---------------- */
async function ayarYukle() {
  try {
    anahtar = (await Preferences.get({ key: 'gemini_anahtar' })).value || '';
    model = (await Preferences.get({ key: 'gemini_model' })).value || VARSAYILAN_MODEL;
    if (model === 'gemini-3.8-flash' && !(await Preferences.get({ key: 'model_gecis1' })).value) { // eski varsayılandan geçiş
      model = VARSAYILAN_MODEL; await Preferences.set({ key: 'gemini_model', value: model }); await Preferences.set({ key: 'model_gecis1', value: '1' });
    }
    ad = (await Preferences.get({ key: 'ekleyen_ad' })).value || '';
  } catch { }
}
const ayarKaydet = () => Promise.all([
  Preferences.set({ key: 'gemini_anahtar', value: anahtar }),
  Preferences.set({ key: 'gemini_model', value: model }),
  Preferences.set({ key: 'ekleyen_ad', value: ad })
]);

/* ---------------- İskelet ---------------- */
$('app').innerHTML = `
<header><div class="w"><div><h1>Kitabe Atlası</h1><p id="altBaslik">Yazıtları oku, haritaya ekle</p></div><button class="ayar-btn" id="ayarBtn" aria-label="Ayarlar">${IKON.ayar}</button></div></header>
<main id="kaydir">
<section class="gorunum" id="gOku"><div class="w">
  <div class="uyari" id="anahtarUyari" hidden><b>Bir adım kaldı</b><p>Okuma için Gemini API anahtarınızı ekleyin. Anahtar yalnızca bu telefonda saklanır.</p><button class="btn mavi" id="anahtarEkle">Anahtarı ekle</button></div>
  <button class="alan" id="alan" type="button" style="margin-top:14px">
    <div class="bos" id="bos">${IKON.oku}<b>Fotoğraf çek ya da seç</b><span class="not">Yazıyı karşıdan, iyi ışıkta ve olabildiğince yakın çekin.</span></div>
    <img id="onizleme" alt="Okunacak yazının fotoğrafı" hidden><span class="degistir" id="degistir" hidden>Değiştir</span>
  </button>
  <input id="dosya" type="file" accept="image/*" hidden>
  <div class="panel">
    <div class="grup"><b>Yazının dili</b><div class="cipler" id="dil">${DILLER.map(([k, t]) => `<button class="cip" data-d="${k}" aria-pressed="${k === dil}">${t}</button>`).join('')}</div></div>
    <label class="anahtar"><input type="checkbox" id="trans" checked>Latin harfli okunuşu da göster (transkripsiyon)</label>
    <label class="anahtar"><input type="checkbox" id="gorunen" checked>Sadece görüneni oku (tahminle tamamlama yapma)</label>
    <button class="btn" id="oku" disabled>Yazıyı oku</button>
    <p class="durum" id="durum" role="status"></p>
  </div>
  <section id="bekle" class="yukleniyor" hidden><span class="donen"></span><span id="bekleYazi">Yazı inceleniyor…</span></section>
  <section class="sonuc" id="sonuc" hidden>
    <div id="sonucIc"></div>
    <section class="atlas-kart" id="atlasKart">
      <h2>Atlasa ekle</h2>
      <div id="atlasIc"></div>
    </section>
  </section>
</div></section>
<section class="gorunum tam" id="gHarita" hidden>
  <div id="harita" class="harita"></div>
  <div class="harita-ust"><div class="cipler kucuk" id="lejant"></div><span class="sayac" id="sayac"></span></div>
  <label class="tam-konum" id="tamKonumL" hidden><input type="checkbox" id="tamKonum"> Tam konumlar (yönetici)</label>
</section>
<section class="gorunum" id="gListe" hidden><div class="w">
  <input type="search" id="ara" class="ara" placeholder="Ara: kelime, il, dönem…" aria-label="Yazıtlarda ara">
  <div class="cipler" id="sekmeler" style="margin-top:10px"></div>
  <div class="eylem" id="yonEylem" hidden style="margin-top:10px"><button class="btn ikincil" id="csv">Yeni buluntu listesini dışa aktar</button></div>
  <p class="not" id="listeBilgi" style="margin-top:10px"></p>
  <div class="liste" id="liste"></div>
</div></section>
</main>
<nav class="alt"><button data-g="oku">${IKON.oku}<span>Oku</span></button><button data-g="harita">${IKON.harita}<span>Harita</span></button><button data-g="liste">${IKON.liste}<span>Yazıtlar</span></button></nav>`;

const durum = (t, hata) => { $('durum').textContent = t; $('durum').className = 'durum' + (hata ? ' hata' : ''); };
function bildir(t) {
  const d = document.createElement('div'); d.className = 'bildirim'; d.setAttribute('role', 'status'); d.textContent = t;
  document.body.append(d); setTimeout(() => d.classList.add('git'), 2600); setTimeout(() => d.remove(), 3100);
}
function linkAc(url) { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); }

/* ---------------- Görünümler ---------------- */
function git(g) {
  gorunum = g;
  $('gOku').hidden = g !== 'oku'; $('gHarita').hidden = g !== 'harita'; $('gListe').hidden = g !== 'liste';
  $('kaydir').classList.toggle('kilit', g === 'harita');
  document.querySelectorAll('nav.alt [data-g]').forEach(b => b.setAttribute('aria-current', b.dataset.g === g ? 'page' : 'false'));
  if (g === 'harita') haritaGoster();
  if (g === 'liste') listeCiz();
  if (g !== 'harita') $('kaydir').scrollTop = 0;
}
document.querySelector('nav.alt').onclick = e => { const b = e.target.closest('[data-g]'); if (b) git(b.dataset.g); };

/* ---------------- Fotoğraf ve okuma ---------------- */
$('dil').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; dil = b.dataset.d; [...$('dil').children].forEach(x => x.setAttribute('aria-pressed', x === b)); };
async function resimAyarla(blob) {
  try { resim = await kucult(blob); } catch { durum('Bu fotoğraf açılamadı. Başka bir fotoğraf deneyin.', true); return; }
  $('onizleme').src = URL.createObjectURL(resim);
  $('onizleme').hidden = false; $('bos').hidden = true; $('degistir').hidden = false; $('alan').classList.add('dolu');
  $('oku').disabled = mesgul; $('sonuc').hidden = true; durum('Hazır. "Yazıyı oku"ya basın.');
}
$('alan').onclick = async () => {
  if (!native) return $('dosya').click();
  try {
    const f = await Camera.getPhoto({ resultType: CameraResultType.Uri, source: CameraSource.Prompt, quality: 90, width: 2400, correctOrientation: true, promptLabelHeader: 'Fotoğraf', promptLabelPhoto: 'Galeriden seç', promptLabelPicture: 'Fotoğraf çek', promptLabelCancel: 'Vazgeç' });
    resimAyarla(await (await fetch(f.webPath)).blob());
  } catch (e) { const m = String(e?.message || e); if (!/cancel/i.test(m)) durum('Kamera açılamadı: ' + m, true); }
};
$('dosya').onchange = e => { const f = e.target.files[0]; if (f) resimAyarla(f); e.target.value = ''; };

const ASAMA = ['Yazı inceleniyor…', 'Harfler çözülüyor…', 'Okunuş hazırlanıyor…', 'Anlamı Türkçeye aktarılıyor…'];
$('oku').onclick = async () => {
  if (!resim || mesgul) return;
  if (!anahtar) return ayarlar();
  mesgul = true; $('oku').disabled = true; durum('');
  $('sonuc').hidden = true; $('bekle').hidden = false;
  let i = 0; const zam = setInterval(() => { i = (i + 1) % ASAMA.length; $('bekleYazi').textContent = ASAMA[i]; }, 4000);
  try {
    const v = await geminiOku({ blob: resim, anahtar, model, dil, trans: $('trans').checked, gorunen: $('gorunen').checked });
    if (!v.bulundu) durum('Bu fotoğrafta okunabilir bir yazı bulunamadı. Yazıya daha yakından ve düz açıyla çekmeyi deneyin.', true);
    else { son = v; sonDil = dil; secKonum = null; eklendiId = null; sonucGoster(); }
  } catch (e) { durum(okumaHatasi(e, model), true); }
  finally { clearInterval(zam); $('bekle').hidden = true; mesgul = false; $('oku').disabled = !resim; }
};

/* Okuma ya da atlas kaydını kartlar hâlinde çizer (ortak) */
function kayitHtml(v, { yeniUyari = true } = {}) {
  const g = String(v.guven || '').toLocaleLowerCase('tr'), gk = g.startsWith('y') ? 'yuksek' : g.startsWith('o') ? 'orta' : 'dusuk';
  const bil = bilinenMi(v);
  const bilNot = v.bilinen_not ?? v.bilinenNot;
  const rozet = [[`Okuma güveni: ${v.guven || 'bilinmiyor'}`, gk], [v.yazi, ''], [v.tarih, ''], [v.yer ? '📍 ' + v.yer : '', ''],
    [bil ? 'Bilinen eser' + (bilNot ? ': ' + String(bilNot).slice(0, 80) : '') : '', 'yuksek']].filter(([t]) => t);
  const belirsiz = Array.isArray(v.belirsiz) ? v.belirsiz.filter(Boolean).map(String) : [];
  const yeni = v.yeni ?? (v.eser_mi === true && !bil);
  return `<div class="sonuc-bas"><div><h2>${esc([v.tur, v.dil].filter(Boolean).map(ilkBuyuk).join(' · ') || 'Okuma sonucu')}</h2>
      <div class="rozetler">${rozet.map(([t, c]) => `<span class="rozet ${c}">${esc(t)}</span>`).join('')}</div></div>
    <div class="eylem"><button class="btn ikincil" data-dinle>🔊 Anlamını dinle</button><button class="btn ikincil" data-kopya>Kopyala</button></div></div>
    ${yeni && yeniUyari ? `<div class="buluntu"><b>Yeni bir buluntu olabilir</b>
      <p>Bu yazıt kayıtlı, yayımlanmış bir eser olarak tanınmadı. Türkiye'de tarihi eser bulanlar, bulduklarını <b>en geç 3 gün içinde</b> en yakın müze müdürlüğüne, köyde muhtara, diğer yerlerde mülki amire bildirmekle yükümlüdür (2863 sayılı Kanun, madde 4).</p>
      <p>Eseri yerinden oynatmayın, temizlemeye çalışmayın; yerini ve fotoğraflarını saklayın.</p></div>` : ''}
    <div class="kartlar">
      <div class="kart genis"><h3>Ne anlama geliyor?</h3><div class="metin anlam">${esc(v.ceviri || '—')}</div></div>
      <div class="kart"><h3>Özgün yazı</h3><div class="metin ozgun" dir="auto">${esc(v.ozgun || '—')}</div></div>
      ${v.transkripsiyon ? `<div class="kart"><h3>Okunuşu (transkripsiyon)</h3><div class="metin">${esc(v.transkripsiyon)}</div></div>` : ''}
      <div class="kart genis"><h3>Açıklama</h3><div class="metin">${esc(v.aciklama || '—')}</div></div>
      ${belirsiz.length ? `<div class="kart genis"><h3>Emin olunamayan yerler</h3><ul>${belirsiz.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
    </div>
    <p class="not" style="margin-top:14px">Okuma yapay zekâ ile yapılır ve hata içerebilir, özellikle aşınmış taşlarda. Önemli kararlar için bir uzmana danışın.</p>`;
}
function eylemBagla(kok, v) {
  kok.querySelector('[data-dinle]').onclick = e => dinle(v, e.currentTarget);
  kok.querySelector('[data-kopya]').onclick = async e => {
    const b = e.currentTarget;
    const t = [[v.tur, v.dil].filter(Boolean).join(' · '), '', 'Anlamı:', v.ceviri, '', 'Özgün yazı:', v.ozgun, v.transkripsiyon ? '\nOkunuşu:\n' + v.transkripsiyon : '', '', 'Açıklama:', v.aciklama].join('\n');
    try { await navigator.clipboard.writeText(t); b.textContent = 'Kopyalandı ✓'; setTimeout(() => b.textContent = 'Kopyala', 2000); } catch { bildir('Kopyalanamadı.'); }
  };
}
function sonucGoster() {
  $('sonucIc').innerHTML = kayitHtml(son); eylemBagla($('sonucIc'), son);
  atlasKartCiz();
  $('sonuc').hidden = false;
  setTimeout(() => $('sonuc').scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
}

/* ---------------- Sesli okuma ---------------- */
async function dinle(v, b) {
  const yaz = c => { konusuyor = c; if (b) b.textContent = c ? '⏹ Durdur' : '🔊 Anlamını dinle'; };
  if (konusuyor) { try { native ? await TextToSpeech.stop() : speechSynthesis.cancel(); } catch { } return yaz(false); }
  const metin = [v.ceviri, v.aciklama].filter(Boolean).join('. ');
  yaz(true);
  try {
    if (native) await TextToSpeech.speak({ text: metin, lang: 'tr-TR', rate: 0.95, category: 'playback' });
    else await new Promise((r, j) => { const u = new SpeechSynthesisUtterance(metin); u.lang = 'tr-TR'; u.onend = r; u.onerror = j; speechSynthesis.speak(u); });
  } catch { bildir('Sesli okuma yapılamadı. Telefonda Türkçe ses paketinin yüklü olduğundan emin olun.'); }
  yaz(false);
}

/* ---------------- Atlasa ekleme ---------------- */
const yeniMi = v => v.eser_mi === true && !bilinenMi(v);
function atlasKartCiz() {
  const k = $('atlasIc');
  if (!db.ayarliMi) { k.innerHTML = '<p class="not">Atlas bağlantısı henüz kurulmadı. Okuma yine de çalışır.</p>'; return; }
  if (eklendiId) {
    k.innerHTML = `<p class="tamam-yazi">✓ Bu yazıt atlasa eklendi. Teşekkürler!</p><div class="eylem"><button class="btn mavi" id="aGor">Haritada gör</button></div>`;
    $('aGor').onclick = () => { git('harita'); setTimeout(() => odakla(eklendiId), 250); };
    return;
  }
  const yeni = yeniMi(son);
  k.innerHTML = `<p class="not" style="margin-bottom:12px">Bu yazıtı herkesin görebileceği atlasa ekleyin. Fotoğraf, okuma ve yaklaşık yeri paylaşılır.</p>
    <label class="alanlbl">Bu yazıt nerede?<select id="aYer">${YER_TURU.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
    <div class="konum-satir"><div id="aKonumYazi" class="not">Konum seçilmedi.</div>
      <div class="eylem"><button class="btn ikincil" id="aGps" type="button">📍 Konumumu kullan</button><button class="btn ikincil" id="aSec" type="button">Haritadan seç</button></div></div>
    <label class="alanlbl">Adınız (isteğe bağlı)<input type="text" id="aAd" maxlength="40" placeholder="Katkılarda görünür, boş bırakabilirsiniz"></label>
    <div class="gizlilik"><b>Konum gizliliği</b><p id="aGizlilik"></p></div>
    <p class="durum" id="aDurum"></p>
    <button class="btn" id="aEkle" disabled>Atlasa ekle</button>`;
  $('aAd').value = ad;
  const gizlilikYaz = () => {
    const siki = yeni && $('aYer').value !== 'muze';
    $('aGizlilik').textContent = siki
      ? 'Bu yeni bir buluntu olabileceği için haritada yalnızca il düzeyinde (yaklaşık 50 km) gösterilecek. Tam konum herkese kapalıdır; yalnızca atlas yöneticisi görür ve müze bildirimi için kullanılır.'
      : 'Haritada yalnızca yaklaşık yeri (yaklaşık 10 km) gösterilir. Tam konum herkese kapalıdır; yalnızca siz ve atlas yöneticisi görebilir.';
  };
  gizlilikYaz(); $('aYer').onchange = gizlilikYaz;
  const konumYaz = () => {
    $('aKonumYazi').textContent = secKonum ? `Konum seçildi${secKonum.kaynak === 'gps' && secKonum.dogruluk ? ` (±${secKonum.dogruluk} m)` : ' (haritadan)'} ✓` : 'Konum seçilmedi.';
    $('aKonumYazi').className = secKonum ? 'tamam-yazi' : 'not';
    $('aEkle').disabled = !secKonum;
  };
  konumYaz();
  const d = (t, h) => { $('aDurum').textContent = t; $('aDurum').className = 'durum' + (h ? ' hata' : ''); };
  $('aGps').onclick = async () => {
    d('Konum bulunuyor…');
    try { const p = await konumAl(); secKonum = { ...p, kaynak: 'gps' }; d(''); konumYaz(); }
    catch (e) { d(konumHatasi(e), true); }
  };
  $('aSec').onclick = async () => { const p = await konumSec(secKonum); if (p) { secKonum = p; d(''); konumYaz(); } };
  $('aEkle').onclick = async () => {
    if (!secKonum || !oturum) return d(oturum ? 'Önce konum seçin.' : 'Atlasa bağlanılamadı. İnterneti kontrol edin.', true);
    $('aEkle').disabled = true; d('Ekleniyor…');
    ad = $('aAd').value.trim().slice(0, 40); ayarKaydet();
    try {
      const yerTuru = $('aYer').value, siki = yeni && yerTuru !== 'muze';
      const kaba = kabaKonum(secKonum.lat, secKonum.lng, siki);
      const [foto, kucuk, yer] = await Promise.all([atlasFotosu(resim), kucult(resim, 220, .7).then(dataUrl), yerAdi(kaba.lat, kaba.lng, siki)]);
      const s = (x, n) => String(x ?? '').slice(0, n);
      const kayit = {
        uid: oturum.uid, ekleyen: ad, dil: s(son.dil, 80), dilKod: dilKodu(sonDil, son.dil), tur: s(son.tur, 80), yazi: s(son.yazi, 80), tarih: s(son.tarih, 120),
        ozgun: s(son.ozgun, 6000), transkripsiyon: s(son.transkripsiyon, 6000), ceviri: s(son.ceviri, 6000), aciklama: s(son.aciklama, 3000), guven: s(son.guven, 20),
        bilinen: bilinenMi(son), bilinenNot: s(son.bilinen_not, 200), eser: son.eser_mi === true, yeni, yerTuru, yer, kaba, kucuk, gizli: false, bildirildi: false
      };
      const id = db.yeniId();
      await db.yazitEkle(id, kayit, foto, { lat: secKonum.lat, lng: secKonum.lng, dogruluk: secKonum.dogruluk || 0, kaynak: secKonum.kaynak });
      eklendiId = id; atlasKartCiz(); bildir('Atlasa eklendi ✓');
    } catch (e) { d(db.hataMetni(e), true); $('aEkle').disabled = false; }
  };
}

/* Haritadan konum seçme penceresi */
function konumSec(once) {
  return new Promise(coz => {
    let p = once ? { ...once } : null, bitti = false;
    const m = modal('Yeri seçin', `<p class="not">Haritaya dokunarak yazıtın yerini işaretleyin. İğneyi sürükleyerek düzeltebilirsiniz.</p>
      <div class="secim-harita" id="kHarita"></div>
      <p class="durum" id="kDurum"></p>
      <div class="eylem"><button class="btn ikincil" id="kGps" type="button">📍 Konumumu bul</button><button class="btn mavi" id="kTamam" type="button" disabled>Bu yeri kullan</button></div>`, () => { if (!bitti) coz(null); });
    const h = haritaKur(m.el.querySelector('#kHarita'), p ? { merkez: [p.lat, p.lng], zoom: 15 } : {});
    let ig = null;
    const koy = (lat, lng, kaynak, dogruluk = 0) => {
      p = { lat, lng, kaynak, dogruluk };
      if (!ig) { ig = (window.L).marker([lat, lng], { icon: igne(), draggable: true }).addTo(h); ig.on('dragend', () => { const q = ig.getLatLng(); p = { lat: q.lat, lng: q.lng, kaynak: 'harita', dogruluk: 0 }; }); }
      else ig.setLatLng([lat, lng]);
      m.el.querySelector('#kTamam').disabled = false;
    };
    if (p) koy(p.lat, p.lng, p.kaynak, p.dogruluk);
    h.on('click', e => koy(e.latlng.lat, e.latlng.lng, 'harita'));
    setTimeout(() => h.invalidateSize(), 120);
    const kd = (t, hh) => { const x = m.el.querySelector('#kDurum'); x.textContent = t; x.className = 'durum' + (hh ? ' hata' : ''); };
    m.el.querySelector('#kGps').onclick = async () => {
      kd('Konum bulunuyor…');
      try { const q = await konumAl(); koy(q.lat, q.lng, 'gps', q.dogruluk); h.setView([q.lat, q.lng], 16); kd(''); }
      catch (e) { kd(konumHatasi(e), true); }
    };
    m.el.querySelector('#kTamam').onclick = () => { bitti = true; m.kapat(); coz(p); };
  });
}

/* ---------------- Harita ---------------- */
let harita = null, kume = null, isaretler = {};
const gorunenler = () => {
  const L = yonetici() ? tum : yazitlar;
  return L.filter(y => filtre.has(y.dilKod || 'diger') && (!y.gizli || yonetici()));
};
function lejantCiz() {
  $('lejant').innerHTML = Object.entries(DIL_ETIKET).map(([k, t]) => `<button class="cip" data-f="${k}" aria-pressed="${filtre.has(k)}"><i style="background:${DIL_RENK[k]}"></i>${t}</button>`).join('');
}
$('lejant').onclick = e => {
  const b = e.target.closest('[data-f]'); if (!b) return;
  const k = b.dataset.f; filtre.has(k) ? filtre.delete(k) : filtre.add(k);
  lejantCiz(); haritaCiz(); if (gorunum === 'liste') listeCiz();
};
function haritaGoster() {
  if (!harita) {
    harita = haritaKur($('harita'));
    kume = kumeKur().addTo(harita);
    lejantCiz();
  }
  $('tamKonumL').hidden = !yonetici();
  setTimeout(() => harita.invalidateSize(), 60);
  haritaCiz();
}
function haritaCiz() {
  if (!harita) return;
  const tam = yonetici() && $('tamKonum').checked;
  kume.clearLayers(); isaretler = {};
  const L = gorunenler();
  L.forEach(y => {
    const k = tam && konumlar[y.id] ? konumlar[y.id] : y.kaba;
    if (!k || typeof k.lat !== 'number') return;
    const m = isaretci(k.lat, k.lng, y.dilKod || 'diger', y.yeni, () => detay(y.id));
    kume.addLayer(m); isaretler[y.id] = m;
  });
  $('sayac').textContent = db.ayarliMi ? `${L.length} yazıt` : 'Atlas bağlı değil';
}
$('tamKonum').onchange = haritaCiz;
function odakla(id) {
  const m = isaretler[id]; if (!m || !harita) return;
  kume.zoomToShowLayer(m, () => harita.setView(m.getLatLng(), Math.max(harita.getZoom(), 11)));
}

/* ---------------- Liste ---------------- */
const tarihYaz = t => { const d = t?.toDate ? t.toDate() : null; return d ? d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; };
const zamanSn = y => (y.t?.toMillis ? y.t.toMillis() : 0);
function sekmeCiz() {
  const s = [['hepsi', 'Tümü'], ['benim', 'Benim eklediklerim']];
  if (yonetici()) s.push(['yeni', 'Yeni buluntular'], ['gizli', 'Gizlenenler']);
  if (!s.some(([k]) => k === listeSekme)) listeSekme = 'hepsi';
  $('sekmeler').innerHTML = s.map(([k, t]) => `<button class="cip" data-s="${k}" aria-pressed="${k === listeSekme}">${t}</button>`).join('');
  $('yonEylem').hidden = !(yonetici() && listeSekme === 'yeni');
}
$('sekmeler').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { listeSekme = b.dataset.s; listeCiz(); } };
$('ara').oninput = e => { aramaMetni = e.target.value; listeCiz(); };
function listeVerisi() {
  let L = listeSekme === 'benim' ? benim : listeSekme === 'yeni' ? tum.filter(y => y.yeni) : listeSekme === 'gizli' ? tum.filter(y => y.gizli) : gorunenler();
  if (listeSekme !== 'gizli' && listeSekme !== 'benim') L = L.filter(y => filtre.has(y.dilKod || 'diger'));
  const q = aramaMetni.trim().toLocaleLowerCase('tr');
  if (q) L = L.filter(y => [y.ceviri, y.ozgun, y.transkripsiyon, y.tur, y.dil, y.yer, y.tarih, y.aciklama, y.ekleyen].join(' ').toLocaleLowerCase('tr').includes(q));
  return [...L].sort((a, b) => zamanSn(b) - zamanSn(a));
}
function listeCiz() {
  sekmeCiz();
  if (!db.ayarliMi) { $('listeBilgi').textContent = 'Atlas bağlantısı henüz kurulmadı.'; $('liste').replaceChildren(); return; }
  const L = listeVerisi();
  $('listeBilgi').textContent = L.length ? `${L.length} yazıt` : (listeSekme === 'benim' ? 'Henüz atlasa yazıt eklemediniz. "Oku" sekmesinden başlayın.' : 'Gösterilecek yazıt yok.');
  $('liste').innerHTML = L.slice(0, 300).map(y => `<button class="oge" type="button" data-id="${esc(y.id)}">
    <img alt="" src="${String(y.kucuk || '').startsWith('data:image/') ? y.kucuk : ''}">
    <div><b>${esc([y.tur, y.dil].filter(Boolean).map(ilkBuyuk).join(' · ') || 'Yazıt')}</b>
    <small class="ust">${esc([y.yer, y.tarih].filter(Boolean).join(' · '))}</small>
    <small>${esc(String(y.ceviri || '').slice(0, 110))}${String(y.ceviri || '').length > 110 ? '…' : ''}</small>
    <span class="rozetler">${y.yeni ? '<span class="rozet orta">Yeni buluntu</span>' : ''}${y.bildirildi ? '<span class="rozet yuksek">Müzeye bildirildi</span>' : ''}${y.gizli ? '<span class="rozet dusuk">Gizli</span>' : ''}</span></div></button>`).join('');
}
$('liste').onclick = e => { const b = e.target.closest('[data-id]'); if (b) detay(b.dataset.id); };

$('csv').onclick = async () => {
  const L = tum.filter(y => y.yeni).sort((a, b) => zamanSn(a) - zamanSn(b));
  const h = v => `"${String(v ?? '').replace(/"/g, '""').replace(/\s+/g, ' ')}"`;
  const satir = [['Kayıt no', 'Eklenme', 'Tür', 'Dil', 'Yaklaşık yer', 'Enlem', 'Boylam', 'Konum doğruluğu (m)', 'Bulunduğu yer', 'Müzeye bildirildi', 'Anlamı']];
  L.forEach(y => { const k = konumlar[y.id] || {}; satir.push([y.id, tarihYaz(y.t), y.tur, y.dil, y.yer, k.lat?.toFixed(6), k.lng?.toFixed(6), k.dogruluk, (YER_TURU.find(([v]) => v === y.yerTuru) || [, ''])[1], y.bildirildi ? 'evet' : 'hayır', y.ceviri]); });
  const csv = '\ufeff' + satir.map(r => r.map(h).join(';')).join('\r\n');
  if (native) { try { await navigator.clipboard.writeText(csv); bildir(`${L.length} kayıt panoya kopyalandı. Bir e-postaya ya da Excel'e yapıştırabilirsiniz.`); } catch { bildir('Kopyalanamadı.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'yeni-buluntular.csv'; a.click();
};

/* ---------------- Yazıt ayrıntısı ---------------- */
const bul = id => tum.find(y => y.id === id) || yazitlar.find(y => y.id === id) || benim.find(y => y.id === id);
async function detay(id) {
  const y = bul(id); if (!y) return;
  const sahip = oturum && y.uid === oturum.uid, yon = yonetici();
  const m = modal([y.tur, y.yer].filter(Boolean).map(ilkBuyuk).join(' · ') || 'Yazıt', `
    <div class="detay-foto"><img id="dFoto" alt="Yazıtın fotoğrafı" src="${String(y.kucuk || '').startsWith('data:image/') ? y.kucuk : ''}"><span class="donen" id="dDonen"></span></div>
    <div id="dIc">${kayitHtml(y, { yeniUyari: false })}</div>
    <p class="not">${esc([y.ekleyen ? 'Ekleyen: ' + y.ekleyen : 'Anonim katkı', tarihYaz(y.t)].filter(Boolean).join(' · '))}</p>
    ${yon ? `<div class="yon-kutu"><b>Yönetici</b><p class="not" id="dKonum">Tam konum yükleniyor…</p>
      <div class="eylem"><button class="btn ikincil" id="dHaritaAc" disabled>Haritalarda aç</button>
      <button class="btn ikincil" id="dBildir">${y.bildirildi ? 'Bildirildi işaretini kaldır' : 'Müzeye bildirildi olarak işaretle'}</button>
      <button class="btn ikincil" id="dGizle">${y.gizli ? 'Yeniden göster' : 'Gizle'}</button></div></div>` : ''}
    <div class="eylem" style="margin-top:14px"><button class="btn ikincil" id="dGoster">Haritada göster</button>${sahip || yon ? '<button class="btn ikincil tehlike" id="dSil">Sil</button>' : ''}</div>`);
  const el = m.el;
  eylemBagla(el.querySelector('#dIc'), y);
  db.fotoGetir(id).then(f => { if (f && f.startsWith('data:image/')) el.querySelector('#dFoto').src = f; }).catch(() => { }).finally(() => el.querySelector('#dDonen')?.remove());
  el.querySelector('#dGoster').onclick = () => { m.kapat(); git('harita'); setTimeout(() => odakla(id), 250); };
  if (yon) {
    const k = konumlar[id] || await db.konumGetir(id).catch(() => null);
    el.querySelector('#dKonum').textContent = k ? `Tam konum: ${k.lat.toFixed(6)}, ${k.lng.toFixed(6)}${k.dogruluk ? ` (±${k.dogruluk} m)` : ''} · ${k.kaynak === 'gps' ? 'GPS' : 'haritadan seçildi'}` : 'Tam konum bulunamadı.';
    if (k) { const b = el.querySelector('#dHaritaAc'); b.disabled = false; b.onclick = () => linkAc(`https://www.google.com/maps/search/?api=1&query=${k.lat},${k.lng}`); }
    el.querySelector('#dBildir').onclick = async () => { try { await db.yazitGuncelle(id, { bildirildi: !y.bildirildi }); m.kapat(); bildir('Güncellendi.'); } catch (e) { bildir(db.hataMetni(e)); } };
    el.querySelector('#dGizle').onclick = async () => { try { await db.yazitGuncelle(id, { gizli: !y.gizli }); m.kapat(); bildir(y.gizli ? 'Yazıt yeniden görünür.' : 'Yazıt gizlendi.'); } catch (e) { bildir(db.hataMetni(e)); } };
  }
  const sil = el.querySelector('#dSil');
  if (sil) sil.onclick = async () => {
    if (sil.dataset.onay !== '1') { sil.dataset.onay = '1'; sil.textContent = 'Emin misiniz? Silmek için tekrar dokunun'; return; }
    try { await db.yazitSil(id); m.kapat(); bildir('Yazıt silindi.'); } catch (e) { bildir(db.hataMetni(e)); }
  };
}

/* ---------------- Pencere (modal) ---------------- */
function modal(baslik, html, kapaninca) {
  const a = document.createElement('div'); a.className = 'modal-arka';
  a.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="modal-bas"><h2></h2><button class="kapat" data-kapat aria-label="Kapat">✕</button></div><div>${html}</div></div>`;
  a.querySelector('h2').textContent = baslik;
  const kapat = () => { a.remove(); const i = acikModallar.indexOf(kapat); if (i >= 0) acikModallar.splice(i, 1); if (konusuyor) { try { native ? TextToSpeech.stop() : speechSynthesis.cancel(); } catch { } konusuyor = false; } kapaninca?.(); };
  a.addEventListener('click', e => { if (e.target === a || e.target.closest('[data-kapat]')) kapat(); });
  document.body.append(a); acikModallar.push(kapat);
  return { el: a, kapat };
}

/* ---------------- Ayarlar ---------------- */
function ayarlar() {
  const m = modal('Ayarlar', `<form class="form" id="af" novalidate>
    <h3>Okuma (Gemini)</h3>
    <label class="alanlbl">Gemini API anahtarı<input type="password" id="aAnahtar" autocomplete="off" placeholder="AQ.… ya da AIza…"></label>
    <label class="anahtar"><input type="checkbox" id="aGoster">Anahtarı göster</label>
    <label class="alanlbl">Model<input type="text" id="aModel" autocomplete="off"></label>
    <p class="not">Varsayılan: ${VARSAYILAN_MODEL} (ücretsiz günlük hakkı en geniş model). Seçilen modelin hakkı dolarsa uygulama sıradaki modele kendiliğinden geçer. Anahtarı aistudio.google.com adresindeki "Get API key" bölümünden alabilirsiniz. Anahtar yalnızca bu telefonda saklanır.</p>
    <p class="durum" id="aDurum2"></p>
    <div class="eylem"><button type="button" class="btn ikincil" id="aDene">Bağlantıyı dene</button><button class="btn mavi">Kaydet</button></div>
  </form>
  <div class="form" id="yonBolum" style="margin-top:22px"></div>`);
  const el = m.el;
  el.querySelector('#aAnahtar').value = anahtar;
  el.querySelector('#aModel').value = model;
  el.querySelector('#aGoster').onchange = e => { el.querySelector('#aAnahtar').type = e.target.checked ? 'text' : 'password'; };
  const al = () => ({ a: el.querySelector('#aAnahtar').value.replace(/\s+/g, ''), m: el.querySelector('#aModel').value.trim() || VARSAYILAN_MODEL });
  const d = (t, h) => { const x = el.querySelector('#aDurum2'); x.textContent = t; x.className = 'durum' + (h ? ' hata' : ''); };
  el.querySelector('#aDene').onclick = async () => {
    const { a, m: md } = al(); if (!a) return d('Önce anahtarı yapıştırın.', true);
    d('Deneniyor…');
    try { const k = await baglantiDene(a, md); d('Bağlantı başarılı ✓' + (k !== md ? ` (${k} modeliyle)` : '')); } catch (e) { d(okumaHatasi(e, md), true); }
  };
  el.querySelector('#af').onsubmit = async e => {
    e.preventDefault(); const { a, m: md } = al();
    if (a && !/^[A-Za-z0-9_.\-]{20,}$/.test(a)) return d('Anahtar biçimi hatalı görünüyor.', true);
    anahtar = a; model = md; await ayarKaydet(); m.kapat(); anahtarUyari(); bildir('Ayarlar kaydedildi.');
  };
  yonBolumCiz(el.querySelector('#yonBolum'), m);
}
function yonBolumCiz(k, m) {
  if (!db.ayarliMi) { k.innerHTML = ''; return; }
  if (oturum && !oturum.anonim) {
    k.innerHTML = `<h3>Yönetici</h3><p class="not">${yonetici() ? 'Yönetici olarak giriş yapıldı' : 'Bu hesap atlas yöneticisi değil'}: ${esc(oturum.eposta)}</p>
      <div class="eylem"><button class="btn ikincil" id="yCikis" type="button">Çıkış yap</button></div>`;
    k.querySelector('#yCikis').onclick = async () => { await db.cikis(); m.kapat(); bildir('Çıkış yapıldı.'); };
    return;
  }
  k.innerHTML = `<details><summary><h3 style="display:inline">Yönetici girişi</h3></summary>
    <form class="form" id="yf" novalidate style="margin-top:12px">
      <p class="not">Yalnızca atlası yöneten kişi içindir. Yönetici, yeni buluntuların tam konumunu görür ve kayıtları düzenler.</p>
      <label class="alanlbl">E-posta<input type="email" id="yE" autocomplete="username"></label>
      <label class="alanlbl">Şifre<input type="password" id="yS" autocomplete="current-password"></label>
      <p class="durum" id="yD"></p>
      <div class="eylem"><button class="btn mavi">Giriş yap</button><button type="button" class="btn ikincil" id="yKur" hidden>İlk kurulum: yönetici hesabı oluştur</button><button type="button" class="btn ikincil" id="ySif">Şifremi unuttum</button></div>
    </form></details>`;
  const yd = (t, h) => { const x = k.querySelector('#yD'); x.textContent = t; x.className = 'durum' + (h ? ' hata' : ''); };
  const deger = () => [k.querySelector('#yE').value.trim(), k.querySelector('#yS').value];
  k.querySelector('#yKur').hidden = !!yonUid;
  k.querySelector('#yf').onsubmit = async e => {
    e.preventDefault(); const [ep, s] = deger(); if (!ep || !s) return yd('E-posta ve şifreyi yazın.', true);
    yd('Giriş yapılıyor…');
    try { await db.yoneticiGiris(ep, s); m.kapat(); bildir('Giriş yapıldı.'); } catch (er) { yd(db.hataMetni(er), true); }
  };
  k.querySelector('#yKur').onclick = async () => {
    const [ep, s] = deger(); if (!ep || s.length < 6) return yd('E-posta ve en az 6 karakterli bir şifre yazın.', true);
    yd('Hesap oluşturuluyor…');
    try {
      const c = await db.yoneticiKayit(ep, s);
      await db.yoneticiOl(c.user.uid); yonUid = c.user.uid;
      m.kapat(); bildir('Yönetici hesabı oluşturuldu.');
    } catch (er) { yd(db.hataMetni(er), true); }
  };
  k.querySelector('#ySif').onclick = async () => {
    const [ep] = deger(); if (!ep) return yd('Önce e-posta adresinizi yazın.', true);
    try { await db.sifreSifirla(ep); yd('Şifre yenileme bağlantısı e-postanıza gönderildi.'); } catch (er) { yd(db.hataMetni(er), true); }
  };
}
function anahtarUyari() { $('anahtarUyari').hidden = !!anahtar; }
$('ayarBtn').onclick = ayarlar;
$('anahtarEkle').onclick = ayarlar;

/* ---------------- Veri dinleme ---------------- */
function yenile() {
  if (gorunum === 'harita') haritaGoster();
  if (gorunum === 'liste') listeCiz();
  $('altBaslik').textContent = yonetici() ? 'Yönetici görünümü' : 'Yazıtları oku, haritaya ekle';
}
async function dinlemeyeBasla() {
  dinleyiciler.forEach(f => f()); dinleyiciler = []; tum = []; konumlar = {}; benim = [];
  if (!oturum) return yenile();
  try { yonUid = await db.yoneticiUid(); } catch { yonUid = null; }
  const hata = () => { };
  dinleyiciler.push(db.yazitlariDinle(L => { yazitlar = L; yenile(); }, hata));
  dinleyiciler.push(db.benimkileriDinle(oturum.uid, L => { benim = L; yenile(); }, hata));
  if (yonetici()) {
    dinleyiciler.push(db.tumunuDinle(L => { tum = L; yenile(); }, hata));
    dinleyiciler.push(db.konumlariDinle(K => { konumlar = K; yenile(); }, hata));
  }
  yenile();
}

if (native) App.addListener('backButton', () => {
  if (acikModallar.length) acikModallar[acikModallar.length - 1]();
  else if (gorunum !== 'oku') git('oku');
  else App.exitApp();
});

(async () => {
  await ayarYukle(); anahtarUyari(); git('oku');
  db.oturumDinle(o => { const once = oturum?.uid; oturum = o; if (o?.uid !== once) dinlemeyeBasla(); });
})();
