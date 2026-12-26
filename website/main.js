const toast = document.querySelector('.toast');
let toastTimer;

// Once the hero has printed in, drop the dot mask so the image is drawn plainly.
const heroImage = document.querySelector('.hero-img');
const printed = () => heroImage?.classList.add('is-printed');
heroImage?.addEventListener('animationend', printed);
if (heroImage && getComputedStyle(heroImage).animationName === 'none') printed();

function say(message, ms = 2200) {
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), ms);
}

// Copy buttons: a command in data-copy, or the text of another element in data-copy-from.
for (const button of document.querySelectorAll('[data-copy], [data-copy-from]')) {
  button.addEventListener('click', async () => {
    const text = button.dataset.copy ?? document.querySelector(button.dataset.copyFrom)?.textContent ?? '';
    const before = button.textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
      say(button.dataset.copied ?? 'Copied');
      setTimeout(() => { button.textContent = before; }, 1800);
    } catch {
      if (button.dataset.copyFrom) {
        showSetup('agent');
        document.querySelector('#install').scrollIntoView();
        say('Select the prompt and copy it', 4000);
      } else say(`Copy this command: ${text}`, 4000);
    }
  });
}

// Install tabs: do it yourself, or hand your agent a prompt.
const setupTabs = [...document.querySelectorAll('[data-setup-tab]')];
function showSetup(which) {
  for (const tab of setupTabs) {
    const on = tab.id === `tab-${which}`;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !on;
  }
}
for (const [i, tab] of setupTabs.entries()) {
  tab.addEventListener('click', () => showSetup(tab.id.replace('tab-', '')));
  tab.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = setupTabs[(i + (e.key === 'ArrowRight' ? 1 : setupTabs.length - 1)) % setupTabs.length];
    next.focus();
    showSetup(next.id.replace('tab-', ''));
  });
}

// The demo video plays only while it is on screen, and never on its own for people who prefer less motion.
const video = document.querySelector('[data-autoplay]');
const toggle = document.querySelector('[data-video-toggle]');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let pausedByUser = calm;
const label = () => {
  toggle.textContent = video.paused ? 'Play' : 'Pause';
  toggle.setAttribute('aria-label', video.paused ? 'Play the demo' : 'Pause the demo');
};
if (video && toggle) {
  video.addEventListener('play', label);
  video.addEventListener('pause', label);
  label();
  toggle.addEventListener('click', () => {
    pausedByUser = !video.paused;
    if (video.paused) void video.play();
    else video.pause();
  });
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !pausedByUser) void video.play().catch(() => {});
    else if (!entry.isIntersecting) video.pause();
  }, { threshold: 0.35 }).observe(video);
}

