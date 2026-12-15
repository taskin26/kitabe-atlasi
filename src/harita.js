// Leaflet (OpenStreetMap) yardımcıları
import L from './leaflet-global.js';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import { DIL_RENK } from './okuma.js';

export const TURKIYE = [39.0, 35.2];
const KATMAN = () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları'
});

export function haritaKur(el, { zoom = 6, merkez = TURKIYE } = {}) {
  const h = L.map(el, { zoomControl: true, attributionControl: true, worldCopyJump: true }).setView(merkez, zoom);
  KATMAN().addTo(h);
  h.attributionControl.setPrefix(false);
  return h;
}

export const nokta = (renk, yeni) => L.divIcon({
  className: 'nokta-ikon', iconSize: [22, 22], iconAnchor: [11, 11],
  html: `<span class="nokta${yeni ? ' yeni' : ''}" style="--r:${renk}"></span>`
});
export const igne = () => L.divIcon({ className: 'igne-ikon', iconSize: [30, 42], iconAnchor: [15, 40], html: '<span class="igne"></span>' });

export function kumeKur() {
  return L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 45, spiderfyOnMaxZoom: true });
}
export function isaretci(lat, lng, dilKod, yeni, tikla) {
  const m = L.marker([lat, lng], { icon: nokta(DIL_RENK[dilKod] || DIL_RENK.diger, yeni), keyboard: true });
  m.on('click', tikla);
  return m;
}
export { L };
