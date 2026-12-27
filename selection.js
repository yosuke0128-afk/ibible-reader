'use strict';
// Shared by the standalone PC index and the PWA. Keep the original text separate from highlights.
function createVerseSelection(list, writeText) {
  const style = document.createElement('style');
  style.textContent = `
    .verse-actions{display:flex;align-items:center;gap:6px;min-width:0}
    .verse-actions a{margin:0;min-width:0;overflow-wrap:anywhere}
    .verse-actions label{display:grid;place-items:center;width:36px;height:40px;flex:none;cursor:pointer;margin:0 0 0 -7px}
    .verse-actions input[type=checkbox]{width:18px;height:18px;min-height:0;padding:0;margin:0;accent-color:#705536;cursor:pointer}
    .verse-actions .copy-verse{margin:0 0 0 auto;min-height:36px;padding:5px 9px;font-size:13px;flex:none}
    .result:has(.verse-actions input:checked){box-shadow:inset 3px 0 #876428;background:#fffaf0}
    .results:has(.verse-actions input:checked){padding-bottom:76px}
    .selection-bar:not([hidden]){position:fixed;left:50%;transform:translateX(-50%);bottom:calc(12px + env(safe-area-inset-bottom));z-index:20;display:flex;align-items:center;gap:4px;padding:5px;border:1px solid #d6cbbc;border-radius:14px;background:white;box-shadow:0 3px 16px #39230628;max-width:95vw}
    .selection-bar button{min-height:42px;font-size:14px;padding:7px 11px;border:0;border-radius:9px;background:#694e30;color:white;cursor:pointer}
    .selection-bar button:last-child{background:white;color:#694e30;white-space:nowrap}
    .selection-bar button:hover{filter:brightness(.94)}
  `;
  document.head.append(style);
  const bar = document.createElement('div');
  bar.className = 'selection-bar';
  bar.hidden = true;
  bar.innerHTML = '<button type="button" aria-live="polite"></button><button type="button" aria-label="選択をすべて解除">解除</button>';
  list.after(bar);
  const [copy, clear] = bar.children;
  const selected = new Map();
  let revision = 0, timer;
  function update() {
    revision++;
    clearTimeout(timer);
    bar.hidden = !selected.size;
    copy.textContent = '選択した' + selected.size + '節をコピー';
  }
  function reset() {
    for (const box of selected.keys()) box.checked = false;
    selected.clear();
    update();
  }
  clear.onclick = reset;
  copy.onclick = async () => {
    const current = revision;
    const text = Array.from(list.querySelectorAll('.verse-actions input:checked'), box => selected.get(box)).join('\n\n');
    if (!text || copy.disabled) return;
    copy.disabled = true;
    try {
      await writeText(text, copy);
      if (current === revision) copy.textContent = selected.size + '節をコピーしました';
    } catch {
      if (current === revision) copy.textContent = '失敗・もう一度コピー';
    } finally {
      copy.disabled = false;
      if (current === revision) timer = setTimeout(update, 2000);
    }
  };
  function header(link, text, single) {
    const row = document.createElement('div');
    row.className = 'verse-actions';
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.autocomplete = 'off';
    label.title = '複数の節を選んでコピー';
    box.setAttribute('aria-label', link.textContent + 'を選択');
    box.onchange = () => {
      if (box.checked) selected.set(box, text);
      else selected.delete(box);
      update();
    };
    label.append(box);
    if (!single) {
      single = document.createElement('button');
      single.type = 'button';
      single.className = 'secondary copy-verse';
      single.textContent = 'コピー';
      single.setAttribute('aria-label', link.textContent + 'をコピー');
      single.onclick = async () => {
        try { await writeText(text, single); single.textContent = 'コピー済'; }
        catch { single.textContent = '再試行'; }
        setTimeout(() => single.textContent = 'コピー', 1800);
      };
    }
    row.append(label, link, single);
    return row;
  }
  return {header, reset};
}
