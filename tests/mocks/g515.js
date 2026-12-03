// Симулирана Logitech G515 TKL (HID++ 2.0, устройство 0xFF) по бележките за истинската клавиатура.
// Състоянието е в window.__g515: режим, swControl, ефект, кадър по зони, файловете в паметта (0x8101).
(() => {
  const FEATURES = [0x0000, 0x0001, 0x0003, 0x0005, 0x0020, 0x0011, 0x8071, 0x8081, 0x1b10, 0x4523, 0x4540, 0x8040, 0x8101, 0x1b05];
  const EFFECTS = [0x0000, 0x0001, 0x000a, 0x0015, 0x0016, 0x0017];
  const RGB_INDEX = FEATURES.indexOf(0x8071);
  const FACTORY_PROFILE = [
    0x01, 0x01, 0x00, 0x3c, 0x01, 0x2c, ...Array(24).fill(0xff),
    0x18, 0xff, 0x00, 0x81, 0x80, 0xaa, 0xff, 0x00, 0x00, 0x64, 0x00, ...Array(11).fill(0),
    0x19, 0xff, 0x00, 0x81, 0x80, 0xaa, 0xff, 0x00, 0x00, 0x64, 0x00, ...Array(11).fill(0),
    0x03, ...Array(8).fill(0), 0x10, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0xff, ...Array(8).fill(0xff)
  ];
  const FACTORY_DIR = [0x5e, 0x38, 0x09, 0x25, 0x01, 0x01, 0x81, 0x01, 0x40, 0x63, 0x99, 0x6d, 0xec, 0x01, 0x01, 0xff];
  // Зони 1–79, 97–111 и 254 (страници по 14 байта, както отговаря истинската G515)
  const ZONE_PAGES = [
    [0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0, 0, 0xfe, 0xff],
    Array(14).fill(0),
    [0, 0, 0, 0x40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  ];

  const state = {
    mode: 'onboard', swFlags: 0, evFlags: 0, power: 1, effect: null, brightness: 100,
    staged: new Map(), frame: new Map(), frames: 0, timers: [2, 4],
    files: { 0x0100: FACTORY_DIR.slice(), 0x0101: FACTORY_PROFILE.slice() },
    buffer: [], bufLen: 0, commits: [], configure: null, activeFile: 0x01,
    hiddenZones: new Set(), log: []
  };
  window.__g515 = state;

  class FakeHid extends EventTarget {
    constructor() {
      super();
      this.vendorId = 0x046d;
      this.productId = 0xc358;
      this.productName = 'G515 LS TKL';
      this.opened = false;
      this.collections = [{ usagePage: 0xff43, outputReports: [{ reportId: 0x11 }] }];
    }

    async open() { this.opened = true; }

    async close() { this.opened = false; }

    async sendReport(reportId, data) {
      if (!this.opened) throw new Error('closed');
      const [index, feature, fnsw, ...p] = data;
      const fn = fnsw & 0xf0;
      const reply = (params = []) => emit([index, feature, fnsw, ...params]);
      const error = (code) => emit([index, 0xff, feature, fnsw, code]);
      if (index !== 0xff) return error(0x09);
      const id = FEATURES[feature];
      state.log.push([id, fn, p.slice(0, 16)]);

      if (feature === 0 && fn === 0x00) {
        const wanted = (p[0] << 8) | p[1];
        return reply([FEATURES.includes(wanted) ? FEATURES.indexOf(wanted) : 0, 0, 0]);
      }
      if (feature === 0 && fn === 0x10) return reply([4, 2, p[2]]);
      if (id === 0x0005) {
        const name = 'G515 LS TKL';
        return fn === 0x00 ? reply([name.length]) : reply([...new TextEncoder().encode(name.slice(p[0], p[0] + 16))]);
      }
      if (id === 0x8101) {
        if (fn === 0x00) return reply([0x01, 0x01, 0x00, 0x80, 0x05, 0x80, 0x7f, 0x7f, 0x07, 0x14, 0xff, 0xff, 0xff, 0x20, 0x01, 0x07]);
        if (fn === 0x60) {
          if (p[0] === 0x05) state.mode = 'host';
          else if (p[0] & 1) state.mode = 'onboard';
          return reply([state.mode === 'host' ? 0 : 1, 0, state.activeFile]);
        }
        if (fn === 0x80) {
          const address = (p[0] << 8) | p[1];
          if (!state.files[address]) return error(0x04);
          state.buffer = state.files[address].slice(0, (p[2] << 8) | p[3]);
          return reply();
        }
        if (fn === 0xc0) {
          const offset = (p[0] << 8) | p[1];
          return reply(state.buffer.slice(offset, offset + 16));
        }
        if (fn === 0x20) {
          state.buffer = [];
          state.bufLen = (p[0] << 8) | p[1];
          return reply();
        }
        if (fn === 0x30) {
          state.buffer.push(...p.slice(0, Math.min(16, state.bufLen - state.buffer.length)));
          return reply();
        }
        if (fn === 0x70) {
          const address = (p[0] << 8) | p[1];
          if (address >= 0x0100) return error(0x05);
          state.files[address] = state.buffer.slice();
          state.commits.push(address);
          return reply();
        }
        if (fn === 0x90) {
          state.configure = p.slice(0, 11);
          state.activeFile = 0x01;
          state.mode = 'onboard';
          return reply();
        }
      }
      if (id === 0x8071) {
        if (fn === 0x00) {
          if (p[0] === 0xff && p[1] === 0xff) return reply([0xff, 0xff, 0, 0, 0, 0, 0, 2]);
          if (p[0] === 0xff && p[2] === 0x01) return reply([0xff, p[1], 0x01, p[3], 0x00, 0x00, 0x00, 0x00]);
          if (p[0] === 0xff) return reply([0xff, p[1], 0x00, 0x0c]);
          if (p[1] === 0xff) return reply([0, 0, 0, 1, EFFECTS.length]);
          if (p[1] >= EFFECTS.length) return error(0x02);
          return reply([0, p[1], EFFECTS[p[1]] >> 8, EFFECTS[p[1]] & 0xff]);
        }
        if (fn === 0x10) {
          if (state.mode !== 'host' || !(state.swFlags & 1)) return error(0x05);
          state.effect = { index: p[1], id: EFFECTS[p[1]], params: p.slice(2, 12) };
          return reply();
        }
        if (fn === 0x50) {
          if (p[0] === 1) {
            state.swFlags = p[1];
            state.evFlags = p[2];
          }
          return reply([p[0], state.swFlags, state.evFlags]);
        }
        if (fn === 0x70) {
          if (p[0] === 1) state.timers = [(p[3] << 8) | p[4], (p[5] << 8) | p[6]];
          const [idle, sleep] = state.timers;
          return reply([p[0], 0, 0, idle >> 8, idle & 0xff, sleep >> 8, sleep & 0xff]);
        }
        if (fn === 0x80) {
          if (!(state.swFlags & 2)) return error(0x05);
          state.power = p[1];
          return reply([p[0], p[1]]);
        }
      }
      if (id === 0x8081) {
        if (fn === 0x00) return reply([0, p[1], ...ZONE_PAGES[p[1]]]);
        if (!(state.swFlags & 1)) return error(0x05);
        const known = (zone) => (zone >= 1 && zone <= 79) || (zone >= 97 && zone <= 111) || zone === 254 || state.hiddenZones.has(zone);
        if (fn === 0x50) {
          for (let k = 0; k < 3; k += 1) {
            const [first, last] = [p[k * 5], p[k * 5 + 1]];
            if (!first || first === 0xff) break;
            for (let zone = first; zone <= last; zone += 1) {
              if (known(zone)) state.staged.set(zone, p.slice(k * 5 + 2, k * 5 + 5));
            }
          }
          return reply();
        }
        if (fn === 0x60) {
          for (let k = 3; k < 16; k += 1) {
            if (!p[k] || p[k] === 0xff) break;
            if (!known(p[k])) return error(0x02);
            state.staged.set(p[k], p.slice(0, 3));
          }
          return reply(p.slice(0, 4));
        }
        if (fn === 0x70) {
          state.frame = new Map(state.staged);
          state.frames += 1;
          return reply();
        }
      }
      if (id === 0x8040 && fn === 0x20) {
        state.brightness = (p[0] << 8) | p[1];
        return reply();
      }
      if (id === 0x1b05 && fn === 0x00) return reply([0x01, 0x00, 0x05, 0x80, 0x00, 0x00, 0x7f, 0x01]);
      return error(0x07);
    }
  }

  const fake = new FakeHid();
  const emit = (bytes) => setTimeout(() => {
    const out = new Uint8Array(19);
    out.set(bytes.slice(0, 19));
    const event = new Event('inputreport');
    event.reportId = 0x11;
    event.data = new DataView(out.buffer);
    fake.dispatchEvent(event);
  }, 2);

  // Симулирани събития: неактивност, натискане, рестарт, изключване и включване
  state.idle = () => emit([0xff, RGB_INDEX, 0x10, 0x00]);
  state.activity = () => emit([0xff, RGB_INDEX, 0x10, 0x01]);
  state.powerCycle = () => Object.assign(state, { mode: 'onboard', swFlags: 0, evFlags: 0, power: 1, effect: null });
  const hid = Object.assign(new EventTarget(), {
    requestDevice: async () => {
      sessionStorage.setItem('g515-granted', '1');
      return [fake];
    },
    getDevices: async () => (sessionStorage.getItem('g515-granted') ? [fake] : [])
  });
  state.unplug = () => {
    fake.opened = false;
    const event = new Event('disconnect');
    event.device = fake;
    hid.dispatchEvent(event);
  };
  state.plug = () => {
    state.powerCycle();
    const event = new Event('connect');
    event.device = fake;
    hid.dispatchEvent(event);
  };
  // Зона, която не е в битовата карта, но клавиатурата приема (за търсенето на Fn)
  state.hideZone = (zone) => state.hiddenZones.add(zone);
  Object.defineProperty(Navigator.prototype, 'hid', { configurable: true, get: () => hid });
})();
