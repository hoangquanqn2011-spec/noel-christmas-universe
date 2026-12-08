import type { AtelierTargetId } from '@/contracts';
import type { TranslationKey } from '@/i18n/vi';

export interface AtelierMessage {
  readonly id: AtelierTargetId;
  /** Displayed as the card index: 01–07 for gifts, ★ for the star. */
  readonly index: string;
  readonly nameKey: TranslationKey;
  readonly kickerKey: TranslationKey;
  readonly titleKey: TranslationKey;
  readonly bodyKey: TranslationKey;
}

const gift = (id: AtelierTargetId, index: string): AtelierMessage => ({
  id,
  index,
  nameKey: `atelier.${id}.name` as TranslationKey,
  kickerKey: `atelier.${id}.kicker` as TranslationKey,
  titleKey: `atelier.${id}.title` as TranslationKey,
  bodyKey: `atelier.${id}.body` as TranslationKey,
});

export const ATELIER_MESSAGES: readonly AtelierMessage[] = [
  gift('ember', '01'),
  gift('pine', '02'),
  gift('ivory', '03'),
  gift('midnight', '04'),
  gift('gilded', '05'),
  gift('plum', '06'),
  gift('frost', '07'),
  gift('star', '★'),
];

export const MESSAGE_BY_ID: Readonly<Record<AtelierTargetId, AtelierMessage>> = Object.fromEntries(
  ATELIER_MESSAGES.map((message) => [message.id, message]),
) as Record<AtelierTargetId, AtelierMessage>;

export const getMessage = (id: AtelierTargetId): AtelierMessage => MESSAGE_BY_ID[id];
