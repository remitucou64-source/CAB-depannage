/* ==========================================================================
   SARL CAB Dépannage — Éditeur visuel en direct ("cliquer pour modifier")
   Chargé uniquement lorsqu'un administrateur authentifié visite /?edit=1
   ========================================================================== */

(function () {
  "use strict";

  const helpers = window.CAB_CMS_HELPERS;
  const initial = structuredCloneSafe(window.CAB_CMS_CONTENT || {
    version: 0,
    texts: {},
    styles: {},
    flags: { showOffer: true },
    media: {},
  });

  let state = structuredCloneSafe(initial);
  let dirty = false;
  let activeEl = null;
  let activeKey = null;

  function structuredCloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj || {}));
  }

  document.body.classList.add("cms-editing");
  helpers.applyContent(state, true);

  // Toast
  const toast = document.createElement("div");
  toast.className = "cms-toast";
  toast.setAttribute("role", "status");
  document.body.appendChild(toast);
  let toastTimer;
  function showToast(msg, isError) {
    toast.textContent = msg;
    toast.classList.toggle("is-error", Boolean(isError));
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3000);
  }

  // Barre principale flottante en bas
  const dock = document.createElement("div");
  dock.className = "cms-dock";
  dock.innerHTML = `
    <span class="cms-dock__status"><span class="cms-dot"></span><span id="cms-status-text">Mode édition — cliquez sur un texte ou une photo</span></span>
    <button type="button" class="cms-dock__btn cms-dock__btn--save" id="cms-save-btn">Enregistrer</button>
    <button type="button" class="cms-dock__btn" id="cms-options-btn">Options</button>
    <button type="button" class="cms-dock__btn" id="cms-exit-btn">Voir le site</button>
  `;
  document.body.appendChild(dock);

  const statusText = dock.querySelector("#cms-status-text");
  const saveBtn = dock.querySelector("#cms-save-btn");

  function setDirty(value) {
    dirty = value;
    dock.classList.toggle("is-dirty", dirty);
    statusText.textContent = dirty
      ? "Modifications non enregistrées"
      : "À jour — cliquez sur un texte ou une photo";
  }

  // Mini-barre de mise en forme ("écritures")
  const fmtBar = document.createElement("div");
  fmtBar.className = "cms-format-bar";
  fmtBar.innerHTML = `
    <select id="cms-font-select" title="Police d'écriture" aria-label="Police d'écriture">
      <option value="">Police par défaut</option>
      <option value="fraunces">Élégante (Fraunces)</option>
      <option value="jakarta">Moderne (Jakarta)</option>
      <option value="georgia">Classique (Georgia)</option>
    </select>
    <button type="button" class="cms-fmt-btn" id="cms-size-down" title="Réduire la taille">A−</button>
    <button type="button" class="cms-fmt-btn" id="cms-size-up" title="Agrandir la taille">A+</button>
    <span class="cms-fmt-sep"></span>
    <button type="button" class="cms-fmt-btn" id="cms-bold-btn" title="Gras"><strong>B</strong></button>
    <button type="button" class="cms-fmt-btn" id="cms-italic-btn" title="Italique"><em>I</em></button>
    <span class="cms-fmt-sep"></span>
    <button type="button" class="cms-swatch" data-color="#162334" style="background:#162334" title="Ardoise"></button>
    <button type="button" class="cms-swatch" data-color="#485464" style="background:#485464" title="Gris doux"></button>
    <button type="button" class="cms-swatch" data-color="#c85a26" style="background:#c85a26" title="Terre cuite"></button>
    <button type="button" class="cms-swatch" data-color="#486e4e" style="background:#486e4e" title="Vert sauge"></button>
    <button type="button" class="cms-swatch" data-color="#ffffff" style="background:#ffffff" title="Blanc"></button>
    <input type="color" class="cms-color-input" id="cms-color-picker" title="Autre couleur" value="#162334">
    <button type="button" class="cms-fmt-btn" id="cms-style-reset" title="Réinitialiser le style">↺</button>
  `;
  document.body.appendChild(fmtBar);

  const fontSelect = fmtBar.querySelector("#cms-font-select");
  const boldBtn = fmtBar.querySelector("#cms-bold-btn");
  const italicBtn = fmtBar.querySelector("#cms-italic-btn");
  const colorPicker = fmtBar.querySelector("#cms-color-picker");

  function syncFmtBar() {
    if (!activeKey) return;
    const s = state.styles[activeKey] || {};
    fontSelect.value = s.font || "";
    boldBtn.classList.toggle("is-on", s.bold === true);
    italicBtn.classList.toggle("is-on", s.italic === true);
    if (s.color) colorPicker.value = s.color;
  }

  function positionFmtBar(el) {
    const rect = el.getBoundingClientRect();
    fmtBar.classList.add("is-open");
    const barW = fmtBar.offsetWidth || 420;
    const barH = fmtBar.offsetHeight || 42;
    let top = rect.top - barH - 12;
    if (top < 84) top = Math.min(window.innerHeight - barH - 96, rect.bottom + 12);
    let left = rect.left + rect.width / 2 - barW / 2;
    left = Math.max(10, Math.min(window.innerWidth - barW - 10, left));
    fmtBar.style.top = `${Math.max(12, top)}px`;
    fmtBar.style.left = `${left}px`;
  }

  function updateActiveStyle(patch) {
    if (!activeKey || !activeEl) return;
    const next = { ...(state.styles[activeKey] || {}), ...patch };
    Object.keys(next).forEach((k) => {
      if (next[k] === undefined || next[k] === "" || next[k] === null) delete next[k];
    });
    if (Object.keys(next).length === 0) delete state.styles[activeKey];
    else state.styles[activeKey] = next;
    helpers.applyStyle(activeEl, state.styles[activeKey]);
    syncFmtBar();
    setDirty(true);
  }

  fmtBar.addEventListener("mousedown", (e) => {
    // Évite de perdre le focus sur le texte en cliquant sur la barre
    if (e.target.tagName !== "SELECT" && e.target.tagName !== "INPUT") {
      e.preventDefault();
    }
  });

  fontSelect.addEventListener("change", () => {
    updateActiveStyle({ font: fontSelect.value || undefined });
  });

  fmtBar.querySelector("#cms-size-up").addEventListener("click", () => {
    const cur = (state.styles[activeKey] || {}).size || 1;
    const next = Math.min(1.55, Math.round((cur + 0.08) * 100) / 100);
    updateActiveStyle({ size: next });
  });

  fmtBar.querySelector("#cms-size-down").addEventListener("click", () => {
    const cur = (state.styles[activeKey] || {}).size || 1;
    const next = Math.max(0.8, Math.round((cur - 0.08) * 100) / 100);
    updateActiveStyle({ size: next });
  });

  boldBtn.addEventListener("click", () => {
    const cur = (state.styles[activeKey] || {}).bold;
    updateActiveStyle({ bold: cur === true ? false : true });
  });

  italicBtn.addEventListener("click", () => {
    const cur = (state.styles[activeKey] || {}).italic;
    updateActiveStyle({ italic: cur === true ? false : true });
  });

  fmtBar.querySelectorAll(".cms-swatch").forEach((sw) => {
    sw.addEventListener("click", () => {
      updateActiveStyle({ color: sw.getAttribute("data-color") });
    });
  });

  colorPicker.addEventListener("input", () => {
    updateActiveStyle({ color: colorPicker.value });
  });

  fmtBar.querySelector("#cms-style-reset").addEventListener("click", () => {
    if (!activeKey || !activeEl) return;
    delete state.styles[activeKey];
    helpers.applyStyle(activeEl, null);
    syncFmtBar();
    setDirty(true);
  });

  // Lecture propre du texte édité (préserve les sauts de ligne, sans HTML)
  function readElementText(el) {
    return (el.innerText || "").replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  // Rendre chaque élément [data-cms] cliquable et éditable
  document.querySelectorAll("[data-cms]").forEach((el) => {
    el.setAttribute("contenteditable", "true");
    el.setAttribute("spellcheck", "true");
    el.setAttribute("title", "Cliquer pour modifier ce texte");

    // Empêcher les liens/boutons de naviguer pendant qu'on édite leur texte
    el.addEventListener("click", (e) => {
      const link = el.closest("a, button");
      if (link && !link.classList.contains("tarif-tab")) {
        e.preventDefault();
        e.stopPropagation();
      }
      activeEl = el;
      activeKey = el.getAttribute("data-cms");
      document.querySelectorAll("[data-cms].is-cms-active").forEach((x) => x.classList.remove("is-cms-active"));
      el.classList.add("is-cms-active");
      syncFmtBar();
      positionFmtBar(el);
    });

    // Collage en texte brut uniquement (empêche le HTML sale / dangereux)
    el.addEventListener("paste", (e) => {
      e.preventDefault();
      const plain = (e.clipboardData || window.clipboardData).getData("text/plain");
      document.execCommand("insertText", false, plain);
    });

    el.addEventListener("input", () => {
      const key = el.getAttribute("data-cms");
      state.texts[key] = readElementText(el);
      helpers.syncMirroredValues(state);
      setDirty(true);
    });
  });

  // Empêcher la navigation accidentelle des liens englobant un texte éditable
  document.addEventListener("click", (e) => {
    const insideEditable = e.target.closest("[data-cms]");
    const insideBar = e.target.closest(".cms-format-bar, .cms-dock, .cms-modal-backdrop, .cms-img-btn, .cms-img-reset");
    if (insideEditable || insideBar) return;
    activeEl = null;
    activeKey = null;
    fmtBar.classList.remove("is-open");
    document.querySelectorAll("[data-cms].is-cms-active").forEach((x) => x.classList.remove("is-cms-active"));
  });

  window.addEventListener("scroll", () => {
    if (activeEl && fmtBar.classList.contains("is-open")) {
      positionFmtBar(activeEl);
    }
  }, { passive: true });

  // Remplacement de photos (redimensionnement + compression client automatique)
  const fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*";
  fileInput.style.display = "none";
  document.body.appendChild(fileInput);
  let targetImgKey = null;

  async function compressImage(file) {
    const bitmap = await createImageBitmap(file);
    const maxW = 1600;
    const scale = Math.min(1, maxW / bitmap.width);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Compression impossible"))),
        "image/jpeg",
        0.82
      );
    });
  }

  function refreshPhotoResetButtons() {
    document.querySelectorAll("[data-cms-img-wrap]").forEach((wrap) => {
      const key = wrap.getAttribute("data-cms-img-wrap");
      let resetBtn = wrap.querySelector(".cms-img-reset");
      const hasCustom = Boolean(state.media && state.media[key]);
      if (hasCustom && !resetBtn) {
        resetBtn = document.createElement("button");
        resetBtn.type = "button";
        resetBtn.className = "cms-img-reset";
        resetBtn.textContent = "Photo d'origine";
        resetBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          try {
            const res = await fetch(`/api/media/${key}`, { method: "DELETE", credentials: "same-origin" });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Erreur");
            state.media = data.content.media || {};
            helpers.applyContent(state, true);
            refreshPhotoResetButtons();
            showToast("Photo d'origine rétablie");
          } catch (err) {
            showToast(err.message || "Erreur de suppression", true);
          }
        });
        wrap.appendChild(resetBtn);
      } else if (!hasCustom && resetBtn) {
        resetBtn.remove();
      }
    });
  }

  document.querySelectorAll("[data-cms-img-wrap]").forEach((wrap) => {
    const key = wrap.getAttribute("data-cms-img-wrap");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cms-img-btn";
    btn.textContent = "Changer la photo";
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      targetImgKey = key;
      fileInput.value = "";
      fileInput.click();
    });
    wrap.appendChild(btn);
  });
  refreshPhotoResetButtons();

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file || !targetImgKey) return;
    showToast("Envoi de la photo en cours…");
    try {
      const blob = await compressImage(file);
      const res = await fetch(`/api/media/${targetImgKey}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "image/jpeg" },
        body: blob,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Échec de l'envoi");
      state.media = { ...(state.media || {}), [targetImgKey]: data.url };
      helpers.applyContent(state, true);
      refreshPhotoResetButtons();
      showToast("Photo mise à jour en ligne !");
    } catch (err) {
      showToast(err.message || "Impossible d'envoyer la photo", true);
    }
  });

  // Sauvegarde
  saveBtn.addEventListener("click", async () => {
    saveBtn.disabled = true;
    saveBtn.textContent = "Enregistrement…";
    try {
      const res = await fetch("/api/content", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(state),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur lors de l'enregistrement");
      state = data;
      helpers.applyContent(state, true);
      setDirty(false);
      showToast("Modifications enregistrées et en ligne !");
    } catch (err) {
      showToast(err.message || "Erreur d'enregistrement", true);
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Enregistrer";
    }
  });

  // Modal Options
  const backdrop = document.createElement("div");
  backdrop.className = "cms-modal-backdrop";
  backdrop.innerHTML = `
    <div class="cms-modal" role="dialog" aria-modal="true" aria-label="Options d'administration">
      <button type="button" class="cms-modal-close" id="cms-modal-close" aria-label="Fermer">×</button>
      <h3>Options du site</h3>
      <p style="font-size:0.86rem;color:#687382;">Connecté en tant que <strong></strong></p>

      <div class="cms-modal-section">
        <div class="cms-switch-row">
          <div>
            <strong>Action du moment</strong>
            <div style="font-size:0.82rem;color:#687382;">Afficher la bannière de l'offre clim aux visiteurs</div>
          </div>
          <input type="checkbox" id="cms-toggle-offer" style="width:20px;height:20px;accent-color:#c85a26;cursor:pointer;">
        </div>
      </div>

      <div class="cms-modal-section">
        <strong style="display:block;margin-bottom:0.65rem;">Changer mes identifiants</strong>
        <form id="cms-pass-form">
          <label for="cms-new-user">Identifiant</label>
          <input id="cms-new-user" type="text" required minlength="3">
          <label for="cms-cur-pass">Mot de passe actuel</label>
          <input id="cms-cur-pass" type="password" required autocomplete="current-password">
          <label for="cms-new-pass">Nouveau mot de passe (8 caractères min.)</label>
          <input id="cms-new-pass" type="password" required minlength="8" autocomplete="new-password">
          <button type="submit" class="btn btn--primary btn--sm" style="width:100%;">Mettre à jour</button>
        </form>
      </div>

      <div class="cms-modal-section" style="display:flex;flex-direction:column;gap:0.65rem;">
        <button type="button" class="cms-danger-btn" id="cms-reset-all">Rétablir tout le site d'origine</button>
        <button type="button" class="btn btn--ghost btn--sm" id="cms-logout-btn" style="width:100%;">Se déconnecter</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  const modalUserLabel = backdrop.querySelector("p strong");
  const newUserInput = backdrop.querySelector("#cms-new-user");
  const offerCheckbox = backdrop.querySelector("#cms-toggle-offer");

  modalUserLabel.textContent = window.CAB_CMS_USER || "";
  newUserInput.value = window.CAB_CMS_USER || "";
  offerCheckbox.checked = (state.flags?.showOffer) !== false;

  dock.querySelector("#cms-options-btn").addEventListener("click", () => {
    offerCheckbox.checked = (state.flags?.showOffer) !== false;
    backdrop.classList.add("is-open");
  });

  backdrop.querySelector("#cms-modal-close").addEventListener("click", () => {
    backdrop.classList.remove("is-open");
  });
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) backdrop.classList.remove("is-open");
  });

  offerCheckbox.addEventListener("change", () => {
    state.flags = { ...(state.flags || {}), showOffer: offerCheckbox.checked };
    helpers.applyContent(state, true);
    setDirty(true);
    showToast(offerCheckbox.checked ? "Offre visible (pensez à Enregistrer)" : "Offre masquée (pensez à Enregistrer)");
  });

  backdrop.querySelector("#cms-pass-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const newUsername = newUserInput.value.trim();
    const currentPassword = backdrop.querySelector("#cms-cur-pass").value;
    const newPassword = backdrop.querySelector("#cms-new-pass").value;
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newUsername, currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur");
      window.CAB_CMS_USER = data.username;
      modalUserLabel.textContent = data.username;
      backdrop.querySelector("#cms-cur-pass").value = "";
      backdrop.querySelector("#cms-new-pass").value = "";
      showToast("Identifiants mis à jour !");
    } catch (err) {
      showToast(err.message || "Erreur de mise à jour", true);
    }
  });

  backdrop.querySelector("#cms-reset-all").addEventListener("click", async () => {
    if (!window.confirm("Rétablir tous les textes, styles et photos d'origine ? Cette action est définitive.")) return;
    try {
      const res = await fetch("/api/content", { method: "DELETE", credentials: "same-origin" });
      if (!res.ok) throw new Error("Erreur lors de la réinitialisation");
      dirty = false;
      window.location.reload();
    } catch (err) {
      showToast(err.message || "Erreur", true);
    }
  });

  backdrop.querySelector("#cms-logout-btn").addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    dirty = false;
    window.location.href = "/";
  });

  dock.querySelector("#cms-exit-btn").addEventListener("click", () => {
    if (dirty && !window.confirm("Vous avez des modifications non enregistrées. Quitter quand même ?")) return;
    dirty = false;
    window.location.href = "/";
  });

  window.addEventListener("beforeunload", (e) => {
    if (!dirty) return;
    e.preventDefault();
    e.returnValue = "";
  });
})();
