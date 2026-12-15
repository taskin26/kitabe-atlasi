// Konum alma ve gizlilik için yuvarlama
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export async function konumAl() {
  if (Capacitor.isNativePlatform()) {
    try {
      const izin = await Geolocation.checkPermissions();
      if (izin.location !== 'granted' && izin.coarseLocation !== 'granted') {
        const s = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
        if (s.location !== 'granted' && s.coarseLocation !== 'granted') throw { kod: 'izin' };
      }
    } catch (e) { if (e?.kod) throw e; if (/disabled|not enabled|services/i.test(String(e?.message))) throw { kod: 'kapali' }; throw { kod: 'izin' }; }
  }
  try {
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
    return { lat: p.coords.latitude, lng: p.coords.longitude, dogruluk: Math.round(p.coords.accuracy || 0) };
  } catch (e) {
    const m = String(e?.message || e);
    if (/denied|permission/i.test(m) || e?.code === 1) throw { kod: 'izin' };
    if (/disabled|not enabled|services|unavailable/i.test(m) || e?.code === 2) throw { kod: 'kapali' };
    throw { kod: 'zaman' };
  }
}
export function konumHatasi(e) {
  if (e?.kod === 'izin') return 'Konum izni verilmedi. Haritadan elle seçebilirsiniz.';
  if (e?.kod === 'kapali') return 'Telefonun konum servisi kapalı. Açın ya da haritadan elle seçin.';
  return 'Konum bulunamadı. Açık alanda tekrar deneyin ya da haritadan seçin.';
}

/* Herkese açık kaba konum: normal yazıtlar ~11 km, korunması gereken yeni buluntular ~55 km ızgaraya yuvarlanır */
export function kabaKonum(lat, lng, siki) {
  const adim = siki ? 0.5 : 0.1;
  const y = x => Number((Math.round(x / adim) * adim).toFixed(1));
  return { lat: y(lat), lng: y(lng) };
}

// Kaba noktanın il/ilçe adı (OpenStreetMap Nominatim)
export async function yerAdi(lat, lng, siki) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=tr&zoom=${siki ? 5 : 8}&lat=${lat}&lon=${lng}`);
    if (!r.ok) return '';
    const a = (await r.json()).address || {};
    const il = a.province || a.state || a.region || '';
    const ilce = siki ? '' : (a.county || a.town || a.city_district || a.city || '');
    const ulke = a.country_code && a.country_code !== 'tr' ? a.country || '' : '';
    return [ilce, il, ulke].filter((x, i, d) => x && d.indexOf(x) === i).join(', ').slice(0, 80);
  } catch { return ''; }
}
