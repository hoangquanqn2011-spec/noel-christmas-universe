import type {
  CameraSnapshot,
  DebugSnapshot,
  EnvironmentId,
  Locale,
  MotionPreference,
  ParticleStateId,
  QualityMode,
} from '@/contracts';
import type { App } from './App';

export interface NoelDebugApi {
  snapshot(): DebugSnapshot;
  camera(): CameraSnapshot;
  dismissIntro(): void;
  openSettings(): void;
  closeSettings(): void;
  setLocale(locale: Locale): void;
  setMotion(motion: MotionPreference): void;
  setQuality(quality: QualityMode): void;
  setParticleState(state: ParticleStateId): void;
  setEnvironment(environment: EnvironmentId): void;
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
    dismissIntro: () => app.dismissIntro(),
    openSettings: () => app.openSettings(),
    closeSettings: () => app.closeSettings(),
    setLocale: (locale) => app.setLocale(locale),
    setMotion: (motion) => app.setMotion(motion),
    setQuality: (quality) => app.setQuality(quality),
    setParticleState: (state) => app.setParticleState(state),
    setEnvironment: (environment) => app.setEnvironment(environment),
  };
};
