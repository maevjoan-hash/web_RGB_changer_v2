// Симулирани UVC настройки на камерата (тестовата камера на Chrome ги няма). Приложените стойности са в window.__uvc.
(() => {
  const capabilities = {
    brightness: { min: 0, max: 255, step: 1 },
    contrast: { min: 0, max: 255, step: 1 },
    saturation: { min: 0, max: 255, step: 1 },
    sharpness: { min: 0, max: 255, step: 1 },
    exposureMode: ['continuous', 'manual'],
    exposureTime: { min: 3, max: 2047, step: 1 },
    whiteBalanceMode: ['continuous', 'manual'],
    colorTemperature: { min: 2000, max: 6500, step: 10 },
    focusMode: ['continuous', 'manual'],
    focusDistance: { min: 0, max: 250, step: 5 },
    zoom: { min: 100, max: 500, step: 1 },
    pan: { min: -36000, max: 36000, step: 3600 },
    tilt: { min: -36000, max: 36000, step: 3600 },
    width: { min: 160, max: 1920 },
    height: { min: 120, max: 1080 },
    frameRate: { min: 5, max: 30 }
  };
  const camera = {
    brightness: 128, contrast: 128, saturation: 128, sharpness: 128, exposureMode: 'continuous', exposureTime: 250,
    whiteBalanceMode: 'continuous', colorTemperature: 4000, focusMode: 'continuous', focusDistance: 0, zoom: 100, pan: 0, tilt: 0
  };
  window.__uvc = { camera, applied: [] };
  const getCapabilities = MediaStreamTrack.prototype.getCapabilities;
  const getSettings = MediaStreamTrack.prototype.getSettings;
  MediaStreamTrack.prototype.getCapabilities = function patched() {
    return this.kind === 'video' ? { ...getCapabilities.call(this), ...capabilities } : getCapabilities.call(this);
  };
  MediaStreamTrack.prototype.getSettings = function patched() {
    return this.kind === 'video' ? { ...getSettings.call(this), ...camera } : getSettings.call(this);
  };
  MediaStreamTrack.prototype.applyConstraints = async function patched(constraints) {
    (constraints.advanced || []).forEach((values) => {
      window.__uvc.applied.push(values);
      Object.assign(camera, values);
    });
  };
  Object.defineProperty(MediaStreamTrack.prototype, 'label', { configurable: true, get() { return 'Razer Kiyo X'; } });
})();
