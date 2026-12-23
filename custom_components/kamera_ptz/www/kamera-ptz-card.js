// Kamera PTZ – podgląd na żywo + sterowanie obrotem (integracja kamera_ptz) + automatyczny pełny ekran
// po obróceniu telefonu poziomo. https://github.com/Webdroonix/ha-kamera-ptz
// type: custom:kamera-ptz-card
// entity: camera.x            (wymagane)
// privacy: switch.x           (opcjonalnie – przełącznik zasłaniania kamery)
// glosnik: media_player.x     (opcjonalnie – włącza przycisk „mów przez głośnik”)
// tts: tts.x  glos: pl-PL-ZofiaNeural  jezyk: pl-PL   (opcjonalnie)
// back: /sciezka  krok: 0.2 (s)  nazwa: Kamera  auto_pelny: true
class KameraPtzCard extends HTMLElement {
  setConfig(c) {
    if (!c.entity) throw new Error("Podaj entity (kamera)");
    this.c = Object.assign({ krok: 0.2, nazwa: "Kamera", auto_pelny: true }, c);
  }
  static getStubConfig(hass) {
    return { entity: Object.keys(hass?.states || {}).find((e) => e.startsWith("camera.")) || "camera.kamera" };
  }
  getCardSize() { return 6; }
  connectedCallback() {
    this._mq = window.matchMedia("(orientation: landscape) and (max-height: 600px)");
    this._mqFn = () => this._uklad();
    this._mq.addEventListener?.("change", this._mqFn);
    this._zegar = setInterval(() => this._czas(), 15000);
    if (this._h) this._zbuduj();
  }
  disconnectedCallback() {
    this._mq?.removeEventListener?.("change", this._mqFn);
    clearInterval(this._zegar); clearInterval(this._odsw); clearTimeout(this._chowaj);
    this._mikro?.getTracks().forEach((x) => x.stop()); this._mikro = null;
    this._pelny(false);
  }
  set hass(h) {
    const pierwszy = !this._h; this._h = h;
    if (pierwszy || !this._root) this._zbuduj();
    if (this._str) this._str.hass = h;
    const st = h.states[this.c.entity];
    if (this._str && st && this._str.stateObj?.last_changed !== st.last_changed) this._str.stateObj = st;
    this._stan();
  }

