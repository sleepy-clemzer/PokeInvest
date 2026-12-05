// Visite guidée (driver.js) : présente chaque fonctionnalité à la première visite, relançable avec le bouton « ? ».
import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { t } from './i18n.js';

const DONE = 'pokeinvest.tour.done';
export const tourDone = () => { try { return localStorage.getItem(DONE) === '1'; } catch { return true; } };
const markDone = () => { try { localStorage.setItem(DONE, '1'); } catch { /* navigation privée */ } };

/** Sur téléphone, les onglets défilent horizontalement : on amène l'onglet présenté au centre. */
function revealTab(el) {
  const nav = el?.closest('.tabs');
  if (nav && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = el.offsetLeft - (nav.clientWidth - el.offsetWidth) / 2;
}

const TAB_STEPS = [
  ['watchlist', 'tour.watchlist'],
  ['binder', 'tour.binder'],
  ['focus', 'tour.focus'],
  ['collections', 'tour.collections'],
  ['calendar', 'tour.calendar'],
  ['trades', 'tour.trades'],
  ['invest', 'tour.invest'],
  ['sealed', 'tour.sealed'],
  ['pulls', 'tour.pulls'],
  ['quiz', 'tour.quiz'],
];

export function startTour({ loggedIn }) {
  const step = (element, key, side = 'bottom') => ({
    element,
    popover: { title: t(`${key}.title`), description: t(`${key}.text`), side, align: 'start' },
  });
  const exists = (sel) => document.querySelector(sel);
  const steps = [
    { popover: { title: t('tour.welcome.title'), description: t('tour.welcome.text') } },
    step('.search', 'tour.search'),
    ...TAB_STEPS.filter(([id]) => exists(`[data-tour="tab-${id}"]`)).map(([id, key]) => step(`[data-tour="tab-${id}"]`, key)),
    exists('.account-profile') ? step('.account-profile', 'tour.profile', 'left')
      : exists('.topbar .btn-discord') ? step('.topbar .btn-discord', loggedIn ? 'tour.profile' : 'tour.login', 'left') : null,
    exists('.topbar .themes') ? step('.topbar .themes', 'tour.theme') : null,
    exists('.topbar .langs') ? step('.topbar .langs', 'tour.langs', 'left') : null,
    exists('[data-tour="help"]') ? step('[data-tour="help"]', 'tour.help', 'left') : null,
  ].filter(Boolean);

  const d = driver({
    steps,
    showProgress: true,
    progressText: t('{{current}} sur {{total}}'),
    nextBtnText: t('Suivant →'),
    prevBtnText: t('← Retour'),
    doneBtnText: t('C’est parti !'),
    allowClose: true,
    overlayOpacity: 0.55,
    stagePadding: 6,
    stageRadius: 14,
    popoverClass: 'pi-tour',
    onHighlightStarted: (el) => revealTab(el),
    onDestroyed: markDone,
  });
  d.drive();
  return d;
}