// The try-it panel: a copy of the Kesar Mahal hero. Each change updates the card, the lines of Hero.tsx that
// Brushup would write, and pinned notes show up the way Claude reads them in .brushup/notes.md.
const mini = document.querySelector('[data-mini]');
if (mini) {
  const els = Object.fromEntries([...mini.querySelectorAll('[data-el]')].map((el) => [el.dataset.el, el]));
  const $ = (s) => document.querySelector(s);
  const target = $('[data-target]');
  const pickBox = $('[data-picks]');
  const padBox = $('[data-pads]');
  const moveBtns = [...document.querySelectorAll('[data-move]')];
  const delBtn = $('[data-delete]');
  const checksOut = $('[data-checks]');
  const checkCount = $('[data-check-count]');
  const diff = $('[data-diff]');
  const count = $('[data-count]');
  const notesOut = $('[data-notes]');
  const noteCount = $('[data-note-count]');
  const noteText = $('[data-note-text]');
  const out = $('[data-out]');
  // The code beside the panel: Hero.tsx, or the notes file once a note is being written.
  const showOut = (which) => { out.dataset.out = which; };
  $('#pt-note').addEventListener('click', () => showOut('notes'));
  for (const id of ['#pt-style', '#pt-check']) $(id).addEventListener('click', () => showOut('diff'));

  const SIZES = { sm: '0.875rem', base: '1rem', lg: '1.125rem', xl: '1.25rem', '2xl': '1.5rem', '3xl': '1.875rem', '4xl': '2.25rem', '5xl': '3rem' };
  const SPACE = { '[15px]': '15px', 0: '0', 2: '8px', 4: '16px', 6: '24px', 8: '32px', 10: '40px' };
  const COLORS = { night: 'var(--night)', laterite: 'var(--ink)', rose: 'var(--rose)', teal: 'var(--teal)', muted: 'var(--night)', 'stone-400': 'rgb(42 18 8 / 0.4)' };

  /* What each element is in the source, and how its class list is written. */
  const SPEC = {
    eyebrow: { line: 9, tag: 'p', pads: ['0', '2', '4', '6'], start: { size: 'sm', color: 'laterite', pad: '[15px]' } },
    title: { line: 10, tag: 'h1', pads: ['0', '2', '4', '6'], start: { size: '5xl', color: 'night', pad: '0' } },
    body: { line: 11, tag: 'p', pads: ['0', '2', '4', '6'], start: { size: 'lg', color: 'stone-400', pad: '0' } },
    button: { line: 13, tag: 'Button', pads: ['4', '6', '8', '10'], start: { size: 'sm', color: 'laterite', pad: '6' }, button: true },
  };
  const cls = (key, s) => {
    const pad = SPEC[key].button ? `px-${s.pad}` : s.pad === '0' ? '' : `py-${s.pad}`;
    const colour = SPEC[key].button ? `bg-${s.color}` : `text-${s.color}`;
    return [key === 'title' ? 'font-display' : '', `text-${s.size}`, colour, pad].filter(Boolean).join(' ');
  };

  const ORDER = ['eyebrow', 'title', 'body', 'button'];
  const NAMES = { eyebrow: 'Eyebrow', title: 'Title', body: 'Text', button: 'Button' };
  const state = {};
  const notes = [];
  let order = [...ORDER];
  let selected = 'title';
  let edits = 0;
  const reset = () => {
    for (const [key, spec] of Object.entries(SPEC)) state[key] = { ...spec.start, text: spec.text };
    order = [...ORDER];
  };
  // Elements that kept their relative order: the longest run of the original order still in sequence.
  const stableKeys = () => {
    let best = [];
    for (let m = 1; m < 1 << order.length; m++) {
      const pick = order.filter((_, i) => m & (1 << i));
      if (pick.length > best.length && pick.every((k, i) => !i || ORDER.indexOf(pick[i - 1]) < ORDER.indexOf(k))) best = pick;
    }
    return new Set(best);
  };

  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const jsx = (key, s) => `${SPEC[key].button ? '  ' : ''}<${SPEC[key].tag} className="${cls(key, s)}">${s.text}</${SPEC[key].tag}>`;

  function paint(key) {
    const el = els[key];
    const s = state[key];
    el.style.fontSize = SIZES[s.size];
    if (SPEC[key].button) {
      el.style.background = COLORS[s.color];
      el.style.paddingInline = SPACE[s.pad];
    } else {
      el.style.color = COLORS[s.color];
      el.style.paddingBlock = SPACE[s.pad];
    }
    if (el.getAttribute('contenteditable') !== 'true' && el.textContent !== s.text) el.textContent = s.text;
  }

  function line(no, text, kind = '', marks = []) {
    let html = esc(text);
    for (const m of marks) if (m) html = html.replace(esc(m), `<mark>${esc(m)}</mark>`);
    const sign = kind === 'del' ? '-' : kind === 'add' ? '+' : ' ';
    return `<span class="${kind}"><span class="ln">${no}</span>${sign} ${html}</span>`;
  }

  function block(key, s, kind, marks = []) {
    const rows = [];
    if (key === 'button') rows.push(line(12, '<div className="mt-8 flex gap-3">', kind));
    rows.push(line(SPEC[key].line, jsx(key, s), kind, marks));
    if (key === 'button') rows.push(line(14, '</div>', kind));
    return rows;
  }

  function renderDiff() {
    const rows = [];
    const stable = stableKeys();
    let i = 0;
    let j = 0;
    while (i < ORDER.length || j < order.length) {
      const was = ORDER[i];
      const now = order[j];
      if (was && !stable.has(was)) { rows.push(...block(was, { ...SPEC[was].start, text: SPEC[was].text }, 'del')); i++; continue; }
      if (now && !stable.has(now)) { rows.push(...block(now, state[now], 'add')); j++; continue; }
      const key = was;
      const before = { ...SPEC[key].start, text: SPEC[key].text };
      if (jsx(key, before) === jsx(key, state[key])) rows.push(...block(key, before));
      else {
        const wasCls = cls(key, before).split(' ');
        const nowCls = cls(key, state[key]).split(' ');
        const textChanged = before.text !== state[key].text;
        rows.push(
          ...block(key, before, 'del', [...wasCls.filter((c) => !nowCls.includes(c)), textChanged ? before.text : '']),
          ...block(key, state[key], 'add', [...nowCls.filter((c) => !wasCls.includes(c)), textChanged ? state[key].text : '']),
        );
      }
      i++; j++;
    }
    diff.innerHTML = rows.join('');
    const first = diff.querySelector('.del, .add');
    diff.scrollTop = first ? Math.max(0, first.offsetTop - diff.offsetTop - 14) : 0;
    count.textContent = edits === 0 ? 'No edits yet' : `${edits} ${edits === 1 ? 'edit' : 'edits'} written, 0 prompts`;
  }

  function renderNotes() {
    for (const el of Object.values(els)) el.removeAttribute('data-pin');
    notes.forEach((n, i) => { if (!els[n.key].hasAttribute('data-pin')) els[n.key].dataset.pin = String(i + 1); });
    if (!notes.length) {
      notesOut.textContent = 'Pin a note and it shows up here, the way Claude reads it.';
      noteCount.textContent = 'No notes yet';
      return;
    }
    notesOut.textContent = notes.map((n, i) => {
      const spec = SPEC[n.key];
      return `## ${i + 1}. ${spec.tag}\n\n${n.text}\n\n- Where: src/components/Hero.tsx:${spec.line}\n- Element: <${spec.tag}> class="${cls(n.key, state[n.key])}"`;
    }).join('\n\n');
    noteCount.textContent = `${notes.length} open ${notes.length === 1 ? 'note' : 'notes'} for Claude`;
  }

  /* The problems Checks finds on this card, and the one-click fix for each. */
  const CHECKS = [
    { key: 'body', find: (s) => s.color === 'stone-400', text: 'Text is hard to read: 2.6:1, needs 4.5:1', fix: { color: 'muted' } },
    { key: 'eyebrow', find: (s) => s.pad === '[15px]', text: 'Spacing of 15px is off the 4px grid', fix: { pad: '4' } },
  ];
  function renderChecks() {
    for (const el of Object.values(els)) el.classList.remove('is-flag');
    const open = CHECKS.filter((c) => order.includes(c.key) && c.find(state[c.key]));
    checkCount.textContent = open.length ? String(open.length) : '';
    if (!open.length) {
      const li = document.createElement('li');
      li.className = 'checks-ok';
      li.textContent = 'No problems found.';
      checksOut.replaceChildren(li);
      return;
    }
    checksOut.replaceChildren(...open.map((c) => {
      const li = document.createElement('li');
      li.innerHTML = `<span><b>${NAMES[c.key]}</b>${c.text}</span>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Fix';
      b.addEventListener('click', () => { selected = c.key; change(c.fix); });
      li.append(b);
      li.addEventListener('mouseenter', () => els[c.key].classList.add('is-flag'));
      li.addEventListener('mouseleave', () => els[c.key].classList.remove('is-flag'));
      return li;
    }));
  }

  function chip(label, pressed, onPick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('aria-pressed', String(pressed));
    b.addEventListener('click', onPick);
    return b;
  }

  function renderPanel() {
    const spec = SPEC[selected];
    const s = state[selected];
    target.textContent = `‹${spec.tag}› Hero.tsx:${spec.line}`;
    for (const [key, el] of Object.entries(els)) {
      el.classList.toggle('is-sel', key === selected);
      el.hidden = !order.includes(key);
      el.style.order = String(order.indexOf(key));
    }
    pickBox.replaceChildren(...order.map((key) => chip(NAMES[key], key === selected, () => select(key))));
    padBox.replaceChildren(...spec.pads.map((p) => chip(String(Number(p) * 4), s.pad === p, () => change({ pad: p }))));
    const at = order.indexOf(selected);
    moveBtns[0].disabled = at <= 0;
    moveBtns[1].disabled = at >= order.length - 1;
    delBtn.disabled = order.length <= 1;
  }

  function arrange(next) {
    order = next;
    edits += 1;
    showOut('diff');
    renderPanel();
    renderDiff();
    renderNotes();
    renderChecks();
  }
  for (const b of moveBtns) b.addEventListener('click', () => {
    const at = order.indexOf(selected);
    const to = at + Number(b.dataset.move);
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    [next[at], next[to]] = [next[to], next[at]];
    arrange(next);
  });
  delBtn.addEventListener('click', () => {
    if (order.length <= 1) return;
    const at = order.indexOf(selected);
    const next = order.filter((k) => k !== selected);
    for (let n = notes.length - 1; n >= 0; n--) if (notes[n].key === selected) notes.splice(n, 1);
    selected = next[Math.min(at, next.length - 1)];
    arrange(next);
  });

  function change(patch) {
    const s = state[selected];
    const before = JSON.stringify(s);
    Object.assign(s, patch);
    if (JSON.stringify(s) !== before) edits += 1;
    showOut('diff');
    paint(selected);
    renderPanel();
    renderDiff();
    renderNotes();
    renderChecks();
  }

  function select(key) {
    selected = key;
    renderPanel();
  }

  function retype(key) {
    const el = els[key];
    select(key);
    el.setAttribute('contenteditable', 'true');
    el.focus();
    getSelection()?.selectAllChildren(el);
    const done = (keep) => {
      el.removeAttribute('contenteditable');
      el.removeEventListener('keydown', onKey);
      el.removeEventListener('blur', onBlur);
      const text = el.textContent.replace(/\s+/g, ' ').trim();
      if (keep && text && text !== state[key].text) {
        state[key].text = text;
        edits += 1;
        showOut('diff');
        renderDiff();
      }
      paint(key);
    };
    const onKey = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); done(true); el.blur(); }
      if (e.key === 'Escape') { e.preventDefault(); el.textContent = state[key].text; done(false); el.blur(); }
    };
    const onBlur = () => done(true);
    el.addEventListener('keydown', onKey);
    el.addEventListener('blur', onBlur);
  }

  for (const [key, el] of Object.entries(els)) {
    SPEC[key].text = el.textContent.trim();
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Select the ${key === 'body' ? 'paragraph' : key}`);
    el.addEventListener('click', () => { if (el.getAttribute('contenteditable') !== 'true') select(key); });
    el.addEventListener('dblclick', () => retype(key));
    el.addEventListener('keydown', (e) => {
      if (el.getAttribute('contenteditable') === 'true') return;
      if (e.key === 'Enter') { e.preventDefault(); retype(key); }
      if (e.key === ' ') { e.preventDefault(); select(key); }
    });
  }

  $('[data-note-form]').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = noteText.value.trim();
    if (!text) { noteText.focus(); return; }
    notes.push({ key: selected, text });
    noteText.value = '';
    renderNotes();
    say('Note pinned. Claude reads it with the file and line.');
  });

  $('[data-reset]').addEventListener('click', () => {
    reset();
    edits = 0;
    notes.length = 0;
    for (const key of Object.keys(SPEC)) paint(key);
    renderPanel();
    renderDiff();
    renderNotes();
    renderChecks();
  });

  reset();
  for (const key of Object.keys(SPEC)) paint(key);
  renderPanel();
  renderDiff();
  renderChecks();
}

