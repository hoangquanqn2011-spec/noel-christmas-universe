import './greeting.css';
import type { Locale } from '@/contracts';
import { t, type TranslationKey } from '@/i18n';

export interface Greeting {
  readonly to: string;
  readonly from: string;
  readonly msg: string;
}

const clean = (value: string | null, max: number): string =>
  Array.from((value ?? '').trim())
    .slice(0, max)
    .join('');

export const parseGreeting = (hash: string): Greeting | null => {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const msg = clean(params.get('msg'), 240);
  if (!msg) return null;
  return { to: clean(params.get('to'), 40), from: clean(params.get('from'), 40), msg };
};

export const toHash = (greeting: Greeting): string => {
  const params = new URLSearchParams();
  const to = clean(greeting.to, 40);
  const from = clean(greeting.from, 40);
  const msg = clean(greeting.msg, 240);
  if (to) params.set('to', to);
  if (from) params.set('from', from);
  params.set('msg', msg);
  return `#${params.toString()}`;
};

/** Nights until the next 25 December; 0 on the day itself. */
export const nightsToChristmas = (now: Date): number => {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let target = Date.UTC(now.getFullYear(), 11, 25);
  if (today > target) target = Date.UTC(now.getFullYear() + 1, 11, 25);
  return Math.round((target - today) / 86_400_000);
};

const currentLocale = (): Locale =>
  document.documentElement.lang.toLowerCase().startsWith('en') ? 'en' : 'vi';

const text = (key: TranslationKey, values?: Record<string, string | number>): string =>
  t(currentLocale(), key, values);

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  content = '',
  className = '',
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  node.textContent = content;
  node.className = className;
  return node;
};

const heading = (content: string): HTMLHeadingElement => {
  const node = el('h2', content);
  node.id = 'greeting-title';
  return node;
};

