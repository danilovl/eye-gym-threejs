import { t } from '../core/i18n.js';

/** Right-hand card: exercise / how the eye is held / selected muscle. */
export function renderCard(el, { tab, sel, exId }) {
  const tabs = [['ex', t('ui.tabEx')], ['how', t('ui.tabHow')]];
  if (sel) tabs.push(['mus', t(`muscles.${sel}.name`)]);
  let h = '<div class="tabs">' + tabs.map(([k, label]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${label}</button>`).join('') + '</div>';

  if (tab === 'mus' && sel) {
    const m = k => t(`muscles.${sel}.${k}`);
    h += `<h4>${m('name')}</h4><dl>
      <dt>${t('ui.whatDoes')}</dt><dd>${m('act')}</dd>
      <dt>${t('ui.origin')}</dt><dd>${m('origin')}</dd>
      <dt>${t('ui.insertion')}</dt><dd>${m('ins')}</dd>
      <dt>${t('ui.nerve')}</dt><dd>${m('nerve')}</dd></dl>`;
  } else if (tab === 'ex') {
    h += exId
      ? `<h4>${t(`ex.${exId}.name`)}</h4><p>${t(`ex.${exId}.text`)}</p><p>${t(`ex.${exId}.why`)}</p>`
      : `<h4>${t('ui.chooseTitle')}</h4><p>${t('ui.chooseText')}</p>`;
  } else {
    h += `<h4>${t('howTitle')}</h4>` + t('how').map(p => `<p>${p}</p>`).join('');
  }
  el.innerHTML = h;
}
