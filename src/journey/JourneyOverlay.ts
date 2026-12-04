import type { EnvironmentId, Locale } from '@/contracts';
import { ENVIRONMENT_IDS } from '@/contracts';
import type { JourneySnapshot, JourneyStage } from './JourneyStateMachine';
import { JOURNEY_COPY, JOURNEY_MESSAGES } from './journeyMessages';

export interface JourneyOverlayActions {
  onWorldSelect(world: EnvironmentId): void;
  onWarp(): void;
  onReveal(): void;
  onFinale(): void;
  onBackToTree(): void;
  onSandbox(): void;
}

const requireElement = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Journey overlay element not found: ${selector}`);
  return element;
};

export class JourneyOverlay {
  private readonly element: HTMLElement;
  private readonly eyebrow: HTMLElement;
  private readonly heading: HTMLHeadingElement;
  private readonly body: HTMLElement;
  private readonly status: HTMLElement;
  private readonly anchorField: HTMLElement;
  private readonly anchors: HTMLElement;
  private readonly anchorButtons: HTMLButtonElement[];
  private readonly progress: HTMLProgressElement;
  private readonly progressLabel: HTMLElement;
  private readonly warpButton: HTMLButtonElement;
  private readonly revealButton: HTMLButtonElement;
  private readonly finaleButton: HTMLButtonElement;
  private readonly backButton: HTMLButtonElement;
  private readonly sandboxButton: HTMLButtonElement;
  private lastStage: JourneyStage | null = null;

  constructor(
    root: HTMLElement,
    private readonly actions: JourneyOverlayActions,
  ) {
    this.element = document.createElement('section');
    this.element.className = 'journey-overlay';
    this.element.dataset.journeyOverlay = '';
    this.element.hidden = true;
    this.element.setAttribute('aria-labelledby', 'journey-card-title');
    this.element.innerHTML = `
      <div class="journey-anchor-field" data-journey-anchor-field aria-hidden="true">
        <span class="journey-anchor-point" data-anchor="golden"></span>
        <span class="journey-anchor-point" data-anchor="frozen"></span>
        <span class="journey-anchor-point" data-anchor="classic"></span>
        <span class="journey-anchor-point" data-anchor="cyber"></span>
      </div>
      <div class="journey-card">
        <p class="journey-eyebrow" data-journey-eyebrow></p>
        <h2 class="journey-title" id="journey-card-title" data-journey-title tabindex="-1"></h2>
        <p class="journey-body" data-journey-body></p>
        <p class="journey-status" data-journey-status role="status" aria-live="polite" aria-atomic="true"></p>
        <div class="journey-anchors" data-journey-anchors>
          <p class="journey-anchor-label" data-journey-anchor-label></p>
          <div class="journey-anchor-list" data-journey-anchor-list></div>
        </div>
        <div class="journey-progress" data-journey-progress hidden>
          <label data-journey-progress-label></label>
          <progress max="100" value="0" data-journey-progress-bar></progress>
        </div>
        <div class="journey-actions">
          <button class="journey-button journey-button--primary" type="button" data-journey-action="warp"></button>
          <button class="journey-button journey-button--primary" type="button" data-journey-action="reveal"></button>
          <button class="journey-button journey-button--primary" type="button" data-journey-action="finale"></button>
          <button class="journey-button journey-button--quiet" type="button" data-journey-action="back"></button>
          <button class="journey-button journey-button--quiet" type="button" data-journey-action="sandbox"></button>
        </div>
      </div>
    `;

    this.eyebrow = requireElement(this.element, '[data-journey-eyebrow]');
    this.heading = requireElement(this.element, '[data-journey-title]');
    this.body = requireElement(this.element, '[data-journey-body]');
    this.status = requireElement(this.element, '[data-journey-status]');
    this.anchorField = requireElement(this.element, '[data-journey-anchor-field]');
    this.anchors = requireElement(this.element, '[data-journey-anchors]');
    this.progress = requireElement(this.element, '[data-journey-progress-bar]');
    this.progressLabel = requireElement(this.element, '[data-journey-progress-label]');
    this.warpButton = requireElement(this.element, '[data-journey-action="warp"]');
    this.revealButton = requireElement(this.element, '[data-journey-action="reveal"]');
    this.finaleButton = requireElement(this.element, '[data-journey-action="finale"]');
    this.backButton = requireElement(this.element, '[data-journey-action="back"]');
    this.sandboxButton = requireElement(this.element, '[data-journey-action="sandbox"]');

    const anchorList = requireElement(this.element, '[data-journey-anchor-list]');
    this.anchorButtons = ENVIRONMENT_IDS.map((world) => {
      const button = document.createElement('button');
      button.className = 'journey-anchor';
      button.type = 'button';
      button.dataset.world = world;
      button.addEventListener('click', () => this.actions.onWorldSelect(world));
      anchorList.append(button);
      return button;
    });

    this.warpButton.addEventListener('click', () => this.actions.onWarp());
    this.revealButton.addEventListener('click', () => this.actions.onReveal());
    this.finaleButton.addEventListener('click', () => this.actions.onFinale());
    this.backButton.addEventListener('click', () => this.actions.onBackToTree());
    this.sandboxButton.addEventListener('click', () => this.actions.onSandbox());
    root.append(this.element);
  }

  render(snapshot: JourneySnapshot, locale: Locale): void {
    const stage = snapshot.stage;
    const copy = JOURNEY_COPY[locale];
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
    this.eyebrow.textContent = stageCopy.eyebrow;
    this.heading.textContent = stageCopy.title;
    this.body.textContent = stageCopy.body;
    this.status.textContent = stageCopy.eyebrow;

    if (stage === 'MESSAGE_REVEALED' && snapshot.selectedWorld) {
      const message = JOURNEY_MESSAGES[snapshot.selectedWorld][locale];
      this.heading.textContent = message.title;
      this.body.textContent = message.body;
    }

    for (const button of this.anchorButtons) {
      const world = button.dataset.world as EnvironmentId;
      button.textContent = JOURNEY_MESSAGES[world][locale].worldName;
      button.setAttribute('aria-label', JOURNEY_MESSAGES[world][locale].worldName);
      button.setAttribute('aria-pressed', String(snapshot.selectedWorld === world));
    }

    requireElement<HTMLElement>(this.element, '[data-journey-anchor-label]').textContent =
      copy.anchorLabel;
    this.anchors.hidden = stage !== 'TREE_HUB';
    this.anchorField.hidden = stage !== 'TREE_HUB';

    const progressContainer = requireElement<HTMLElement>(this.element, '[data-journey-progress]');
    progressContainer.hidden = stage !== 'PORTAL_WARP';
    this.progressLabel.textContent = copy.portalProgress;
    this.progress.setAttribute('aria-label', copy.portalProgress);
    this.setProgress(snapshot.warpProgress);

    this.setAction(this.warpButton, stage === 'GIFT_CONVERGE', copy.actions.warp);
    this.setAction(this.revealButton, stage === 'WORLD_EXPLORE', copy.actions.reveal);
    this.setAction(this.finaleButton, stage === 'MESSAGE_REVEALED', copy.actions.finale);
    this.setAction(this.backButton, stage === 'MESSAGE_REVEALED', copy.actions.back);
    this.setAction(this.sandboxButton, stage === 'GRAND_FINALE', copy.actions.sandbox);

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

  dispose(): void {
    this.element.remove();
  }

  private setAction(button: HTMLButtonElement, visible: boolean, label: string): void {
    button.hidden = !visible;
    button.textContent = label;
  }
}