  async _zbuduj() {
    if (!this._h || !this.isConnected || this._root) return;
    const r = this.attachShadow ? (this.shadowRoot || this.attachShadow({ mode: "open" })) : this;
    this._root = r;
    r.innerHTML = `
    <style>
      :host { display:block; }
      .box { position:relative; overflow:hidden; border-radius:24px; background:#000; border:1px solid rgba(103,232,249,.35);
        box-shadow:0 0 28px rgba(34,211,238,.18); aspect-ratio:16/9; -webkit-user-select:none; user-select:none; touch-action:manipulation; }
      .box.pelny { position:fixed; inset:0; z-index:9999; border-radius:0; border:0; aspect-ratio:auto; width:100vw; height:100vh; height:100dvh; }
      .obraz { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; }
      .obraz > * { width:100%; height:100%; object-fit:contain; display:block; --video-max-height:100%; }
      .warstwa { position:absolute; inset:0; transition:opacity .35s; pointer-events:none; }
      .warstwa.ukryta { opacity:0; } .warstwa.ukryta * { pointer-events:none !important; }
      .btn { position:absolute; pointer-events:auto; width:52px; height:52px; border-radius:50%; border:1px solid rgba(255,255,255,.25);
        background:rgba(6,10,28,.45); backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); color:#fff; display:flex;
        align-items:center; justify-content:center; cursor:pointer; padding:0; -webkit-tap-highlight-color:transparent; }
      .btn:active, .btn.wcisniety { background:rgba(34,211,238,.55); transform:scale(.94); }
      .btn ha-icon { --mdc-icon-size:28px; }
      .maly { width:42px; height:42px; } .maly ha-icon { --mdc-icon-size:22px; }
      .l { left:14px; top:50%; margin-top:-26px; } .p { right:14px; top:50%; margin-top:-26px; }
      .g { top:14px; left:50%; margin-left:-26px; } .d { bottom:14px; left:50%; margin-left:-26px; }
      .wstecz { top:14px; left:14px; } .prywat { top:14px; right:14px; } .pelnyb { bottom:14px; right:14px; } .dzwiek { bottom:14px; right:66px; } .pelny .dzwiek { right:84px; }
      .dzwiek.on { background:rgba(34,211,238,.55); }
      .mowb { top:14px; right:${this.c.privacy ? 66 : 14}px; } .mowb.brak { display:none; } .pelny .mowb { right:${this.c.privacy ? 84 : 20}px; }
      .mowb.on { background:rgba(167,139,250,.6); }
      .mowa { position:absolute; left:50%; bottom:76px; transform:translateX(-50%); width:min(92%, 460px); pointer-events:auto; display:none;
        background:rgba(6,10,28,.72); backdrop-filter:blur(12px); -webkit-backdrop-filter:blur(12px); border:1px solid rgba(167,139,250,.45);
        border-radius:20px; padding:10px; gap:8px; align-items:center; box-sizing:border-box; }
      .mowa.on { display:flex; flex-wrap:wrap; }
      .mowa input { flex:1 1 160px; min-width:0; font:16px system-ui, sans-serif; color:#fff; background:rgba(255,255,255,.08);
        border:1px solid rgba(255,255,255,.2); border-radius:14px; padding:10px 12px; outline:none; }
      .mowa button { font:600 14px system-ui, sans-serif; color:#fff; border:0; border-radius:14px; padding:10px 14px; cursor:pointer;
        background:#7c3aed; -webkit-tap-highlight-color:transparent; }
      .mowa .nagraj { background:#0e7490; touch-action:none; -webkit-user-select:none; user-select:none; }
      .mowa .nagraj.rec { background:#e11d48; animation:m 1s infinite; }
      .mowa .info { flex-basis:100%; color:#a5b0d6; font:12px system-ui, sans-serif; text-align:center; } .srodek { bottom:14px; left:14px; }
      .live { position:absolute; left:${this.c.back ? 66 : 14}px; top:22px; pointer-events:none; color:#fff; font:600 13px system-ui, sans-serif;
        background:rgba(6,10,28,.45); padding:5px 10px; border-radius:999px; backdrop-filter:blur(8px); -webkit-backdrop-filter:blur(8px); }
      .kropka { display:inline-block; width:8px; height:8px; border-radius:50%; background:#fb7185; margin-right:6px; animation:m 1.4s infinite; }
      @keyframes m { 50% { opacity:.25 } }
      .prywatnosc { position:absolute; inset:0; display:none; align-items:center; justify-content:center; flex-direction:column; gap:8px;
        color:#a5b0d6; font:600 16px system-ui, sans-serif; background:radial-gradient(circle at 50% 40%, #1a1f4a, #05081a); }
      .prywatnosc.on { display:flex; }
      .pelny .btn { width:60px; height:60px; } .pelny .l { left:max(20px, env(safe-area-inset-left)); } .pelny .p { right:max(20px, env(safe-area-inset-right)); }
    </style>
    <div class="box">
      <div class="obraz"></div>
      <div class="prywatnosc"><ha-icon icon="mdi:eye-off" style="--mdc-icon-size:40px"></ha-icon>Kamera zasłonięta</div>
      <div class="warstwa">
        <div class="live"><span class="kropka"></span><span class="t">NA ŻYWO</span></div>
        ${this.c.back ? `<button class="btn maly wstecz" data-a="wstecz" title="Powrót"><ha-icon icon="mdi:arrow-left"></ha-icon></button>` : ""}
        ${this.c.privacy ? `<button class="btn maly prywat" data-a="prywat" title="Zasłoń"><ha-icon icon="mdi:eye-off"></ha-icon></button>` : ""}
        <button class="btn g" data-k="gora" title="W górę"><ha-icon icon="mdi:chevron-up"></ha-icon></button>
        <button class="btn d" data-k="dol" title="W dół"><ha-icon icon="mdi:chevron-down"></ha-icon></button>
        <button class="btn l" data-k="lewo" title="W lewo"><ha-icon icon="mdi:chevron-left"></ha-icon></button>
        <button class="btn p" data-k="prawo" title="W prawo"><ha-icon icon="mdi:chevron-right"></ha-icon></button>
        <button class="btn maly srodek" data-a="srodek" title="Wróć do pozycji domowej"><ha-icon icon="mdi:home-import-outline"></ha-icon></button>
        <button class="btn maly mowb${this.c.glosnik ? "" : " brak"}" data-a="mow" title="Mów przez głośnik"><ha-icon icon="mdi:account-voice"></ha-icon></button>
        <div class="mowa">
          <input class="tekst" type="text" placeholder="Napisz lub podyktuj…" enterkeyhint="send">
          <button class="powiedz">Powiedz</button>
          <button class="nagraj">🎤 Przytrzymaj i mów</button>
          <div class="info"></div>
        </div>
        <button class="btn maly dzwiek" data-a="dzwiek" title="Dźwięk"><ha-icon icon="mdi:volume-off"></ha-icon></button>
        <button class="btn maly pelnyb" data-a="pelny" title="Pełny ekran"><ha-icon icon="mdi:fullscreen"></ha-icon></button>
      </div>
    </div>`;
    this._box = r.querySelector(".box");
    this._warstwa = r.querySelector(".warstwa");
    await this._obraz();
    this._zdarzenia();
    this._uklad(); this._stan(); this._czas(); this._pokaz();
  }

