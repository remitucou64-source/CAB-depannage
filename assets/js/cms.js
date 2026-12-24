/* ==========================================================================
   SARL CAB Dépannage — Chargeur léger des modifications en direct (/api/content)
   Sûr (sans innerHTML brut), fonctionne aussi sur un aperçu statique local.
   ========================================================================== */

(function () {
  "use strict";

  const FONT_MAP = {
    inter: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fraunces: '"Fraunces", Georgia, "Times New Roman", serif',
    jakarta: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    georgia: 'Georgia, "Times New Roman", serif',
  };

  function setMultilineText(el, text) {
    el.textContent = "";
    const lines = String(text).split("\n");
    lines.forEach((line, idx) => {
      el.appendChild(document.createTextNode(line));
      if (idx < lines.length - 1) el.appendChild(document.createElement("br"));
    });
  }

  function applyStyle(el, styleObj) {
    el.style.fontFamily = "";
    el.style.fontSize = "";
    el.style.fontWeight = "";
    el.style.fontStyle = "";
    el.style.color = "";

    if (!styleObj || typeof styleObj !== "object") return;
    if (styleObj.font && FONT_MAP[styleObj.font]) {
      el.style.fontFamily = FONT_MAP[styleObj.font];
    }
    if (typeof styleObj.size === "number" && styleObj.size >= 0.75 && styleObj.size <= 1.6) {
      if (Math.abs(styleObj.size - 1) > 0.01) {
        el.style.fontSize = `${Math.round(styleObj.size * 100)}%`;
      }
    }
    if (styleObj.bold === true) el.style.fontWeight = "700";
    else if (styleObj.bold === false) el.style.fontWeight = "400";
    if (styleObj.italic === true) el.style.fontStyle = "italic";
    else if (styleObj.italic === false) el.style.fontStyle = "normal";
    if (typeof styleObj.color === "string" && /^#[0-9a-fA-F]{6}$/.test(styleObj.color)) {
      el.style.color = styleObj.color;
    }
  }

  function normalizePhoneHref(raw) {
    const digits = String(raw || "").replace(/[^\d+]/g, "");
    if (!digits) return "";
    if (digits.startsWith("+")) return `tel:${digits}`;
    if (digits.startsWith("0") && digits.length === 10) return `tel:+33${digits.slice(1)}`;
    return `tel:${digits}`;
  }

  function syncMirroredValues(content) {
    const texts = (content && content.texts) || {};
    const phone1 = texts["contact.phone1"] || document.querySelector('[data-cms="contact.phone1"]')?.textContent?.trim();
    const phone2 = texts["contact.phone2"] || document.querySelector('[data-cms="contact.phone2"]')?.textContent?.trim();
    const email = texts["contact.email"] || document.querySelector('[data-cms="contact.email"]')?.textContent?.trim();
    const address = texts["contact.address"] || document.querySelector('[data-cms="contact.address"]')?.textContent?.trim();
    const brandName = texts["brand.name"] || document.querySelector('[data-cms="brand.name"]')?.textContent?.trim();

    if (phone1) {
      document.querySelectorAll('[data-cms-sync="phone1"]').forEach((el) => {
        if (!el.hasAttribute("data-cms")) el.textContent = phone1;
      });
      const href = normalizePhoneHref(phone1);
      if (href) {
        document.querySelectorAll('[data-cms-tel-link="phone1"]').forEach((a) => a.setAttribute("href", href));
      }
    }
    if (phone2) {
      document.querySelectorAll('[data-cms-sync="phone2"]').forEach((el) => {
        if (!el.hasAttribute("data-cms")) el.textContent = phone2;
      });
      const href = normalizePhoneHref(phone2);
      if (href) {
        document.querySelectorAll('[data-cms-tel-link="phone2"]').forEach((a) => a.setAttribute("href", href));
      }
    }
    if (email) {
      document.querySelectorAll('[data-cms-sync="email"]').forEach((el) => {
        if (!el.hasAttribute("data-cms")) el.textContent = email;
      });
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        document.querySelectorAll('[data-cms-mail-link="email"]').forEach((a) => {
          if (a.id !== "form-mailto-link") a.setAttribute("href", `mailto:${email}`);
        });
        window.CAB_CONTACT_EMAIL = email;
      }
    }
    if (address) {
      document.querySelectorAll('[data-cms-sync="address"]').forEach((el) => {
        if (!el.hasAttribute("data-cms")) el.textContent = address;
      });
    }
    if (brandName) {
      document.querySelectorAll('[data-cms-sync="brand.name"]').forEach((el) => {
        if (!el.hasAttribute("data-cms")) el.textContent = brandName;
      });
    }
  }

  function applyContent(content, isEditing) {
    if (!content || typeof content !== "object") return;
    const texts = content.texts || {};
    const styles = content.styles || {};
    const flags = content.flags || { showOffer: true };
    const media = content.media || {};

    document.querySelectorAll("[data-cms]").forEach((el) => {
      const key = el.getAttribute("data-cms");
      if (Object.prototype.hasOwnProperty.call(texts, key) && typeof texts[key] === "string") {
        setMultilineText(el, texts[key]);
      }
      applyStyle(el, styles[key]);
    });

    const showOffer = flags.showOffer !== false;
    document.querySelectorAll("[data-offer-section], [data-offer-item]").forEach((el) => {
      if (isEditing && el.hasAttribute("data-offer-section")) {
        el.hidden = false;
        el.classList.toggle("cms-offer-hidden", !showOffer);
      } else {
        el.hidden = !showOffer;
        el.classList.remove("cms-offer-hidden");
      }
    });

    document.querySelectorAll("[data-cms-img]").forEach((img) => {
      const key = img.getAttribute("data-cms-img");
      if (!img.dataset.defaultSrc) img.dataset.defaultSrc = img.getAttribute("src") || "";
      if (media[key] && typeof media[key] === "string" && media[key].startsWith(`/api/media/${key}`)) {
        img.setAttribute("src", media[key]);
      } else if (img.dataset.defaultSrc) {
        img.setAttribute("src", img.dataset.defaultSrc);
      }
    });

    syncMirroredValues(content);
  }

  window.CAB_CMS_HELPERS = {
    applyContent,
    applyStyle,
    syncMirroredValues,
    FONT_MAP,
  };

  async function init() {
    let content = { version: 0, texts: {}, styles: {}, flags: { showOffer: true }, media: {} };
    try {
      const res = await fetch("/api/content", { cache: "no-store" });
      if (res.ok && (res.headers.get("Content-Type") || "").includes("application/json")) {
        content = await res.json();
      }
    } catch {
      // Aperçu statique local sans API — le HTML par défaut reste intact
    }

    const params = new URLSearchParams(window.location.search);
    const wantsEdit = params.get("edit") === "1";

    applyContent(content, false);
    window.CAB_CMS_CONTENT = content;

    // Comptage de visite anonyme (1 fois par session, sans cookie ni IP)
    if (!wantsEdit && !["localhost", "127.0.0.1"].includes(window.location.hostname)) {
      try {
        if (!sessionStorage.getItem("cab_visit_logged")) {
          sessionStorage.setItem("cab_visit_logged", "1");
          fetch("/api/visit", { method: "POST", keepalive: true }).catch(() => {});
        }
      } catch {}
    }

    if (!wantsEdit) return;

    try {
      const meRes = await fetch("/api/auth/me", { cache: "no-store", credentials: "same-origin" });
      if (!meRes.ok) {
        window.location.replace("/admin/");
        return;
      }
      const me = await meRes.json();
      if (!me || !me.authenticated) {
        window.location.replace("/admin/");
        return;
      }
      window.CAB_CMS_USER = me.username || "";

      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "assets/css/editor.css?v=2";
      document.head.appendChild(css);

      const script = document.createElement("script");
      script.src = "assets/js/editor.js?v=2";
      script.defer = true;
      document.head.appendChild(script);
    } catch {
      window.location.replace("/admin/");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
