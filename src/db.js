// Kitabe Atlası veri katmanı (Firebase Firestore + Auth)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, updateDoc, collection, query, where, limit, onSnapshot, writeBatch, serverTimestamp } from 'firebase/firestore';
import { getAuth, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from 'firebase/auth';
import { firebaseConfig } from './firebase-config.js';

export const ayarliMi = !!(firebaseConfig.apiKey && firebaseConfig.projectId);

let db, auth;
if (ayarliMi) {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
  auth = getAuth(app);
}

/* ---------- Oturum: herkes önce anonim girer, yönetici e-posta ile ---------- */
export function oturumDinle(cb) {
  if (!ayarliMi) { cb(null); return () => { }; }
  return onAuthStateChanged(auth, u => {
    if (!u) { signInAnonymously(auth).catch(() => cb(null)); return; }
    cb({ uid: u.uid, anonim: u.isAnonymous, eposta: u.email || '' });
  });
}
export const yoneticiGiris = (e, s) => signInWithEmailAndPassword(auth, e, s);
export const yoneticiKayit = (e, s) => createUserWithEmailAndPassword(auth, e, s);
export const sifreSifirla = e => sendPasswordResetEmail(auth, e);
export const cikis = () => signOut(auth); // ardından oturumDinle yeniden anonim girer

const yonRef = () => doc(db, 'ayarlar', 'yonetici');
export async function yoneticiUid() {
  const s = await getDoc(yonRef());
  return s.exists() ? s.data().uid : null;
}
export const yoneticiOl = uid => setDoc(yonRef(), { uid, t: serverTimestamp() });

/* ---------- Yazıtlar ----------
   yazitlar/{id}  : herkese açık kayıt (kaba konum, küçük resim, okuma)
   fotolar/{id}   : büyük fotoğraf (konum bilgisi içermez)
   konumlar/{id}  : tam konum — yalnızca ekleyen ve yönetici okuyabilir */
export const yeniId = () => doc(collection(db, 'yazitlar')).id;

export async function yazitEkle(id, kayit, foto, konum) {
  const b = writeBatch(db);
  b.set(doc(db, 'yazitlar', id), { ...kayit, t: serverTimestamp() });
  b.set(doc(db, 'fotolar', id), { uid: kayit.uid, foto });
  b.set(doc(db, 'konumlar', id), { uid: kayit.uid, ...konum, t: serverTimestamp() });
  await b.commit();
}

const liste = s => s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));

export function yazitlariDinle(cb, hata) {
  return onSnapshot(query(collection(db, 'yazitlar'), where('gizli', '==', false), limit(2000)), s => cb(liste(s)), hata);
}
export function benimkileriDinle(uid, cb, hata) {
  return onSnapshot(query(collection(db, 'yazitlar'), where('uid', '==', uid), limit(500)), s => cb(liste(s)), hata);
}
export function tumunuDinle(cb, hata) { // yönetici
  return onSnapshot(query(collection(db, 'yazitlar'), limit(5000)), s => cb(liste(s)), hata);
}
export function konumlariDinle(cb, hata) { // yönetici
  return onSnapshot(query(collection(db, 'konumlar'), limit(5000)), s => {
    const m = {}; s.docs.forEach(d => { m[d.id] = d.data(); }); cb(m);
  }, hata);
}
export async function fotoGetir(id) {
  const s = await getDoc(doc(db, 'fotolar', id));
  return s.exists() ? s.data().foto : '';
}
export async function konumGetir(id) {
  const s = await getDoc(doc(db, 'konumlar', id));
  return s.exists() ? s.data() : null;
}
export const yazitGuncelle = (id, veri) => updateDoc(doc(db, 'yazitlar', id), veri);
export async function yazitSil(id) {
  const b = writeBatch(db);
  ['yazitlar', 'fotolar', 'konumlar'].forEach(k => b.delete(doc(db, k, id)));
  await b.commit();
}

export function hataMetni(e) {
  const k = e?.code || '';
  if (k.includes('permission-denied')) return 'Bu işlem için yetkiniz yok.';
  if (k.includes('unavailable') || k.includes('network')) return 'İnternete bağlanılamadı.';
  if (k.includes('invalid-credential') || k.includes('wrong-password') || k.includes('user-not-found')) return 'E-posta ya da şifre hatalı.';
  if (k.includes('email-already-in-use')) return 'Bu e-posta ile zaten bir hesap var. Giriş yapın.';
  if (k.includes('weak-password')) return 'Şifre en az 6 karakter olmalı.';
  if (k.includes('invalid-email')) return 'E-posta adresi hatalı.';
  if (k.includes('too-many-requests')) return 'Çok fazla deneme yapıldı. Biraz bekleyin.';
  if (k.includes('resource-exhausted')) return 'Günlük ücretsiz kullanım sınırı doldu. Yarın tekrar deneyin.';
  if (k.includes('operation-not-allowed')) return 'Bu giriş yöntemi Firebase konsolunda açılmamış.';
  return 'Bir sorun oluştu. Tekrar deneyin.';
}