export const installGreeting = (): void => {
  const dialog = el('dialog', '', 'greeting');
  dialog.id = 'greeting-dialog';
  dialog.dataset.ui = 'greeting';
  dialog.setAttribute('aria-labelledby', 'greeting-title');
  dialog.append(heading(text('greeting.title')));
  // Keep typing inside the card away from the scene's global shortcuts.
  dialog.addEventListener('keydown', (event) => event.stopPropagation());

  const open = el('button', text('greeting.open'), 'greeting-open');
  open.type = 'button';
  open.dataset.ui = 'greeting-open';
  open.setAttribute('aria-haspopup', 'dialog');
  open.setAttribute('aria-controls', 'greeting-dialog');

  // Mount inside the atelier layer so its z-index sits with the other UI
  // layers: under the intro, passage and message card, above the scene.
  const layer = document.querySelector<HTMLElement>('[data-atelier]') ?? document.body;

  const button = (key: TranslationKey, onClick: () => void, primary = false): HTMLButtonElement => {
    const node = el('button', text(key));
    node.type = 'button';
    if (primary) node.dataset.primary = 'true';
    node.addEventListener('click', onClick);
    return node;
  };

  const show = (children: HTMLElement[], focus: HTMLElement): void => {
    const n = nightsToChristmas(new Date());
    const note =
      n > 1 ? text('greeting.countdown', { n }) : text(n === 1 ? 'greeting.eve' : 'greeting.today');
    dialog.replaceChildren(...children, el('small', note));
    if (!dialog.open) dialog.showModal();
    focus.focus();
  };

  const compose = (recipient = ''): void => {
    const field = (
      key: TranslationKey,
      maxLength: number,
      value = '',
      tag: 'input' | 'textarea' = 'input',
    ) => {
      const label = el('label', text(key));
      const input = document.createElement(tag);
      input.maxLength = maxLength;
      input.value = value;
      if (input instanceof HTMLInputElement) input.type = 'text';
      else input.rows = 4;
      label.append(input);
      return { label, input };
    };
    const to = field('greeting.to', 40, recipient);
    const msg = field('greeting.message', 240, '', 'textarea');
    const from = field('greeting.from', 40);
    const status = el('p', '', 'greeting-status');
    status.setAttribute('role', 'status');
    const link = el('input', '', 'greeting-link');
    link.type = 'text';
    link.readOnly = true;
    link.hidden = true;
    link.setAttribute('aria-label', text('greeting.link'));

    const build = (): boolean => {
      const greeting: Greeting = {
        to: to.input.value,
        from: from.input.value,
        msg: msg.input.value,
      };
      if (!greeting.msg.trim()) {
        status.textContent = text('greeting.empty');
        msg.input.focus();
        return false;
      }
      link.value = `${location.origin}${location.pathname}${toHash(greeting)}`;
      link.hidden = false;
      return true;
    };
    const copy = (): void => {
      if (!build()) return;
      const fail = (): void => {
        status.textContent = text('greeting.manual');
        link.focus();
        link.select();
      };
      if (!navigator.clipboard?.writeText) {
        fail();
        return;
      }
      navigator.clipboard.writeText(link.value).then(() => {
        status.textContent = text('greeting.copied');
      }, fail);
    };
    const share = (): void => {
      if (!build()) return;
      try {
        void Promise.resolve(
          navigator.share({ title: text('greeting.title'), url: link.value }),
        ).catch(() => {});
      } catch {
        // Some webviews expose share but throw synchronously; the visible link
        // stays available for manual copying.
      }
    };

    const actions = el('div', '', 'greeting-actions');
    const canShare = typeof navigator.share === 'function';
    if (canShare) actions.append(button('greeting.share', share, true));
    actions.append(
      button('greeting.copy', copy, !canShare),
      button('greeting.close', () => dialog.close()),
    );
    show(
      [heading(text('greeting.open')), to.label, msg.label, from.label, actions, link, status],
      to.input,
    );
  };

  const reveal = (): void => {
    const g = parseGreeting(location.hash);
    if (!g) return;
    const enter = button(
      'greeting.enter',
      () => {
        const introShowing = layer.dataset.intro === 'true';
        dialog.close();
        // A shared card can arrive over the intro; "Enter the clearing" should
        // not leave the visitor on a second, nearly identical intro button.
        if (introShowing) {
          document.querySelector<HTMLButtonElement>('[data-action="enter"]')?.click();
        }
      },
      true,
    );
    const reply = button('greeting.reply', () => compose(g.from));
    const actions = el('div', '', 'greeting-actions');
    actions.append(enter, reply);
    const children: HTMLElement[] = [
      heading(g.to ? text('greeting.dear', { name: g.to }) : text('greeting.title')),
      el('p', g.msg, 'greeting-msg'),
    ];
    if (g.from) children.push(el('p', `— ${g.from}`, 'greeting-from'));
    children.push(actions);
    show(children, enter);
  };

  open.addEventListener('click', () => compose());
  window.addEventListener('hashchange', reveal);
  new MutationObserver(() => {
    open.textContent = text('greeting.open');
  }).observe(document.documentElement, { attributeFilter: ['lang'] });

  layer.append(open, dialog);

  // Keep the floating button clear of the camera dock and hide it while an
  // overlay (intro, passage journey or message card) owns the frame.
  const dock = document.querySelector<HTMLElement>('[data-camera-dock]');
  const syncOpen = (): void => {
    const intro = layer.dataset.intro === 'true';
    const card = layer.dataset.card === 'open';
    const journey = layer.dataset.journey === 'opening' || layer.dataset.journey === 'travelling';
    open.hidden = intro || card || journey;
    open.dataset.dock = dock && !dock.hidden ? 'shown' : 'hidden';
  };
  const layerObserver = new MutationObserver(syncOpen);
  layerObserver.observe(layer, {
    attributes: true,
    attributeFilter: ['data-intro', 'data-card', 'data-journey'],
  });
  if (dock) {
    new MutationObserver(syncOpen).observe(dock, {
      attributes: true,
      attributeFilter: ['hidden'],
    });
  }
  syncOpen();
  reveal();
};
