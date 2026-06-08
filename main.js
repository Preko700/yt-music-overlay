const { app, BrowserWindow, globalShortcut } = require("electron");

let win;
let clickThrough = false;

function createWindow() {
    win = new BrowserWindow({
        width: 560,
        height: 150,
        x: 80,
        y: 80,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        resizable: true,
        hasShadow: false,
        backgroundColor: "#00000000",
        webPreferences: {
            nodeIntegration: true,
            contextIsolation: false,
        },
    });

    const html = `
<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    :root { color-scheme: dark; }
    body { margin:0; background:transparent; font-family:"Segoe UI", system-ui, sans-serif; }

    /* Contenedor principal (pill) */
    #pill{
      position: relative;
      margin: 10px;
      padding: 12px 14px;
      border-radius: 22px;
      overflow: hidden;

      background: rgba(18,18,18,.35);
      border: 1px solid rgba(255,255,255,.14);
      box-shadow: 0 14px 45px rgba(0,0,0,.35);

      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
    }

    /* Fondo basado en carátula */
    #bg{
      position:absolute;
      inset:-25px;                 /* agranda para que el blur no corte bordes */
      background-size: cover;
      background-position: center;
      filter: blur(18px) saturate(1.15) brightness(.75);
      transform: scale(1.1);
      opacity: .75;
    }

    /* Degradado para legibilidad */
    #shade{
      position:absolute;
      inset:0;
      background: linear-gradient(90deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.25) 55%, rgba(0,0,0,.40) 100%);
    }

    /* Zona invisible para arrastrar (arriba) */
    #drag{
      position:absolute;
      left:0; right:0; top:0;
      height: 22px;
      -webkit-app-region: drag;
      pointer-events: auto;
    }

    /* Contenido */
    #content{
      position: relative;
      display:flex;
      gap: 12px;
      align-items:center;
      user-select:none;
    }

    #artWrap{
      width: 62px;
      height: 62px;
      border-radius: 14px;
      overflow:hidden;
      background: rgba(255,255,255,.10);
      flex: 0 0 auto;
      border: 1px solid rgba(255,255,255,.16);
    }
    #art{ width:100%; height:100%; object-fit:cover; display:block; }

    #meta{ min-width:0; flex: 1 1 auto; }
    #title{
      font-weight: 850;
      font-size: 16px;
      line-height: 1.15;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      color: #fff;
      text-shadow: 0 2px 16px rgba(0,0,0,.55);
    }
    #artist{
      margin-top: 2px;
      opacity: .88;
      font-size: 13px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      text-shadow: 0 2px 16px rgba(0,0,0,.55);
    }

    #progressRow{
      margin-top: 10px;
      display:flex;
      align-items:center;
      gap: 10px;
    }
    #tLeft,#tRight{
      font-size: 12px;
      opacity: .78;
      font-variant-numeric: tabular-nums;
      min-width: 44px;
      text-shadow: 0 2px 16px rgba(0,0,0,.55);
    }
    #tRight{ text-align:right; }

    #track{
      position: relative;
      height: 4px;
      flex: 1 1 auto;
      border-radius: 999px;
      background: rgba(255,255,255,.20);
      overflow:hidden;
    }
    #fill{
      position:absolute;
      inset:0 auto 0 0;
      width:0%;
      background: rgba(255,255,255,.92);
      border-radius: 999px;
      box-shadow: 0 0 14px rgba(255,255,255,.18);
    }

    #state{
      margin-top: 6px;
      font-size: 12px;
      opacity: .8;
      text-shadow: 0 2px 16px rgba(0,0,0,.55);
    }

    /* Indicador pequeño (aparece 1.2s al cambiar click-through) */
    #toast{
      position:absolute;
      right: 12px;
      top: 12px;
      padding: 4px 8px;
      font-size: 12px;
      border-radius: 10px;
      background: rgba(0,0,0,.35);
      border: 1px solid rgba(255,255,255,.18);
      color: #fff;
      opacity: 0;
      transition: opacity .15s ease;
      pointer-events:none;
    }
    #toast.show{ opacity: 1; }
  </style>
</head>
<body>
  <div id="pill">
    <div id="bg"></div>
    <div id="shade"></div>
    <div id="drag"></div>

    <div id="toast"></div>

    <div id="content">
      <div id="artWrap"><img id="art" /></div>
      <div id="meta">
        <div id="title">Conectando…</div>
        <div id="artist"></div>
        <div id="progressRow">
          <div id="tLeft">0:00</div>
          <div id="track"><div id="fill"></div></div>
          <div id="tRight">-0:00</div>
        </div>
        <div id="state"></div>
      </div>
    </div>
  </div>

  <script>
    const { ipcRenderer } = require("electron");

    const HOST = "http://127.0.0.1:26538";
    const CLIENT_ID = "preko-overlay";
    let token = null;

    const elTitle = document.getElementById("title");
    const elArtist = document.getElementById("artist");
    const elArt = document.getElementById("art");
    const elBg = document.getElementById("bg");
    const elFill = document.getElementById("fill");
    const elTL = document.getElementById("tLeft");
    const elTR = document.getElementById("tRight");
    const elState = document.getElementById("state");
    const toast = document.getElementById("toast");
    const pill = document.getElementById("pill");

    function showToast(text){
      toast.textContent = text;
      toast.classList.add("show");
      clearTimeout(window.__toastT);
      window.__toastT = setTimeout(() => toast.classList.remove("show"), 1200);
    }

    ipcRenderer.on("overlay-state", (_e, state) => {
      // OJO: NO usamos document.body.style.pointerEvents = 'none'
      // porque si un día falla el atajo global te quedas atrapado.
      // El click-through real lo maneja Electron con setIgnoreMouseEvents.
      showToast("Click-through: " + (state.clickThrough ? "ON" : "OFF"));
    });

    function fmtTime(sec){
      sec = Math.max(0, Math.floor(sec || 0));
      const m = Math.floor(sec / 60);
      const s = String(sec % 60).padStart(2, "0");
      return m + ":" + s;
    }

    async function getToken() {
      const res = await fetch(\`\${HOST}/auth/\${CLIENT_ID}\`, { method: "POST" });
      if (!res.ok) throw new Error("Auth failed: " + res.status);
      const data = await res.json();
      return data.accessToken;
    }

    async function getSong() {
      const res = await fetch(\`\${HOST}/api/v1/song\`, {
        headers: { Authorization: "Bearer " + token }
      });
      if (!res.ok) throw new Error("Song fetch failed: " + res.status);
      return await res.json();
    }

    function render(song){
      const title = song?.title ?? "—";
      const artist = song?.artist ?? "";
      const paused = !!song?.isPaused;

      const elapsed = Number(song?.elapsedSeconds ?? 0);
      const dur = Number(song?.songDuration ?? 0);

      elTitle.textContent = title;
      elArtist.textContent = artist;

      const art = song?.imageSrc || "";
      if (art) {
        elArt.src = art;
        elBg.style.backgroundImage = \`url("\${art}")\`;
      }

      if (dur > 0) {
        const pct = Math.max(0, Math.min(1, elapsed / dur));
        elFill.style.width = (pct * 100).toFixed(2) + "%";
        elTL.textContent = fmtTime(elapsed);
        elTR.textContent = "-" + fmtTime(Math.max(0, dur - elapsed));
      } else {
        elFill.style.width = "0%";
        elTL.textContent = "0:00";
        elTR.textContent = "-0:00";
      }

      elState.textContent = paused ? "Pausado" : "Reproduciendo";
      pill.classList.toggle("paused", paused);
    }

    async function loop(){
      try{
        if (!token) token = await getToken();
        const song = await getSong();
        render(song);
      } catch(e){
        elTitle.textContent = "No conectado";
        elArtist.textContent = String(e.message || e);
        elState.textContent = "¿Pear abierto y API Server enabled?";
        elFill.style.width = "0%";
        elTL.textContent = "0:00";
        elTR.textContent = "-0:00";
      }
    }

    // primer estado del overlay
    ipcRenderer.send("request-state");

    loop();
    setInterval(loop, 500);
  </script>
</body>
</html>
  `;

    win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));

    clickThrough = false;
    win.setIgnoreMouseEvents(false);
}

app.whenReady().then(() => {
    const { ipcMain } = require("electron");

    createWindow();

    function setClickThrough(enabled) {
        clickThrough = enabled;

        // Esto es lo que realmente hace click-through en Electron:
        win.setIgnoreMouseEvents(enabled, { forward: true });

        // Pequeño feedback visual:
        win.webContents.send("overlay-state", { clickThrough });
    }

    ipcMain.on("request-state", (e) =>
        e.sender.send("overlay-state", { clickThrough })
    );

    // Atajo global (funcione o no la ventana enfocada)
    // Click-through ON/OFF
    const okCT = globalShortcut.register("Control+Alt+C", () => {
        setClickThrough(!clickThrough);
    });
    if (!okCT) console.log("No se pudo registrar el atajo Control+Alt+C (click-through)");

    // Ocultar / mostrar overlay
    const okShowHide = globalShortcut.register("Control+Alt+H", () => {
        win.isVisible() ? win.hide() : win.show();
    });
    if (!okShowHide) console.log("No se pudo registrar el atajo Control+Alt+H (show/hide)");
});

app.on("will-quit", () => globalShortcut.unregisterAll());
app.on("window-all-closed", () => app.quit());