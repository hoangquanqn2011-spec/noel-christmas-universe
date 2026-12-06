import type { EnvironmentId, Locale } from '@/contracts';
import { ENVIRONMENT_IDS } from '@/contracts';
import { JOURNEY_ANCHORS, type JourneySnapshot, type JourneyStage } from './JourneyStateMachine';
import { JOURNEY_COPY, JOURNEY_MESSAGES } from './journeyMessages';

export interface JourneyOverlayActions {
  onWorldSelect(world: EnvironmentId): void;
  onWarp(): void;
  onReveal(): void;
  onFocusMessage(): void;
  onNextWorld(): void;
  onFinale(): void;
  onBackToTree(): void;
  onSandbox(): void;
}

const requireElement = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Journey overlay element not found: ${selector}`);
  return element;
};

const isEnvironment = (value: string | undefined): value is EnvironmentId =>
  value !== undefined && (ENVIRONMENT_IDS as readonly string[]).includes(value);

export class JourneyOverlay {
  private readonly element: HTMLElement;
  private readonly card: HTMLElement;
  private readonly eyebrow: HTMLElement;
  private readonly heading: HTMLHeadingElement;
  private readonly body: HTMLElement;
  private readonly status: HTMLElement;
  private readonly anchorField: HTMLElement;
  private readonly anchorButtons: HTMLButtonElement[];
  private readonly progress: HTMLProgressElement;
  private readonly progressLabel: HTMLElement;
  private readonly warpButton: HTMLButtonElement;
  private readonly revealButton: HTMLButtonElement;
  private readonly focusMessageButton: HTMLButtonElement;
  private readonly nextWorldButton: HTMLButtonElement;
  private readonly finaleButton: HTMLButtonElement;
  private readonly backButton: HTMLButtonElement;
  private readonly sandboxButton: HTMLButtonElement;
  private currentSnapshot: JourneySnapshot | null = null;
  private currentCopy: (typeof JOURNEY_COPY)[Locale] = JOURNEY_COPY.vi;
  private lastStage: JourneyStage | null = null;

  constructor(
    root: HTMLElement,
    private readonly actions: JourneyOverlayActions,
  ) {
    this.element = document.createElement('section');
    this.element.className = 'journey-overlay';
    this.element.dataset.journeyOverlay = '';
    this.element.hidden = true;
    this.element.setAttribute('role', 'region');
    this.element.setAttribute('aria-labelledby', 'journey-card-title');
    this.element.innerHTML = `
      <div class="journey-anchor-field" data-journey-anchor-field role="group"></div>
      <article class="journey-card" data-journey-card>
        <p class="journey-eyebrow" data-journey-eyebrow></p>
        <h2 class="journey-title" id="journey-card-title" data-journey-title tabindex="-1"></h2>
        <p class="journey-body" data-journey-body></p>
        <p class="journey-status" data-journey-status role="status" aria-live="polite" aria-atomic="true"></p>
        <div class="journey-progress" data-journey-progress hidden>
          <span data-journey-progress-label></span>
          <progress max="100" value="0" data-journey-progress-bar></progress>
        </div>
        <div class="journey-actions">
          <button class="journey-button journey-button--primary" type="button" data-journey-action="warp"></button>
          <button class="journey-button journey-button--primary" type="button" data-journey-action="reveal"></button>
          <button class="journey-button journey-button--primary" type="button" data-journey-action="focus-message"></button>
          <button class="journey-button journey-button--primary" type="button" data-journey-action="next-world"></button>
          <button class="journey-button journey-button--primary" type="button" data-journey-action="finale"></button>
          <button class="journey-button journey-button--quiet" type="button" data-journey-action="back"></button>
          <button class="journey-button journey-button--quiet" type="button" data-journey-action="sandbox"></button>
        </div>
      </article>
    `;

    this.card = requireElement(this.element, '[data-journey-card]');
    this.eyebrow = requireElement(this.element, '[data-journey-eyebrow]');
    this.heading = requireElement(this.element, '[data-journey-title]');
    this.body = requireElement(this.element, '[data-journey-body]');
    this.status = requireElement(this.element, '[data-journey-status]');
    this.anchorField = requireElement(this.element, '[data-journey-anchor-field]');
    this.progress = requireElement(this.element, '[data-journey-progress-bar]');
    this.progressLabel = requireElement(this.element, '[data-journey-progress-label]');
    this.warpButton = requireElement(this.element, '[data-journey-action="warp"]');
    this.revealButton = requireElement(this.element, '[data-journey-action="reveal"]');
    this.focusMessageButton = requireElement(this.element, '[data-journey-action="focus-message"]');
    this.nextWorldButton = requireElement(this.element, '[data-journey-action="next-world"]');
    this.finaleButton = requireElement(this.element, '[data-journey-action="finale"]');
    this.backButton = requireElement(this.element, '[data-journey-action="back"]');
    this.sandboxButton = requireElement(this.element, '[data-journey-action="sandbox"]');

    this.anchorButtons = ENVIRONMENT_IDS.map((world) => {
      const button = document.createElement('button');
      const anchor = JOURNEY_ANCHORS[world];
      button.className = 'journey-anchor';
      button.type = 'button';
      button.dataset.world = world;
      button.style.left = `${anchor.x * 100}%`;
      button.style.top = `${anchor.y * 100}%`;
      button.addEventListener('click', () => this.actions.onWorldSelect(world));
      this.anchorField.append(button);
      return button;
    });

    this.warpButton.addEventListener('click', () => this.actions.onWarp());
    this.revealButton.addEventListener('click', () => this.actions.onReveal());
    this.focusMessageButton.addEventListener('click', () => this.actions.onFocusMessage());
    this.nextWorldButton.addEventListener('click', () => this.actions.onNextWorld());
    this.finaleButton.addEventListener('click', () => this.actions.onFinale());
    this.backButton.addEventListener('click', () => this.actions.onBackToTree());
    this.sandboxButton.addEventListener('click', () => this.actions.onSandbox());

    this.element
      .querySelectorAll<HTMLButtonElement>('.journey-button--primary')
      .forEach((button) => {
        this.bindMagneticMotion(button);
      });

    root.append(this.element);
  }

  render(snapshot: JourneySnapshot, locale: Locale): void {
    const stage = snapshot.stage;
    const copy = JOURNEY_COPY[locale];
    this.currentSnapshot = snapshot;
    this.currentCopy = copy;
    this.element.hidden = stage === 'SANDBOX';
    this.element.setAttribute('aria-label', copy.regionLabel);
    this.element.dataset.stage = stage.toLowerCase().replaceAll('_', '-');
    this.element.classList.toggle('is-finale', stage === 'GRAND_FINALE');
    this.element.classList.toggle('is-warping', stage === 'PORTAL_WARP');

    if (stage === 'SANDBOX') {
      this.lastStage = stage;
      return;
    }

    const stageCopy = copy.stages[stage];
    let title: string = stageCopy.title;
    let body: string = stageCopy.body;
    let eyebrow: string = stageCopy.eyebrow;

    if (stage === 'MESSAGE_REVEALED' && snapshot.selectedWorld) {
      const message = JOURNEY_MESSAGES[snapshot.selectedWorld][locale];
      title = message.title;
      body = message.body;
    } else if (stage === 'GRAND_FINALE' && snapshot.finaleComplete) {
      title = copy.finaleMessage.title;
      body = copy.finaleMessage.body;
      eyebrow = copy.finaleMessage.eyebrow;
    }

    this.setStaggeredText(this.eyebrow, eyebrow);
    this.setStaggeredText(this.heading, title);
    this.setStaggeredText(this.body, body);
    this.status.textContent = eyebrow;

    for (const button of this.anchorButtons) {
      const world = button.dataset.world;
      if (!isEnvironment(world)) continue;
      const worldName = JOURNEY_MESSAGES[world][locale].worldName;
      button.textContent = worldName;
      button.dataset.worldName = worldName;
      button.setAttribute('aria-label', `${worldName} — ${copy.anchorSelect}`);
      button.setAttribute('aria-pressed', String(snapshot.selectedWorld === world));
      button.classList.toggle('is-selected', snapshot.selectedWorld === world);
    }

    this.anchorField.setAttribute('aria-label', copy.anchorLabel);
    this.anchorField.hidden = stage !== 'TREE_HUB' && stage !== 'ANCHOR_CONVERGE';

    const progressContainer = requireElement<HTMLElement>(this.element, '[data-journey-progress]');
    progressContainer.hidden = stage !== 'PORTAL_WARP';
    this.progressLabel.textContent = copy.portalProgress;
    this.progress.setAttribute('aria-label', copy.portalProgress);
    this.setProgress(snapshot.warpProgress);
    this.setClarity(snapshot.messageClarity);

    this.setAction(this.warpButton, stage === 'GIFT_CONVERGE', copy.actions.warp);
    this.setAction(this.revealButton, stage === 'WORLD_EXPLORE', copy.actions.reveal);
    this.setAction(this.backButton, stage === 'MESSAGE_REVEALED', copy.actions.back);
    if (stage !== 'MESSAGE_REVEALED') {
      this.setAction(this.focusMessageButton, false, copy.actions.focusMessage);
      this.setAction(this.nextWorldButton, false, copy.actions.nextWorld);
      this.setAction(this.finaleButton, false, copy.actions.finale);
    }
    this.setAction(
      this.sandboxButton,
      stage === 'GRAND_FINALE' && snapshot.finaleComplete,
      copy.actions.sandbox,
    );

    if (
      this.lastStage !== null &&
      this.lastStage !== stage &&
      this.element.contains(document.activeElement)
    ) {
      this.heading.focus({ preventScroll: true });
    }
    this.lastStage = stage;
  }

  setProgress(progress: number): void {
    const value = Math.max(0, Math.min(100, progress * 100));
    this.progress.value = value;
    this.progress.setAttribute('aria-valuenow', value.toFixed(0));
  }

  setClarity(progress: number): void {
    const clarity = Math.max(0, Math.min(1, progress));
    this.card.style.setProperty('--message-blur', `${(1 - clarity) * 13}px`);
    this.card.style.setProperty('--message-opacity', String(0.34 + clarity * 0.66));
    this.card.dataset.clarity = clarity.toFixed(2);

    if (this.currentSnapshot?.stage !== 'MESSAGE_REVEALED') return;

    const canContinue = clarity >= 1;
    const complete = this.currentSnapshot.completedWorlds.length === ENVIRONMENT_IDS.length;
    this.setAction(this.focusMessageButton, !canContinue, this.currentCopy.actions.focusMessage);
    this.setAction(
      this.nextWorldButton,
      canContinue && !complete,
      this.currentCopy.actions.nextWorld,
    );
    this.setAction(this.finaleButton, canContinue && complete, this.currentCopy.actions.finale);
  }

  dispose(): void {
    this.element.remove();
  }

  private setAction(button: HTMLButtonElement, visible: boolean, label: string): void {
    if (button.hidden === visible) button.hidden = !visible;
    if (button.textContent !== label) button.textContent = label;
  }

  private setStaggeredText(element: HTMLElement, text: string): void {
    element.replaceChildren();
    element.setAttribute('aria-label', text);
    if (!text) return;

    const accessibleText = document.createElement('span');
    accessibleText.className = 'journey-sr-only';
    accessibleText.textContent = text;
    element.append(accessibleText);

    const visualText = document.createElement('span');
    visualText.className = 'journey-staggered';
    visualText.setAttribute('aria-hidden', 'true');
    const lines = text.split(/(?<=[.!?])\s+/u);
    lines.forEach((line, index) => {
      const span = document.createElement('span');
      span.className = 'journey-staggered-line';
      span.style.setProperty('--line-index', String(index));
      span.textContent = line;
      visualText.append(span);
    });
    element.append(visualText);
  }

  private bindMagneticMotion(button: HTMLButtonElement): void {
    button.addEventListener('pointermove', (event) => {
      if (
        event.pointerType === 'touch' ||
        document.documentElement.classList.contains('is-reduced-motion')
      ) {
        return;
      }
      const bounds = button.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      button.style.setProperty('--magnet-x', `${Math.max(-1, Math.min(1, x)) * 7}px`);
      button.style.setProperty('--magnet-y', `${Math.max(-1, Math.min(1, y)) * 5}px`);
    });
    button.addEventListener('pointerleave', () => {
      button.style.removeProperty('--magnet-x');
      button.style.removeProperty('--magnet-y');
    });
  }
}
