// Симулирани Sony WH-1000XM5 зад Web Serial (Bluetooth RFCOMM, протокол V2). Състоянието е в window.__xm5.
(() => {
  const V2 = '956c7b26-d49a-4ba8-b03f-b17d393cb6e2';
  const encode = (type, seq, payload) => {
    const n = payload.length;
    const body = [type, seq, 0, 0, (n >> 8) & 0xff, n & 0xff, ...payload];
    body.push(body.reduce((sum, byte) => sum + byte, 0) & 0xff);
    const out = [0x3e];
    body.forEach((byte) => (byte === 0x3c || byte === 0x3d || byte === 0x3e ? out.push(0x3d, byte & 0xef) : out.push(byte)));
    out.push(0x3c);
    return Uint8Array.from(out);
  };
  let body = null;
  let escaped = false;
  const decode = (bytes) => {
    const frames = [];
    for (const byte of bytes) {
      if (byte === 0x3e) {
        body = [];
        escaped = false;
      } else if (!body) {
        // извън кадър
      } else if (byte === 0x3c) {
        const length = (body[4] << 8) | body[5];
        frames.push({ type: body[0], seq: body[1], payload: body.slice(6, 6 + length) });
        body = null;
      } else if (byte === 0x3d) {
        escaped = true;
      } else {
        body.push(escaped ? byte | 0x10 : byte);
        escaped = false;
      }
    }
    return frames;
  };

  const PRESET_BANDS = { 0x00: [10, 10, 10, 10, 10, 10], 0x16: [10, 16, 14, 10, 9, 10], 0x14: [10, 8, 12, 15, 12, 9] };
  const s = { E: 1, T: 0, V: 0, L: 12, battery: 72, charging: 0, preset: 0x16, eq: PRESET_BANDS[0x16], dsee: 0, stc: 0x01, seq: 0, sent: 0, acks: 0, log: [] };
  window.__xm5 = s;
  let controller = null;
  const push = (bytes) => controller && controller.enqueue(bytes);
  const message = (payload) => setTimeout(() => {
    push(encode(0x0c, s.seq, payload));
    s.seq = 1 - s.seq;
    s.sent += 1;
  }, 5);
  const ambient = (code) => message([code, 0x17, 0x01, s.E, s.T, s.V, s.L]);
  const eq = (code) => message([code, 0x00, s.preset, 0x06, ...s.eq]);

  const handle = (frame) => {
    if (frame.type === 0x01) {
      s.acks += 1;
      return;
    }
    const p = frame.payload;
    s.log.push(p.map((x) => x.toString(16).padStart(2, '0')).join(' '));
    push(encode(0x01, 1 - frame.seq, []));
    const [code, sub] = p;
    if (code === 0x00) message([0x01, 0x00, 0x03, 0x00, 0x20, 0x16, 0x00, 0x00]);
    else if (code === 0x04 && sub === 0x02) message([0x05, 0x02, 5, ...new TextEncoder().encode('1.2.6')]);
    else if (code === 0x66) ambient(0x67);
    else if (code === 0x68) {
      [s.E, s.T, s.V, s.L] = p.slice(3, 7);
      ambient(0x69);
    } else if (code === 0x22) message([0x23, 0x00, s.battery, s.charging]);
    else if (code === 0x56) eq(0x57);
    else if (code === 0x58) {
      s.preset = p[2];
      s.eq = p[2] === 0xa0 ? p.slice(4, 10) : (PRESET_BANDS[p[2]] || PRESET_BANDS[0]);
      eq(0x59);
    } else if (code === 0xe6) message([0xe7, 0x01, s.dsee]);
    else if (code === 0xe8) {
      s.dsee = p[2];
      message([0xe9, 0x01, s.dsee]);
    } else if (code === 0xf6) message([0xf7, 0x0c, s.stc, 0x01]);
    else if (code === 0xf8) {
      s.stc = p[2];
      message([0xf9, 0x0c, s.stc, 0x01]);
    }
  };

  const port = Object.assign(new EventTarget(), {
    getInfo: () => ({ bluetoothServiceClassId: V2 }),
    async open() {
      s.seq = 0;
      body = null;
      this.readable = new ReadableStream({ start(c) { controller = c; }, cancel() { controller = null; } });
      this.writable = new WritableStream({ write(chunk) { decode(chunk).forEach(handle); } });
    },
    async close() { controller = null; }
  });
  // Натискане на бутона на слушалките: шумопотискане → околен звук → изключено
  s.press = () => {
    if (s.E && !s.T) s.T = 1;
    else if (s.E) s.E = 0;
    else {
      s.E = 1;
      s.T = 0;
    }
    ambient(0x69);
  };
  const serial = Object.assign(new EventTarget(), {
    requestPort: async (options) => {
      s.requestOptions = options;
      sessionStorage.setItem('xm5-granted', '1');
      return port;
    },
    getPorts: async () => (sessionStorage.getItem('xm5-granted') ? [port] : [])
  });
  Object.defineProperty(Navigator.prototype, 'serial', { configurable: true, get: () => serial });
})();
