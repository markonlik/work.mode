const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile, exec } = require('child_process');

const isMac = process.platform === 'darwin';
const isWindows = process.platform === 'win32';

const DATA_FILE = 'workmode.json';

const DEFAULT_CONFIG = {
  scenarios: [
    {
      id: 'work',
      name: 'Work',
      openApps: isMac
        ? ['Google Chrome', 'Slack', 'Figma']
        : ['chrome', 'slack', 'figma'],
      whitelist: isMac
        ? ['Finder', 'Work Mode']
        : ['explorer', 'Work Mode']
    }
  ],
  selectedScenarioId: 'work'
};

let tray = null;
let window = null;
let configCache = null;

function getUserDataPath() {
  return app.getPath('userData');
}

function loadConfig() {
  const filePath = path.join(getUserDataPath(), DATA_FILE);
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    configCache = JSON.parse(raw);
  } catch (err) {
    configCache = DEFAULT_CONFIG;
  }
  return configCache;
}

function saveConfig(nextConfig) {
  const filePath = path.join(getUserDataPath(), DATA_FILE);
  configCache = nextConfig;
  fs.writeFileSync(filePath, JSON.stringify(nextConfig, null, 2));
}

function createTrayIcon() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#0f2027"/>
          <stop offset="50%" stop-color="#203a43"/>
          <stop offset="100%" stop-color="#2c5364"/>
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="52" height="52" rx="12" fill="url(#g)"/>
      <path d="M18 20l8 24 6-14 6 14 8-24" fill="none" stroke="#f7f5ef" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  `;

  const image = nativeImage.createFromDataURL(
    `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
  );
  return image.resize({ width: 18, height: 18 });
}

function createWindow() {
  window = new BrowserWindow({
    width: 420,
    height: 620,
    show: false,
    resizable: false,
    backgroundColor: '#0d1216',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  window.setMenuBarVisibility(false);
  window.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  window.on('blur', () => {
    if (isMac) {
      window.hide();
    }
  });
}

function toggleWindow() {
  if (!window) return;
  if (window.isVisible()) {
    window.hide();
  } else {
    window.show();
    window.focus();
  }
}

function createTray() {
  tray = new Tray(createTrayIcon());
  tray.setToolTip('Work Mode');
  tray.on('click', toggleWindow);

  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open Work Mode', click: toggleWindow },
    { type: 'separator' },
    { label: 'Open Data Folder', click: () => shell.openPath(getUserDataPath()) },
    { label: 'Quit', click: () => app.quit() }
  ]);

  tray.setContextMenu(contextMenu);
}

function normalizeName(name) {
  return String(name || '').trim().toLowerCase();
}

function buildWhitelist(baseList, scenarioWhitelist) {
  const systemSafe = isMac
    ? ['finder', 'system settings', 'work mode', 'windowserver', 'loginwindow']
    : ['explorer', 'system', 'registry', 'searchhost', 'startmenuexperiencehost', 'shellexperiencehost', 'runtimebroker', 'textinputhost', 'dwm', 'work mode'];

  const list = [...baseList, ...systemSafe, ...scenarioWhitelist];
  const normalized = new Set(list.map(normalizeName).filter(Boolean));
  return normalized;
}

function closeAllExcept(whitelist) {
  if (isMac) {
    const whitelistArray = Array.from(whitelist).map((name) => name.toLowerCase());
    const script = `
      set whitelist to {${whitelistArray.map((name) => `"${name}"`).join(', ')}}
      tell application "System Events"
        set appList to name of (processes where background only is false)
      end tell
      repeat with appName in appList
        set appNameLower to (appName as text)
        set appNameLower to (do shell script "echo " & quoted form of appNameLower & " | tr '[:upper:]' '[:lower:]'")
        if whitelist does not contain appNameLower then
          try
            tell application appName to quit
          end try
        end if
      end repeat
    `;

    execFile('osascript', ['-e', script], (error) => {
      if (error) {
        console.error('closeAllExcept error', error);
      }
    });
  }

  if (isWindows) {
    const whitelistArray = Array.from(whitelist).map((name) => name.toLowerCase());
    const whitelistParam = whitelistArray.join(',');

    const psScript = `
      $whitelist = "${whitelistParam}".Split(',') | ForEach-Object { $_.ToLower() }
      Get-Process | ForEach-Object {
        $name = $_.Name.ToLower()
        if ($whitelist -notcontains $name) {
          try { Stop-Process -Id $_.Id -Force } catch {}
        }
      }
    `;

    exec(`powershell -NoProfile -Command "${psScript.replace(/\n/g, '')}"`, (error) => {
      if (error) {
        console.error('closeAllExcept error', error);
      }
    });
  }
}

function openApps(apps) {
  const list = apps.map((item) => String(item).trim()).filter(Boolean);
  if (!list.length) return;

  if (isMac) {
    list.forEach((appName) => {
      execFile('open', ['-a', appName], (error) => {
        if (error) {
          console.error('open app error', appName, error);
        }
      });
    });
  }

  if (isWindows) {
    list.forEach((appName) => {
      const cmd = `start "" "${appName}"`;
      exec(`cmd /c ${cmd}`, (error) => {
        if (error) {
          console.error('open app error', appName, error);
        }
      });
    });
  }
}

app.whenReady().then(() => {
  loadConfig();
  createWindow();
  createTray();

  if (isMac) {
    app.dock.hide();
  }
});

app.on('window-all-closed', (event) => {
  event.preventDefault();
});

ipcMain.handle('config:get', () => {
  return configCache || loadConfig();
});

ipcMain.handle('config:save', (event, nextConfig) => {
  saveConfig(nextConfig);
  return { ok: true };
});

ipcMain.handle('actions:closeAllExcept', (event, scenario) => {
  const whitelist = buildWhitelist([], scenario.whitelist || []);
  closeAllExcept(whitelist);
  return { ok: true };
});

ipcMain.handle('actions:runScenario', (event, scenario) => {
  const whitelist = buildWhitelist([], scenario.whitelist || []);
  closeAllExcept(whitelist);
  openApps(scenario.openApps || []);
  return { ok: true };
});
