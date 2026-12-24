import type {
  AtelierTargetId,
  AudioSnapshot,
  CameraSnapshot,
  DebugSnapshot,
  GestureControl,
  GestureSnapshot,
  HandCameraSnapshot,
  HandFrame,
  GovernorSample,
  GovernorSnapshot,
  Locale,
  MotionPreference,
  PassageSnapshot,
  PwaSnapshot,
  QualityMode,
} from '@/contracts';
import type { App } from './App';

export interface NoelDebugApi {
  snapshot(): DebugSnapshot;
  camera(): CameraSnapshot;
  focusDistance(): number;
  handCamera(): HandCameraSnapshot;
  governor(): GovernorSnapshot;
  audio(): AudioSnapshot;
  pwa(): PwaSnapshot;
  passage(): PassageSnapshot;
  gesture(): GestureSnapshot;
  gestureControl(): GestureControl;
  routedGesture(): GestureControl;
  injectHands(frames: HandFrame[], timestampMs?: number): void;
  injectPerf(samples: readonly GovernorSample[]): GovernorSnapshot;
  dismissIntro(): void;
  openSettings(): void;
  closeSettings(): void;
  setLocale(locale: Locale): void;
  setMotion(motion: MotionPreference): void;
  setQuality(quality: QualityMode): void;
  selectGift(target: AtelierTargetId): void;
  skipPassage(): void;
  holdPassage(hold: boolean): void;
  closeMessage(): void;
}

declare global {
  interface Window {
    __NOEL__?: NoelDebugApi;
  }
}

export const installDebugApi = (app: App): void => {
  window.__NOEL__ = {
    snapshot: () => app.getSnapshot(),
    camera: () => app.getCameraSnapshot(),
    focusDistance: () => app.getFocusDistance(),
    handCamera: () => app.getHandCamera(),
    governor: () => app.getGovernor(),
    audio: () => app.getAudio(),
    pwa: () => app.getPwa(),
    passage: () => app.getPassage(),
    gesture: () => app.getGestureSnapshot(),
    gestureControl: () => app.getGestureControl(),
    routedGesture: () => app.getRoutedGesture(),
    injectHands: (frames, timestampMs) => app.injectHands(frames, timestampMs),
    injectPerf: (samples) => app.injectPerf(samples),
    dismissIntro: () => app.dismissIntro(),
    openSettings: () => app.openSettings(),
    closeSettings: () => app.closeSettings(),
    setLocale: (locale) => app.setLocale(locale),
    setMotion: (motion) => app.setMotion(motion),
    setQuality: (quality) => app.setQuality(quality),
    selectGift: (target) => app.selectGift(target),
    skipPassage: () => app.skipPassage(),
    holdPassage: (hold) => app.holdPassage(hold),
    closeMessage: () => app.closeMessage(),
  };
};
