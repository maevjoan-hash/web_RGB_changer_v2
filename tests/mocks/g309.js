// Симулирана Logitech G309 (HID++ 2.0, устройство 0xFF): име, батерия, DPI (0x2202) и профили в паметта (0x8100).
// Фабричният профил е във формат с DPI по 2 байта от байт 3 (400/800/1200/1600/3200, по подразбиране ниво 3)
// и бутоните от байт 32. Състоянието е в window.__g309.
(() => {
  const FEATURES = [0x0000, 0x0001, 0x0003, 0x0005, 0x1004, 0x2202, 0x8100];
  const SECTOR_SIZE = 255;

  const crc16 = (bytes) => {
    let crc = 0xffff;
    for (const byte of bytes) {
      crc ^= byte << 8;
      for (let bit = 0; bit < 8; bit += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc;
  };
  const withCrc = (bytes) => {
    const crc = crc16(bytes.slice(0, bytes.length - 2));
    bytes[bytes.length - 2] = crc >> 8;
    bytes[bytes.length - 1] = crc & 0xff;
    return bytes;
  };

  const factory = Array(SECTOR_SIZE).fill(0xff);
  factory[0] = 0x01; // честота на отчитане
  factory[1] = 0x02; // ниво по подразбиране (0 = първо)
  factory[2] = 0x00;
  [400, 800, 1200, 1600, 3200].forEach((dpi, slot) => {
    factory[3 + slot * 2] = dpi & 0xff;
    factory[4 + slot * 2] = dpi >> 8;
  });
  const BUTTONS = [[0x80, 0x01, 0x00, 0x01], [0x80, 0x01, 0x00, 0x02], [0x80, 0x01, 0x00, 0x04], [0x80, 0x01, 0x00, 0x08], [0x80, 0x01, 0x00, 0x10], [0x90, 0x05, 0xff, 0x00]];
  BUTTONS.forEach((entry, index) => factory.splice(32 + index * 4, 4, ...entry));
  withCrc(factory);

  const romDirectory = Array(SECTOR_SIZE).fill(0xff);
  romDirectory.splice(0, 8, 0x01, 0x01, 0x01, 0x00, 0xff, 0xff, 0x00, 0x00);
  withCrc(romDirectory);

  const state = {
    sectors: { 0x0100: romDirectory, 0x0101: factory, 0x0000: Array(SECTOR_SIZE).fill(0xff) },
    mode: 0x01, currentProfile: 0x0101, dpiIndex: 0, dpi: 400, writes: [], pending: null, log: []
  };
  window.__g309 = state;

  class FakeHid extends EventTarget {
    constructor() {
      super();
      this.vendorId = 0x046d;
      this.productId = 0xc547;
      this.productName = 'G309 LIGHTSPEED';
      this.opened = false;
      this.collections = [{ usagePage: 0xff43, outputReports: [{ reportId: 0x11 }] }];
    }

    async open() { this.opened = true; }

    async close() { this.opened = false; }

    async sendReport(reportId, data) {
      const [index, feature, fnsw, ...p] = data;
      const fn = fnsw & 0xf0;
      const reply = (params = []) => emit([index, feature, fnsw, ...params]);
      const error = (code) => emit([index, 0xff, feature, fnsw, code]);
      if (index !== 0xff) return error(0x09);
      const id = FEATURES[feature];
      state.log.push([id, fn]);

      if (feature === 0 && fn === 0x00) {
        const wanted = (p[0] << 8) | p[1];
        return reply([FEATURES.includes(wanted) ? FEATURES.indexOf(wanted) : 0, 0, 0]);
      }
      if (feature === 0 && fn === 0x10) return reply([4, 2, p[2]]);
      if (id === 0x0005) {
        const name = 'G309 LIGHTSPEED';
        return fn === 0x00 ? reply([name.length]) : reply([...new TextEncoder().encode(name.slice(p[0], p[0] + 16))]);
      }
      if (id === 0x1004 && fn === 0x10) return reply([70, 0, 0]);
      if (id === 0x2202) {
        if (fn === 0x10) return reply([0, 0, 0x00]);
        // 100…25600 през 50: 100, стъпка 50 (0xE032), 25600, край
        if (fn === 0x20) return reply(p[2] === 0 ? [0, 0, 0, 0x00, 0x64, 0xe0, 0x32, 0x64, 0x00, 0x00, 0x00] : [0, 0, p[2], 0, 0]);
        if (fn === 0x50) return reply([0, state.dpi >> 8, state.dpi & 0xff, 0, 0, 0, 0, 0, 0, 0]);
        if (fn === 0x60) {
          state.dpi = (p[1] << 8) | p[2];
          return reply();
        }
      }
      if (id === 0x8100) {
        if (fn === 0x00) return reply([0x01, 0x06, 0x00, 0x01, 0x00, 0x06, 0x08, SECTOR_SIZE >> 8, SECTOR_SIZE & 0xff]);
        if (fn === 0x10) {
          state.mode = p[0];
          return reply();
        }
        if (fn === 0x20) return reply([state.mode]);
        if (fn === 0x30) {
          state.currentProfile = (p[0] << 8) | p[1];
          return reply();
        }
        if (fn === 0x40) return reply([state.currentProfile >> 8, state.currentProfile & 0xff]);
        if (fn === 0x50) {
          const sector = state.sectors[(p[0] << 8) | p[1]] || Array(SECTOR_SIZE).fill(0);
          const at = (p[2] << 8) | p[3];
          return reply(sector.slice(at, at + 16));
        }
        if (fn === 0x60) {
          state.pending = { sector: (p[0] << 8) | p[1], length: (p[4] << 8) | p[5], bytes: [] };
          return reply();
        }
        if (fn === 0x70) {
          state.pending.bytes.push(...p.slice(0, 16));
          return reply();
        }
        if (fn === 0x80) {
          const { sector, length, bytes } = state.pending;
          state.sectors[sector] = bytes.slice(0, length);
          state.writes.push(sector);
          state.pending = null;
          return reply();
        }
        if (fn === 0xb0) return reply([state.dpiIndex]);
        if (fn === 0xc0) {
          state.dpiIndex = p[0];
          return reply();
        }
      }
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
  const hid = Object.assign(new EventTarget(), {
    requestDevice: async () => {
      sessionStorage.setItem('g309-granted', '1');
      return [fake];
    },
    getDevices: async () => (sessionStorage.getItem('g309-granted') ? [fake] : [])
  });
  Object.defineProperty(Navigator.prototype, 'hid', { configurable: true, get: () => hid });
})();
