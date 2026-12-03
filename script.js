// --- ЛОГИКА ЗА ЗВЕЗДНИЯ ФОН ---
const canvas = document.getElementById('space-background');
if (canvas) {
  const ctx = canvas.getContext('2d');
  let width, height;

  const stars = [];
  const numStars = 150;

  for (let i = 0; i < numStars; i++) {
    stars.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      radius: Math.random() * 1.5,
      speed: Math.random() * 0.5 + 0.1,
      opacity: Math.random()
    });
  }

  function resize() {
    const oldWidth = width;
    const oldHeight = height;

    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;

    // Разпределяме звездите пропорционално, за да покриват целия нов размер
    if (oldWidth && oldHeight) {
      stars.forEach((star) => {
        star.x = (star.x / oldWidth) * width;
        star.y = (star.y / oldHeight) * height;
      });
    }
  }

  // При „намалено движение“ в системата звездите се рисуват веднъж и остават неподвижни.
  // Рисуват се само при фон „Звезди“ от менюто „Външен вид“ (appearance.js задава data-bg на <html>).
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const starsOn = () => document.documentElement.dataset.bg === 'stars';
  let animationId = null;

  function drawStars() {
    ctx.clearRect(0, 0, width, height);
    if (!starsOn()) {
      animationId = null;
      return;
    }

    stars.forEach((star) => {
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${star.opacity})`;
      ctx.fill();

      if (reducedMotion.matches) return;

      star.y -= star.speed;

      if (star.y < 0) {
        star.y = height;
        star.x = Math.random() * width;
      }
    });

    animationId = reducedMotion.matches ? null : requestAnimationFrame(drawStars);
  }

  window.addEventListener('resize', () => {
    resize();
    // Смяната на размера изчиства платното, затова неподвижният фон се рисува отново
    if (animationId === null) drawStars();
  });
  reducedMotion.addEventListener('change', () => {
    if (animationId === null) drawStars();
  });
  document.addEventListener('appearancechange', () => {
    if (animationId === null) drawStars();
  });

  resize();
  drawStars();
}

// --- ОТВОРЕН КАТО ФАЙЛ ---
// Браузърът не позволява връзка с устройства (WebHID, Web Serial) от страница, отворена като файл (file://).
// На Windows start.bat отваря сайта през http://localhost, без да се инсталира нищо (виж windows/server.ps1).
window.SiteEnv = (() => {
  const { t } = I18n;
  const isWindows = /Windows/i.test(navigator.userAgent);
  return {
    isWindows,
    isFile: location.protocol === 'file:',
    fileMessage: () => (isWindows
      ? t('Сайтът е отворен като файл и браузърът не позволява връзка с устройства. Отвори го със start.bat от папката на сайта – без инсталиране.')
      : t('Сайтът е отворен като файл и браузърът не позволява връзка с устройства. Отвори го през http://localhost или https://.'))
  };
})();

if (SiteEnv.isFile) {
  const notice = document.createElement('p');
  notice.className = 'site-notice';
  notice.setAttribute('role', 'alert');
  notice.textContent = SiteEnv.fileMessage();
  document.querySelector('.app-header')?.after(notice);
}

// --- ЛОГИКА ЗА БУТОНИТЕ ---
const connectedDevicesBtn = document.querySelector('#connected-devices-btn');
const layoutSwitchers = document.querySelectorAll('.layout-switcher');

layoutSwitchers.forEach((switcher) => {
  const button = switcher.querySelector('.layout-switcher__btn');
  const options = switcher.querySelector('.layout-options');

  if (!button || !options) return;

  const setOpen = (isOpen) => {
    switcher.classList.toggle('is-open', isOpen);
    button.setAttribute('aria-expanded', String(isOpen));
  };

  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', options.id);

  button.addEventListener('click', () => {
    setOpen(!switcher.classList.contains('is-open'));
  });

  // Изборът на опция затваря менюто (за линковете страницата така или иначе се сменя)
  options.addEventListener('click', (event) => {
    if (event.target.closest('.layout-option')) setOpen(false);
  });

  document.addEventListener('click', (event) => {
    if (!switcher.contains(event.target)) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && switcher.classList.contains('is-open')) {
      setOpen(false);
      button.focus();
    }
  });
});

if (connectedDevicesBtn) {
  const deviceStatus = document.createElement('p');
  deviceStatus.className = 'device-status';
  deviceStatus.setAttribute('role', 'status');
  deviceStatus.hidden = true;
  (connectedDevicesBtn.closest('.app-header') || connectedDevicesBtn).after(deviceStatus);

  const { t } = I18n;
  const showStatus = (message, isError = false) => {
    deviceStatus.textContent = message;
    deviceStatus.classList.toggle('device-status--error', isError);
    deviceStatus.hidden = false;
  };

  connectedDevicesBtn.addEventListener('click', async () => {
    if (SiteEnv.isFile) {
      showStatus(SiteEnv.fileMessage(), true);
      return;
    }

    if (!navigator.hid) {
      showStatus(t('Браузърът не поддържа WebHID. Използвай Chrome или Edge.'), true);
      return;
    }

    if (!window.isSecureContext) {
      showStatus(t('WebHID работи само през https:// или http://localhost.'), true);
      return;
    }

    try {
      const devices = await navigator.hid.requestDevice({ filters: [] });

      if (devices.length === 0) {
        showStatus(t('Не е избрано устройство.'));
        return;
      }

      const names = devices.map((device) => device.productName || t('Неизвестно устройство'));
      showStatus(t('Свързани устройства: {devices}', { devices: [...new Set(names)].join(', ') }));
    } catch (error) {
      console.error(error);
      showStatus(t('Възникна грешка при търсенето на устройства.'), true);
    }
  });
}

// --- МЕНЮТА „ОЩЕ“ ---
// Второстепенните действия на устройствата са в <details class="action-menu">; затварят се след избор,
// при клик извън тях и с Escape
document.addEventListener('click', (event) => {
  document.querySelectorAll('.action-menu[open]').forEach((menu) => {
    if (!menu.contains(event.target) || event.target.closest('.action-menu__list button')) menu.open = false;
  });
});

// Отвореното меню се измества, ако би излязло извън екрана (бутонът му може да е в левия или в десния край)
const fitActionMenu = (menu) => {
  const list = menu.querySelector('.action-menu__list');
  if (!list || !menu.open) return;
  list.style.transform = '';
  const rect = list.getBoundingClientRect();
  const edge = document.documentElement.clientWidth - 8;
  const shift = rect.right > edge ? edge - rect.right : rect.left < 8 ? 8 - rect.left : 0;
  if (shift) list.style.transform = `translateX(${Math.round(shift)}px)`;
};

document.addEventListener('toggle', (event) => {
  if (event.target.matches?.('.action-menu')) fitActionMenu(event.target);
}, true);

window.addEventListener('resize', () => document.querySelectorAll('.action-menu[open]').forEach(fitActionMenu));

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  document.querySelectorAll('.action-menu[open]').forEach((menu) => {
    menu.open = false;
    menu.querySelector('summary').focus();
  });
});

// --- НАЧАЛНА СТРАНИЦА: СЪСТОЯНИЕ НА КАРТИТЕ ---
// Браузърът казва кои устройства вече са разрешени за сайта (без да пита човека). „Свързва се автоматично“
// се показва само там, където страницата наистина го прави: клавиатурата (освен след „Прекъсни“) и
// слушалките (след първо свързване). Без WebHID / Web Serial картите остават „Не е свързана“.
const SONY_SERVICES = ['956c7b26-d49a-4ba8-b03f-b17d393cb6e2', '96cc203e-5068-46ad-b32d-e316f5e069ba'];
const LOGITECH_VENDOR = 0x046d;

const readFlag = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

async function updateHomeStatus() {
  const cards = document.querySelectorAll('[data-home-device]');
  if (cards.length === 0) return;
  const { t } = I18n;

  const hidDevices = navigator.hid ? await navigator.hid.getDevices().catch(() => []) : [];
  const logitech = hidDevices.filter((device) => device.vendorId === LOGITECH_VENDOR);
  // Страницата на клавиатурата разпознава G515 и през приемник (по името, което клавиатурата съобщава)
  const isKeyboard = (device) => /G515|receiver/i.test(device.productName || '');
  const ports = navigator.serial ? await navigator.serial.getPorts().catch(() => []) : [];

  const states = {
    keyboard: logitech.some(isKeyboard) ? (readFlag('rgb-changer-g515-auto') !== 'off' ? 'auto' : 'allowed') : 'none',
    mouse: logitech.some((device) => !isKeyboard(device)) ? 'allowed' : 'none',
    headphones: ports.some((port) => SONY_SERVICES.includes(port.getInfo?.().bluetoothServiceClassId))
      ? (readFlag('rgb-changer-sony-auto') === 'on' ? 'auto' : 'allowed')
      : 'none'
  };
  const texts = {
    auto: t('Разрешена · свързва се автоматично'),
    allowed: t('Разрешена'),
    none: t('Не е свързана')
  };

  cards.forEach((card) => {
    const status = card.querySelector('[data-home-status]');
    const state = states[card.dataset.homeDevice];
    if (!status || !state) return;
    status.dataset.state = state === 'none' ? 'none' : 'allowed';
    status.textContent = texts[state];
  });
}

updateHomeStatus();
