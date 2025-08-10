// gx-sticky.js  — минимальный «мозг» в стиле S’CAPE
;(() => {
  const APP = 'sticky'; // фильтр по data-gx="sticky"

  // ====== утилиты ======
  const $all = (sel, root=document) => Array.from(root.querySelectorAll(sel));
  const rect = el => el.getBoundingClientRect();
  const overlapRatio = (a, b) => {
    const A = rect(a), B = rect(b);
    const w = Math.max(0, Math.min(A.right,B.right) - Math.max(A.left,B.left));
    const h = Math.max(0, Math.min(A.bottom,B.bottom) - Math.max(A.top,B.top));
    const area = w*h, abase = (A.width*A.height) || 1;
    return area / abase;
  };
  const show = el => el && (el.style.visibility = 'visible');
  const hide = el => el && (el.style.visibility = 'hidden');

  // ближайший «контейнер группы» (после группировки маркер становится дочерним)
  function groupRoot(marker) {
    // 1) если маркер внутри группы — её контейнер обычно positioned
    let p = marker.parentElement;
    while (p && getComputedStyle(p).position === 'static') p = p.parentElement;
    return p || marker.parentElement || marker;
  }

  // ====== парсинг настроек слайда ======
  function getPageOptions() {
    const fn = document.querySelector('[data-gx="sticky"][data-role="function"]');
    const opts = {
      threshold: (fn && parseFloat(fn.dataset.threshold)) || 0.35,
      hideOnMatch: !fn || fn.dataset.hide === undefined ? true : fn.dataset.hide !== '0',
      debug: !!(fn && fn.dataset.debug === '1')
    };
    return opts;
  }

  // ====== сбор всех маркеров ======
  function collect() {
    const objs = $all('[data-gx="sticky"][data-role="object"]');
    const aims = $all('[data-gx="sticky"][data-role="aim"]');
    const onMX   = $all('[data-gx="sticky"][data-role="on"]');
    const offMX  = $all('[data-gx="sticky"][data-role="off"]');
    const onoff  = $all('[data-gx="sticky"][data-role="onoff"]');   // object правильный, cible нет
    const offon  = $all('[data-gx="sticky"][data-role="offon"]');   // cible правильная, object нет
    const gOn    = $all('[data-gx="sticky"][data-role="global-on"]');
    const gOff   = $all('[data-gx="sticky"][data-role="global-off"]');

    // сгруппируем по номеру
    const byNum = new Map();
    function add(el, key){
      const n = el.dataset.num;
      if (!n) return;
      if (!byNum.has(n)) byNum.set(n, { num: n, objects:[], aims:[], on:[], off:[], onoff:[], offon:[] });
      byNum.get(n)[key].push(el);
    }
    objs.forEach(el => add(el, 'objects'));
    aims.forEach(el => add(el, 'aims'));
    onMX.forEach(el => add(el, 'on'));
    offMX.forEach(el => add(el, 'off'));
    onoff.forEach(el => add(el, 'onoff'));
    offon.forEach(el => add(el, 'offon'));

    return { byNum, gOn, gOff };
  }

  // ====== логика прилипания и обратной связи ======
  const matched = new Set();
  let rafId = null;

  function setIndividualFeedback(pack, state) {
    // state: 'ok' | 'mismatch-object' | 'mismatch-aim' | 'off'
    // сперва всё скрыть
    [...pack.on, ...pack.off, ...pack.onoff, ...pack.offon].forEach(hide);

    if (state === 'ok')         pack.on.forEach(show);
    else if (state === 'off')   pack.off.forEach(show);
    else if (state === 'mismatch-object') pack.offon.forEach(show);
    else if (state === 'mismatch-aim')    pack.onoff.forEach(show);
  }

  function setGlobalFeedback(allMatched, gOn, gOff) {
    if (allMatched) {
      gOn.forEach(show); gOff.forEach(hide);
    } else {
      gOn.forEach(hide); gOff.forEach(show);
    }
  }

  function loop() {
    const opts = getPageOptions();
    const { byNum, gOn, gOff } = collect();

    // по умолчанию скрываем все индивидуальные маркеры (если автор их добавил)
    byNum.forEach(pack => setIndividualFeedback(pack, null));

    // проверяем пары
    byNum.forEach(pack => {
      if (matched.has(pack.num)) return;
      const obj = pack.objects.map(groupRoot)[0];
      const aim = pack.aims.map(groupRoot)[0];
      if (!obj || !aim) return;

      const ratio = overlapRatio(obj, aim);

      if (ratio >= opts.threshold) {
        matched.add(pack.num);

        // «зафиксировать»: скрыть группу объекта либо отключить события
        if (opts.hideOnMatch) {
          groupRoot(pack.objects[0]).style.visibility = 'hidden';
        } else {
          groupRoot(pack.objects[0]).style.pointerEvents = 'none';
        }

        setIndividualFeedback(pack, 'ok');
        document.dispatchEvent(new CustomEvent('gx:sticky:match', { detail: { num: pack.num, obj, aim }}));
      } else {
        // можно подсветить неправильные состояния, когда объект явно пересёкся не со своей целью
        // (упрощённо показываем OFF — при желании расширяй логикой)
        // setIndividualFeedback(pack, 'off');
      }
    });

    // глобальная обратная связь
    const total = byNum.size;
    const ok = matched.size;
    setGlobalFeedback(total > 0 && ok === total, gOn, gOff);

    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (rafId) return;
    // спрячем все ON/OFF/… на старте
    const hideRoles = ['on','off','onoff','offon','global-on','global-off'];
    hideRoles.forEach(role => $all(`[data-gx="sticky"][data-role="${role}"]`).forEach(hide));
    requestAnimationFrame(loop);
  }

  function reset() {
    matched.clear();
    // вернуть видимость всем OBJECT
    $all('[data-gx="sticky"][data-role="object"]').forEach(m => {
      const r = groupRoot(m);
      r.style.visibility = 'visible';
      r.style.pointerEvents = '';
    });
    // спрятать все обратные связи
    ['on','off','onoff','offon','global-on','global-off'].forEach(role => {
      $all(`[data-gx="sticky"][data-role="${role}"]`).forEach(hide);
    });
  }

  // экспорт простого API (на случай, если захочешь кнопку Reset/Validate)
  window.GX_STICKY = {
    reset,
    validate() {
      const { byNum } = collect();
      return { total: byNum.size, correct: matched.size, pending: Math.max(0, byNum.size - matched.size) };
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    // автозапуск, если на странице есть «function»-маркер
    const fn = document.querySelector('[data-gx="sticky"][data-role="function"]');
    if (fn && (fn.dataset.autostart === undefined || fn.dataset.autostart === '1')) {
      start();
    }
    // если автор добавляет маркеры «на лету» — подхватим
    const mo = new MutationObserver(() => {/* цикл сам перечитывает DOM в loop() */});
    mo.observe(document.body, {childList:true, subtree:true});
  });
})();