// The hero's Hero.tsx card: size and colour restyle the headline, and the line updates.
const heroCard = document.querySelector('[data-hero-card]');
if (heroCard) {
  const title = document.querySelector('[data-hero-title]');
  const heroDiff = heroCard.querySelector('[data-hero-diff]');
  const saved = heroCard.querySelector('[data-hero-saved]');
  const SCALE = { '5xl': 0.72, '6xl': 0.86, '7xl': 1, '8xl': 1.14 };
  const INK = { night: '#2a1208', laterite: '#8e3412', rose: '#c8185e', teal: '#155e68' };
  const hero = { size: '7xl', color: 'night' };
  const pick = (group, key) => heroCard.querySelector(group).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    for (const o of b.parentElement.children) o.setAttribute('aria-pressed', String(o === b));
    hero[key] = b.dataset.v;
    title.style.setProperty('--title-scale', SCALE[hero.size]);
    title.style.color = INK[hero.color];
    const was = 'className="text-7xl text-night"';
    const now = `className="text-${hero.size} text-${hero.color}"`;
    heroDiff.innerHTML = was === now ? `<span>  ${was}</span>` : `<span class="del">- ${was}</span><span class="add">+ ${now}</span>`;
    saved.innerHTML = '<i></i>Saved';
  });
  pick('[data-hero-sizes]', 'size');
  pick('[data-hero-colors]', 'color');
}

