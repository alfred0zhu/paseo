const { app, BrowserWindow } = require("electron");

app.setPath("userData", process.env.PASEO_ELECTRON_QA_PROFILE);
app.setActivationPolicy("accessory");
app.dock.hide();
app.whenReady().then(() => {
  const window = new BrowserWindow({
    show: false,
    skipTaskbar: true,
    x: 0,
    y: 0,
    width: 1100,
    height: 900,
    webPreferences: { backgroundThrottling: false },
  });
  window.once("ready-to-show", () => window.showInactive());
  return window.loadURL("about:blank");
});
