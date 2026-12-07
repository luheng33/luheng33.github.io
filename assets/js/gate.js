/* ============================================================
   assets/js/gate.js —— 「问答门」：进站先回答一个问题（相当于一个很轻的密码）
   ------------------------------------------------------------
   ★ 这是纯前端的"门牌"，不是锁。主页托管在 GitHub Pages（静态、公开仓库）：页面内容、
     content/*.js、文章 .md 都是公开文件，任何人读源码或直接打开文件链接都看得到；
     姓名这类答案本身也是公开信息。它只能挡住随手点进来的人。真要保密的内容不要放进这个仓库。
   日常不用改这个文件。设置答案：node scripts/设置问答门.js 答案1 答案2 …   关掉：… --off
   工作方式：放在每个页面的 <head> 里、先于页面内容执行。没通过时给 <html> 加上 gate-locked，
   把页面内容全部藏起来（所以不会先闪出内容再盖上）；通过后记在本机 localStorage 里，
   之后 GATE.days 天内不再问。答案的比对是 PBKDF2 哈希，文件里没有答案本身。
   设置缺失或损坏时不设门（宁可敞开，也不把自己锁在外面）；scripts/检查.js 会在发布前报出来。
   ============================================================ */
(function () {
  'use strict';
  var G = window.GATE;
  if (!G || !G.enabled || !G.salt || !G.version || !Array.isArray(G.hashes) || !G.hashes.length) return;

  var KEY = 'gate-ok';

  /* 1. 通过记录：存 { 时间, 设置版本 }。超过 GATE.days 天、或答案/设置改了（版本变了），就作废 */
  function readStore(kind) {
    try { return JSON.parse(window[kind].getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function valid(o) {
    var now = Date.now();
    return !!o && o.v === G.version && typeof o.t === 'number' && o.t <= now + 60000 && now - o.t < (G.days || 30) * 864e5;
  }
  function remember() {
    var v = JSON.stringify({ t: Date.now(), v: G.version });
    try { window.localStorage.setItem(KEY, v); } catch (e) {
      try { window.sessionStorage.setItem(KEY, v); } catch (e2) { /* 都存不了（隐私模式等）：刷新后要再答一次，不影响使用 */ }
    }
  }
  if (valid(readStore('localStorage')) || valid(readStore('sessionStorage'))) return;

  /* 2. 语言：和 core.js 同一套规则（网址 ?lang= → 上次的选择 → 浏览器语言） */
  var LANG = (function () {
    var m = /[?&]lang=(zh|en)(?:&|#|$)/.exec(window.location.search);
    if (m) return m[1];
    try { var s = window.localStorage.getItem('lang'); if (s === 'zh' || s === 'en') return s; } catch (e) { /* 忽略 */ }
    return /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
  })();
  var T = LANG === 'en'
    ? { title: 'Verification', lead: 'One quick question before you enter', enter: 'Enter', empty: 'Please type an answer', wrong: 'Not quite — please try again',
        nosupport: 'This browser can’t verify the answer (it needs HTTPS and a recent browser).', other: '中文', otherLang: 'zh', label: 'Answer' }
    : { title: '访问验证', lead: '进入之前，请回答一个问题', enter: '进入', empty: '请先写下答案', wrong: '答案不对，再试一次',
        nosupport: '当前浏览器无法验证答案（需要 HTTPS 和较新的浏览器）', other: 'EN', otherLang: 'en', label: '答案' };
  var QUESTION = (G.question && (G.question[LANG] || G.question.zh || G.question.en)) || '';

  /* 3. 先把页面藏起来。这段样式在 <head> 里就生效，内容一个字都不会闪出来 */
  var root = document.documentElement;
  root.classList.add('gate-locked');
  var style = document.createElement('style');
  style.id = 'gate-style';
  style.textContent =
    'html.gate-locked{overflow:hidden}' +
    'html.gate-locked body>*:not(#gate){display:none!important}' +
    '#gate{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;overflow:auto;' +
      'background:var(--bg,#fbfaf7);color:var(--text,#3b3b3f);font-family:var(--font-sans,system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif);line-height:1.6}' +
    '#gate .gate-card{width:100%;max-width:380px}' +
    '#gate .gate-dot{display:block;width:28px;height:28px;border-radius:50%;background:var(--accent,#8c2f39);margin:0 0 20px;position:relative}' +
    '#gate .gate-dot:after{content:"";position:absolute;left:9px;top:9px;width:10px;height:10px;border-radius:50%;background:#fff}' +
    '#gate h1{margin:0 0 6px;font-size:1.35rem;color:var(--heading,#16161a);letter-spacing:.02em}' +
    '#gate .gate-lead{margin:0 0 22px;color:var(--muted,#77767c);font-size:.95rem}' +
    '#gate label{display:block;margin:0 0 8px;font-size:1.05rem;color:var(--heading,#16161a)}' +
    '#gate input{display:block;width:100%;min-height:46px;padding:9px 12px;font:inherit;color:inherit;background:var(--card,#fff);border:1px solid var(--border,#e4e1d9);border-radius:var(--radius,10px)}' +
    '#gate input:focus{outline:2px solid var(--accent,#8c2f39);outline-offset:1px}' +
    '#gate button{display:block;width:100%;min-height:46px;margin-top:12px;font:inherit;font-weight:600;color:#fff;background:var(--accent,#8c2f39);border:0;border-radius:var(--radius,10px);cursor:pointer}' +
    '#gate button:disabled{opacity:.55;cursor:default}' +
    '#gate button:focus-visible,#gate a:focus-visible{outline:2px solid var(--accent,#8c2f39);outline-offset:2px}' +
    '#gate .gate-err{min-height:1.5em;margin:10px 0 0;font-size:.92rem;color:#b3261e}' +
    '@media (prefers-color-scheme:dark){#gate .gate-err{color:#f2877f}#gate button{color:#141311}}' +
    '#gate .gate-lang{margin:22px 0 0;font-size:.85rem}' +
    '#gate .gate-lang a{color:var(--muted,#77767c);text-decoration:none;border-bottom:1px solid var(--border,#e4e1d9)}';
  (document.head || root).appendChild(style);

  /* 标签页标题：锁着时换成中性的，否则标题栏里写着的姓名就是答案。页面脚本照常改标题，这里只负责先挡住、通过后还原 */
  var realTitle = document.title, titleEl = document.querySelector('title'), mo = null;
  function neutralTitle() { if (document.title !== T.title) { realTitle = document.title; document.title = T.title; } }
  neutralTitle();
  if (titleEl && window.MutationObserver) { mo = new MutationObserver(neutralTitle); mo.observe(titleEl, { childList: true, characterData: true, subtree: true }); }

  /* 4. 比对答案：规范化（必须和 scripts/设置问答门.js 的 norm 一致）后做 PBKDF2，和设置里的哈希比 */
  function norm(s) { return String(s).normalize('NFKC').toLowerCase().replace(/[\s·•.,，。、_\-—–'’"“”]+/g, ''); }
  function fromB64url(s) {
    var b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), out = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
    return out;
  }
  function toB64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function check(answer) {
    if (!window.crypto || !window.crypto.subtle || !window.TextEncoder) return Promise.reject(new Error('no-subtle'));
    var subtle = window.crypto.subtle;
    return subtle.importKey('raw', new TextEncoder().encode(norm(answer)), 'PBKDF2', false, ['deriveBits'])
      .then(function (key) { return subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64url(G.salt), iterations: G.iterations || 150000 }, key, 256); })
      .then(function (bits) { return G.hashes.indexOf(toB64url(new Uint8Array(bits))) !== -1; });
  }

  /* 5. 门的界面 */
  function build() {
    var wrap = document.createElement('div');
    wrap.id = 'gate';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'gate-title');

    var card = document.createElement('form');
    card.className = 'gate-card';
    card.setAttribute('autocomplete', 'off');
    card.noValidate = true;

    var dot = document.createElement('span'); dot.className = 'gate-dot'; dot.setAttribute('aria-hidden', 'true');
    var h = document.createElement('h1'); h.id = 'gate-title'; h.textContent = T.title;
    var lead = document.createElement('p'); lead.className = 'gate-lead'; lead.textContent = T.lead;
    var lab = document.createElement('label'); lab.htmlFor = 'gate-input'; lab.textContent = QUESTION;
    var inp = document.createElement('input');
    inp.id = 'gate-input'; inp.name = 'gate-answer'; inp.type = 'text'; inp.maxLength = 60;
    inp.setAttribute('autocomplete', 'off'); inp.setAttribute('autocapitalize', 'none'); inp.setAttribute('autocorrect', 'off');
    inp.setAttribute('spellcheck', 'false'); inp.setAttribute('enterkeyhint', 'go'); inp.setAttribute('aria-label', T.label + '：' + QUESTION);
    var btn = document.createElement('button'); btn.type = 'submit'; btn.textContent = T.enter;
    var err = document.createElement('p'); err.className = 'gate-err'; err.setAttribute('role', 'alert');
    var lang = document.createElement('p'); lang.className = 'gate-lang';
    var a = document.createElement('a');
    try { var u = new URL(window.location.href); u.searchParams.set('lang', T.otherLang); a.href = u.search + u.hash; } catch (e) { a.href = '?lang=' + T.otherLang; }
    a.textContent = T.other; a.id = 'gate-lang';
    lang.appendChild(a);

    [dot, h, lead, lab, inp, btn, err, lang].forEach(function (n) { card.appendChild(n); });
    wrap.appendChild(card);
    document.body.appendChild(wrap);

    var busy = false, wrong = 0;
    function say(msg) { err.textContent = msg || ''; }
    card.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (busy) return;
      if (!norm(inp.value)) { say(T.empty); inp.focus(); return; }
      busy = true; btn.disabled = true; say('');
      check(inp.value).then(function (ok) {
        if (ok) { unlock(); return; }
        wrong++; say(T.wrong); inp.select();
        setTimeout(function () { busy = false; btn.disabled = false; inp.focus(); }, Math.min(2500, 400 * wrong));   // 答错后稍等一下再能重试
      }).catch(function () { say(T.nosupport); busy = false; btn.disabled = false; });
    });
    inp.focus();
  }

  function unlock() {
    remember();
    if (mo) mo.disconnect();
    document.title = realTitle;
    var g = document.getElementById('gate'); if (g && g.parentNode) g.parentNode.removeChild(g);
    root.classList.remove('gate-locked');
    var s = document.getElementById('gate-style'); if (s && s.parentNode) s.parentNode.removeChild(s);
    try { window.dispatchEvent(new Event('gate-unlocked')); } catch (e) { /* 老浏览器没有 Event 构造函数：忽略 */ }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
