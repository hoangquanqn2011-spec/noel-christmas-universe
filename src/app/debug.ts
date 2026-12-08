import type {
  AtelierTargetId,
  CameraSnapshot,
  DebugSnapshot,
  GestureControl,
  GestureSnapshot,
  HandCameraSnapshot,
  HandFrame,
  Locale,
  MotionPreference,
  QualityMode,
} from '@/contracts';
import type { App } from './App';

export interface NoelDebugApi {
  snapshot(): DebugSnapshot;
  camera(): CameraSnapshot;
  focusDistance(): number;
  handCamera(): HandCameraSnapshot;
  gesture(): GestureSnapshot;
  gestureControl(): GestureControl;
  routedGesture(): GestureControl;
  injectHands(frames: HandFrame[], timestampMs?: number): void;
  dismissIntro(): void;
  openSettings(): void;
  closeSettings(): void;
  setLocale(locale: Locale): void;
  setMotion(motion: MotionPreference): void;
  setQuality(quality: QualityMode): void;
  selectGift(target: AtelierTargetId): void;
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
    gesture: () => app.getGestureSnapshot(),
    gestureControl: () => app.getGestureControl(),
    routedGesture: () => app.getRoutedGesture(),
    injectHands: (frames, timestampMs) => app.injectHands(frames, timestampMs),
    dismissIntro: () => app.dismissIntro(),
    openSettings: () => app.openSettings(),
    closeSettings: () => app.closeSettings(),
    setLocale: (locale) => app.setLocale(locale),
    setMotion: (motion) => app.setMotion(motion),
    setQuality: (quality) => app.setQuality(quality),
    selectGift: (target) => app.selectGift(target),
    closeMessage: () => app.closeMessage(),
  };
};
