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