  async _obraz() {
    const miejsce = this._root.querySelector(".obraz");
    const st = this._h.states[this.c.entity];
    try {
      if (!customElements.get("ha-camera-stream")) {
        const pom = await window.loadCardHelpers?.();
        pom?.createCardElement({ type: "picture-entity", entity: this.c.entity });
        await Promise.race([customElements.whenDefined("ha-camera-stream"), new Promise((r) => setTimeout(r, 3000))]);
      }
    } catch (e) { /* zostaje obrazek */ }
    if (customElements.get("ha-camera-stream") && st) {
      const s = document.createElement("ha-camera-stream");
      s.hass = this._h; s.stateObj = st; s.muted = true; s.controls = false; s.allowExoPlayer = true;
      miejsce.appendChild(s); this._str = s;
    } else {
      const img = document.createElement("img"); miejsce.appendChild(img);
      const odsw = () => { const s = this._h.states[this.c.entity]; if (s?.attributes.entity_picture) img.src = s.attributes.entity_picture + "&t=" + Date.now(); };
      odsw(); this._odsw = setInterval(odsw, 2000);
    }
  }

  _zdarzenia() {
    const r = this._root;
    // pokaż przyciski po dotknięciu, chowaj po 5 s
    this._box.addEventListener("pointerdown", () => this._pokaz());
    r.querySelectorAll("[data-k]").forEach((b) => {
      let trzymaj = null;
      const start = (ev) => {
        ev.preventDefault(); ev.stopPropagation(); this._pokaz(); b.classList.add("wcisniety");
        this._obroc(b.dataset.k);
        trzymaj = setInterval(() => this._obroc(b.dataset.k), this.c.krok * 1000 + 150);
      };
      const stop = () => { b.classList.remove("wcisniety"); if (trzymaj) { clearInterval(trzymaj); trzymaj = null; } };
      b.addEventListener("pointerdown", start);
      ["pointerup", "pointerleave", "pointercancel"].forEach((e) => b.addEventListener(e, stop));
    });
    r.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", (ev) => {
      ev.stopPropagation(); this._pokaz();
      const a = b.dataset.a;
      if (a === "wstecz") { this._pelny(false); history.pushState(null, "", this.c.back); window.dispatchEvent(new CustomEvent("location-changed")); }
      else if (a === "prywat") this._h.callService("switch", "toggle", { entity_id: this.c.privacy });
      else if (a === "srodek") this._h.callService("kamera_ptz", "wroc", { entity_id: this.c.entity });
      else if (a === "dzwiek") this._dzwiek(!this._glos);
      else if (a === "mow") this._mowaPanel(!this._mowaOn);
      else if (a === "pelny") { this._reczny = !this._box.classList.contains("pelny"); this._pelny(this._reczny); }
    }));
  }

  _filmy(n = this._str, w = []) {
    if (!n) return w;
    if (n.tagName === "VIDEO") w.push(n);
    if (n.shadowRoot) this._filmy(n.shadowRoot, w);
    for (const c of n.children || []) this._filmy(c, w);
    return w;
  }
  _dzwiek(tak) {
    this._glos = tak;
    if (this._str) this._str.muted = !tak;
    const ustaw = () => this._filmy().forEach((v) => { v.muted = !tak; if (tak) { v.volume = 1; v.play?.().catch(() => {}); } });
    ustaw(); clearInterval(this._dzw); let n = 0;
    this._dzw = setInterval(() => { ustaw(); if (++n > 10) clearInterval(this._dzw); }, 500);
    const b = this._root.querySelector(".dzwiek"); b?.classList.toggle("on", tak);
    b?.querySelector("ha-icon")?.setAttribute("icon", tak ? "mdi:volume-high" : "mdi:volume-off");
  }

  _mowaPanel(tak) {
    this._mowaOn = tak;
    const p = this._root.querySelector(".mowa"); p.classList.toggle("on", tak);
    this._root.querySelector(".mowb")?.classList.toggle("on", tak);
    if (!this._mowaGotowa) {
      this._mowaGotowa = true;
      const inp = p.querySelector(".tekst"), info = p.querySelector(".info"), nagr = p.querySelector(".nagraj");
      const g = this._h.states[this.c.glosnik]?.attributes?.friendly_name || this.c.glosnik;
      const pisz = (s) => { info.textContent = s; };
      pisz(`Głośnik: ${g}`);
      p.addEventListener("pointerdown", (e) => e.stopPropagation());
      const powiedz = () => {
        const m = inp.value.trim(); if (!m) return;
        const tts = this.c.tts || Object.keys(this._h.states).find((e) => e.startsWith("tts."));
        if (!tts) { pisz("✘ Brak silnika TTS – dodaj np. Google Translate TTS albo ustaw tts: w karcie"); return; }
        const dane = { entity_id: tts, media_player_entity_id: this.c.glosnik, message: m,
          language: this.c.jezyk || this._h.locale?.language || this._h.language };
        if (this.c.glos) dane.options = { voice: this.c.glos };
        this._h.callService("tts", "speak", dane)
          .then(() => pisz(`✔ Powiedziane: „${m}”`)).catch((e) => pisz(`✘ ${e.message || e}`));
        inp.value = "";
      };
      p.querySelector(".powiedz").addEventListener("click", powiedz);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") powiedz(); });
      const mozna = window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder;
      if (!mozna) { nagr.style.display = "none"; pisz(`Głośnik: ${g} · wpisz tekst albo dyktuj klawiaturą 🎤`); }
      let rec = null, kawalki = [], start = 0;
      nagr.addEventListener("pointerdown", async (e) => {
        e.preventDefault();
        try {
          this._mikro = this._mikro || await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
          kawalki = []; rec = new MediaRecorder(this._mikro); start = Date.now();
          rec.ondataavailable = (ev) => ev.data.size && kawalki.push(ev.data);
          rec.onstop = async () => {
            nagr.classList.remove("rec"); nagr.textContent = "🎤 Przytrzymaj i mów";
            if (Date.now() - start < 600) { pisz("Za krótko – przytrzymaj dłużej"); return; }
            pisz("Wysyłam…");
            try {
              const r = await this._h.fetchWithAuth(`/api/kamera_ptz/mow?glosnik=${encodeURIComponent(this.c.glosnik)}`,
                { method: "POST", body: new Blob(kawalki, { type: rec.mimeType || "audio/webm" }) });
              pisz(r.ok ? `✔ Leci z głośnika (${g})` : `✘ Błąd ${r.status}`);
            } catch (err) { pisz(`✘ ${err.message || err}`); }
          };
          rec.start(); nagr.classList.add("rec"); nagr.textContent = "● Nagrywam… puść, żeby wysłać";
        } catch (err) { pisz(`✘ Brak dostępu do mikrofonu: ${err.message || err}`); }
      });
      const koniec = () => { if (rec && rec.state === "recording") rec.stop(); };
      ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => nagr.addEventListener(ev, koniec));
    }
    if (tak) this._pokaz();
  }

  _obroc(k) {
    if (this._wtoku) return; this._wtoku = true;
    Promise.resolve(this._h.callService("kamera_ptz", "obroc", { entity_id: this.c.entity, kierunek: k, czas: this.c.krok }))
      .catch(() => {}).finally(() => { this._wtoku = false; });
  }
  _pokaz() {
    this._warstwa?.classList.remove("ukryta"); clearTimeout(this._chowaj);
    this._chowaj = setTimeout(() => { if (!this._mowaOn) this._warstwa?.classList.add("ukryta"); }, 5000);
  }
  _uklad() {
    if (!this._box) return;
    const poziomo = this._mq?.matches;
    if (this.c.auto_pelny && poziomo) this._pelny(true);
    else if (!this._reczny) this._pelny(false);
  }
  _pelny(tak) {
    if (!this._box) return;
    this._box.classList.toggle("pelny", tak);
    const ik = this._root.querySelector(".pelnyb ha-icon"); if (ik) ik.setAttribute("icon", tak ? "mdi:fullscreen-exit" : "mdi:fullscreen");
    if (!tak) this._reczny = false;
    document.documentElement.style.overflow = tak ? "hidden" : "";
    this._czas();
  }
  _stan() {
    if (!this._root || !this.c.privacy) return;
    const on = this._h.states[this.c.privacy]?.state === "on";
    this._root.querySelector(".prywatnosc")?.classList.toggle("on", on);
    const b = this._root.querySelector(".prywat ha-icon"); if (b) b.setAttribute("icon", on ? "mdi:eye" : "mdi:eye-off");
  }
  _czas() {
    const t = this._root?.querySelector(".live .t"); if (!t) return;
    const d = new Date(); const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    t.textContent = this._box?.classList.contains("pelny") ? `NA ŻYWO · ${this.c.nazwa} · ${hm}` : `LIVE ${hm}`;
  }
}
if (!customElements.get("kamera-ptz-card")) {
  customElements.define("kamera-ptz-card", KameraPtzCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "kamera-ptz-card", name: "Kamera PTZ", preview: false,
    description: "Podgląd na żywo, obrót kamery Tuya strzałkami, mówienie przez głośnik i pełny ekran po obróceniu telefonu." });
}