// Feature examples: one card, three tabs.
const ftabs = [...document.querySelectorAll('[data-ftab]')];
const showF = (tab) => {
  for (const t of ftabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  }
};
ftabs.forEach((t, i) => {
  t.addEventListener('click', () => showF(t));
  t.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = ftabs[(i + (e.key === 'ArrowRight' ? 1 : ftabs.length - 1)) % ftabs.length];
    next.focus();
    showF(next);
  });
});

// Try-it panel tabs: Style and Note.
const ptabs = [...document.querySelectorAll('[data-ptab]')];
for (const t of ptabs) {
  t.addEventListener('click', () => {
    for (const o of ptabs) {
      const on = o === t;
      o.setAttribute('aria-selected', String(on));
      o.tabIndex = on ? 0 : -1;
      document.getElementById(o.getAttribute('aria-controls')).hidden = !on;
    }
  });
}

// Under the hero: last month's npm downloads once they are worth showing, else the line already in the page.
const ENOUGH_DOWNLOADS = 2000;
const proof = document.querySelector('[data-npm]');
if (proof) {
  fetch('https://api.npmjs.org/downloads/point/last-month/brushup')
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (!d || !(d.downloads >= ENOUGH_DOWNLOADS)) return;
      proof.innerHTML = `<b>${d.downloads.toLocaleString('en')}</b> downloads on npm in the last month`;
    })
    .catch(() => {});
}

// Phone and tablet menu.
const navToggle = document.querySelector('[data-nav-toggle]');
const navMenu = document.querySelector('[data-nav-menu]');
function setMenu(open) {
  navToggle.setAttribute('aria-expanded', String(open));
  navMenu.hidden = !open;
}
navToggle?.addEventListener('click', () => setMenu(navMenu.hidden));
navMenu?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !navMenu.hidden) { setMenu(false); navToggle.focus(); }
});
document.addEventListener('click', (e) => {
  if (!navMenu.hidden && !e.target.closest('.site-header')) setMenu(false);
});
