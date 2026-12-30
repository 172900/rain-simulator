// 조작판 설명 풍선. 하나를 만들어 돌려쓴다. 브라우저 기본 풍선은 늦게 뜨고, 커서 밑에 떠 손잡이를 가리고, 키보드로는 읽을 수 없어 따로 만들었다.
const WAIT = 250; // 마우스를 올리고 뜨기까지(ms). 떠 있을 때 옆 항목으로 옮기면 바로 바뀐다
const GAP = 8;

// panel: 설명이 가리지 말아야 할 조작판
export function createTips(panel) {
  const tip = document.createElement('div'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); document.body.append(tip);
  let timer = 0; let keyboard = false; let over = null; const hide = () => { clearTimeout(timer); tip.classList.remove('on'); over = null; };

  // 조작판 왼쪽, 그 항목 높이에 놓는다. 왼쪽이 좁으면 조작판 아래, 거기도 좁으면 화면 맨 아래에 놓는다
  const show = (el, text) => {
    over = el; tip.textContent = text; const p = panel.getBoundingClientRect(); const r = el.getBoundingClientRect(); const w = tip.offsetWidth; const h = tip.offsetHeight; const beside = p.left - GAP - w >= GAP;
    const x = beside ? p.left - GAP - w : Math.max(GAP, Math.min(p.left, innerWidth - GAP - w)); const y = beside ? r.top + r.height / 2 - h / 2 : p.bottom + GAP;
    tip.style.left = `${Math.round(x)}px`; tip.style.top = `${Math.round(Math.max(GAP, Math.min(y, innerHeight - GAP - h)))}px`; tip.classList.add('on');
  };

  addEventListener('keydown', (e) => { keyboard = true; if (e.key === 'Escape') hide(); }, true); addEventListener('pointerdown', () => { keyboard = false; }, true); addEventListener('scroll', hide, true); addEventListener('resize', hide);
  return {
    add(el, text) {
      el.dataset.tip = text; for (const c of [el, ...el.querySelectorAll('button, input, select, [tabindex]')]) if (c.matches('button, input, select, [tabindex]')) c.setAttribute('aria-description', text);
      // 터치에서는 띄우지 않는다. 손가락을 떼도 남아 조작을 가린다
      el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(timer); if (tip.classList.contains('on')) show(el, text); else timer = setTimeout(show, WAIT, el, text); });
      el.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(timer); timer = setTimeout(hide, 80); });
      el.addEventListener('focusin', () => { if (keyboard) { clearTimeout(timer); show(el, text); } }); el.addEventListener('focusout', () => { if (over === el && keyboard) hide(); });
    },
  };
}
