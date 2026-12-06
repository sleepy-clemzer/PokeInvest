// Notifications du Défi du jour (Web Push) : abonnement depuis le profil de dresseur.
import { useEffect, useState } from 'react';
import { trainerApi } from './api.js';
import { t } from './i18n.js';

const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

function keyBytes(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Enregistre le service worker (site installable, ouverture rapide, notifications). */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

export function PushToggle() {
  const [state, setState] = useState('loading'); // loading | unsupported | ios-install | no-key | off | on | denied
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      if (isIos() && !standalone()) return setState('ios-install');
      if (!supported()) return setState('unsupported');
      const { key } = await trainerApi.pushKey().catch(() => ({ key: null }));
      if (!key) return setState('no-key');
      if (Notification.permission === 'denied') return setState('denied');
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setState(sub ? 'on' : 'off');
    })().catch(() => setState('unsupported'));
  }, []);

  const enable = async () => {
    setError(null);
    try {
      const { key } = await trainerApi.pushKey();
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return setState(permission === 'denied' ? 'denied' : 'off');
      const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register('/sw.js'));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
      await trainerApi.push(sub.toJSON(), true);
      setState('on');
    } catch (e) { setError(e.message); }
  };
  const disable = async () => {
    setError(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await trainerApi.push(sub.toJSON(), false); await sub.unsubscribe(); }
      setState('off');
    } catch (e) { setError(e.message); }
  };

  const msg = {
    unsupported: t('Ton navigateur ne gère pas les notifications.'),
    'ios-install': t('Sur iPhone : installe d’abord Dresseur Capital sur l’écran d’accueil (Safari → Partager → « Sur l’écran d’accueil »), puis ouvre l’appli pour activer le rappel.'),
    'no-key': t('Les notifications ne sont pas encore configurées sur le serveur.'),
    denied: t('Notifications bloquées : autorise-les pour Dresseur Capital dans les réglages du téléphone ou du navigateur.'),
  }[state];

  return (
    <div className="push-toggle">
      <p className="my-copy-title">{t('Rappel du Défi du jour')}</p>
      {state === 'loading' ? null : msg ? <p className="muted small">{msg}</p> : (
        <>
          <p className="muted small">{t('Une notification le matin si tu n’as pas encore joué le Défi du jour.')}</p>
          {state === 'on'
            ? <button type="button" className="btn" onClick={disable}>{t('Désactiver le rappel')}</button>
            : <button type="button" className="btn btn-primary" onClick={enable}>{t('🔔 Me rappeler le Défi du jour')}</button>}
        </>
      )}
      {error && <p className="hint error">{t('Échec : {e}', { e: error })}</p>}
    </div>
  );
}
