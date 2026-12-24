/* ==========================================================================
   SARL CAB Dépannage — Interactions légères (vanilla JS, sans dépendance)
   ========================================================================== */

(function () {
  "use strict";

  // 1. Ombre / bordure discrète sur l'en-tête au défilement
  const header = document.querySelector(".site-header");
  if (header) {
    const onScroll = () => {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  // 2. Menu mobile accessible
  const navToggle = document.querySelector(".nav-toggle");
  const drawer = document.querySelector(".mobile-drawer");
  if (navToggle && drawer) {
    const iconOpen = navToggle.querySelector("[data-icon='menu']");
    const iconClose = navToggle.querySelector("[data-icon='close']");

    const setMenu = (open) => {
      drawer.classList.toggle("is-open", open);
      navToggle.setAttribute("aria-expanded", String(open));
      navToggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
      document.body.style.overflow = open ? "hidden" : "";
      if (iconOpen && iconClose) {
        iconOpen.style.display = open ? "none" : "block";
        iconClose.style.display = open ? "block" : "none";
      }
    };

    navToggle.addEventListener("click", () => {
      setMenu(!drawer.classList.contains("is-open"));
    });

    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setMenu(false));
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && drawer.classList.contains("is-open")) {
        setMenu(false);
        navToggle.focus();
      }
    });
  }

  // 3. Onglets Tarifs accessibles (clavier & souris)
  const tabList = document.querySelector(".tarifs-tabs");
  if (tabList) {
    const tabs = Array.from(tabList.querySelectorAll("[role='tab']"));
    const panels = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));

    const activate = (index) => {
      tabs.forEach((tab, i) => {
        const active = i === index;
        tab.setAttribute("aria-selected", String(active));
        tab.tabIndex = active ? 0 : -1;
        if (panels[i]) panels[i].classList.toggle("is-active", active);
      });
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activate(index));
      tab.addEventListener("keydown", (event) => {
        let next = index;
        if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
        else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = tabs.length - 1;
        else return;
        event.preventDefault();
        activate(next);
        tabs[next].focus();
      });
    });
  }

  // 4. Pré-remplissage du sujet depuis les boutons CTA (offre, entretien, devis)
  const topicSelect = document.getElementById("subject");
  document.querySelectorAll("[data-select-subject]").forEach((el) => {
    el.addEventListener("click", () => {
      const value = el.getAttribute("data-select-subject");
      if (topicSelect && value) {
        topicSelect.value = value;
      }
    });
  });

  // 5. Formulaire de contact statique (validation + mailto + copie 1 clic)
  const form = document.getElementById("contact-form");
  if (form) {
    const errorBox = document.getElementById("form-error");
    const successBox = document.getElementById("form-success");
    const mailtoBtn = document.getElementById("form-mailto-link");
    const copyBtn = document.getElementById("form-copy-btn");
    let lastSummary = "";

    const showError = (msg) => {
      if (!errorBox) return;
      errorBox.textContent = msg;
      errorBox.classList.add("is-visible");
      if (successBox) successBox.classList.remove("is-visible");
    };

    form.addEventListener("submit", (event) => {
      event.preventDefault();

      const name = (form.name.value || "").trim();
      const phone = (form.phone.value || "").trim();
      const email = (form.email.value || "").trim();
      const subject = (form.subject.value || "Demande d'information").trim();
      const message = (form.message.value || "").trim();
      const consent = form.consent.checked;

      if (!name || !phone || !email) {
        showError("Merci de renseigner votre nom, votre numéro de téléphone et votre adresse e-mail.");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError("L'adresse e-mail saisie ne semble pas valide.");
        return;
      }
      if (!consent) {
        showError("Merci d'accepter l'utilisation de vos données pour traiter votre demande.");
        return;
      }

      if (errorBox) errorBox.classList.remove("is-visible");

      const mailSubject = `[Site CAB] ${subject} — ${name}`;
      lastSummary = [
        `Objet : ${subject}`,
        `Nom et prénom : ${name}`,
        `Téléphone : ${phone}`,
        `E-mail : ${email}`,
        "",
        "Message :",
        message || "(Aucun détail complémentaire précisé)"
      ].join("\n");

      const targetEmail = window.CAB_CONTACT_EMAIL || "cabdepannage@orange.fr";
      const mailtoUrl = `mailto:${targetEmail}?subject=${encodeURIComponent(mailSubject)}&body=${encodeURIComponent(lastSummary)}`;

      if (mailtoBtn) mailtoBtn.setAttribute("href", mailtoUrl);
      if (successBox) successBox.classList.add("is-visible");

      // Ouverture du client e-mail par défaut
      window.location.href = mailtoUrl;
    });

    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        if (!lastSummary) return;
        try {
          await navigator.clipboard.writeText(lastSummary);
          const original = copyBtn.textContent;
          copyBtn.textContent = "Demande copiée ✓";
          setTimeout(() => {
            copyBtn.textContent = original;
          }, 2400);
        } catch {
          copyBtn.textContent = "Copie indisponible";
        }
      });
    }
  }

  // 6. Révélation progressive au défilement + lien actif dans la nav
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const reveals = Array.from(document.querySelectorAll(".reveal"));

  const revealIfNearViewport = () => {
    const vh = window.innerHeight || document.documentElement.clientHeight;
    reveals.forEach((el) => {
      if (el.classList.contains("is-visible")) return;
      const rect = el.getBoundingClientRect();
      if (rect.top < vh * 1.05 && rect.bottom > -40) {
        el.classList.add("is-visible");
      }
    });
  };

  if (!prefersReduced && "IntersectionObserver" in window) {
    const revealObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: "0px 0px 40px 0px" }
    );
    reveals.forEach((el) => revealObs.observe(el));
    window.addEventListener("scroll", revealIfNearViewport, { passive: true });
    window.addEventListener("hashchange", () => setTimeout(revealIfNearViewport, 120));
    revealIfNearViewport();
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  // Mise en évidence discrète de la section active
  const navLinks = Array.from(document.querySelectorAll(".site-nav a[href^='#']"));
  if (navLinks.length && "IntersectionObserver" in window) {
    const sectionMap = navLinks
      .map((link) => ({ link, section: document.querySelector(link.getAttribute("href")) }))
      .filter((item) => item.section);

    const activeObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            navLinks.forEach((l) => l.classList.remove("is-active"));
            const match = sectionMap.find((s) => s.section === entry.target);
            if (match) match.link.classList.add("is-active");
          }
        });
      },
      { rootMargin: "-38% 0px -54% 0px", threshold: 0 }
    );

    sectionMap.forEach((item) => activeObs.observe(item.section));
  }

  // 7. Carte interactive Leaflet (Aureilhan : 43.2354141, 0.1040275)
  const CAB_COORDS = [43.2354141, 0.1040275];
  let mapInstance = null;
  let mapLoading = false;

  function loadLeafletAssets() {
    return new Promise((resolve, reject) => {
      if (window.L) return resolve();
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(css);

      const script = document.createElement("script");
      script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Leaflet unavailable"));
      document.head.appendChild(script);
    });
  }

  async function ensureMapInitialized() {
    const el = document.getElementById("cab-map");
    if (!el || mapInstance || mapLoading) return;
    mapLoading = true;
    try {
      await loadLeafletAssets();
      el.textContent = "";
      const map = window.L.map(el, {
        center: CAB_COORDS,
        zoom: 12,
        scrollWheelZoom: false,
      });

      window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 19,
      }).addTo(map);

      window.L.circle(CAB_COORDS, {
        radius: 25000,
        color: "#c85a26",
        weight: 1.5,
        opacity: 0.45,
        fillColor: "#c85a26",
        fillOpacity: 0.06,
      }).addTo(map);

      const pinIcon = window.L.divIcon({
        className: "",
        html: '<div class="cab-pin"></div>',
        iconSize: [30, 30],
        iconAnchor: [15, 30],
        popupAnchor: [0, -30],
      });

      const marker = window.L.marker(CAB_COORDS, { icon: pinIcon }).addTo(map);
      marker.bindPopup("<strong>SARL CAB Dépannage</strong><br>2 avenue des Cèdres<br>65800 Aureilhan").openPopup();

      const recenterBtn = document.getElementById("map-recenter-btn");
      if (recenterBtn) {
        recenterBtn.addEventListener("click", () => {
          map.setView(CAB_COORDS, 13, { animate: true });
          marker.openPopup();
        });
      }

      mapInstance = map;
      setTimeout(() => map.invalidateSize(), 200);
    } catch {
      el.textContent = "";
      const fb = document.createElement("div");
      fb.className = "cab-map__fallback";
      fb.textContent = "Carte temporairement indisponible — utilisez le bouton Itinéraire ci-dessous.";
      el.appendChild(fb);
    } finally {
      mapLoading = false;
    }
  }

  const mapEl = document.getElementById("cab-map");
  if (mapEl) {
    if ("IntersectionObserver" in window) {
      const mapObs = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          ensureMapInitialized();
          mapObs.disconnect();
        }
      }, { rootMargin: "300px 0px" });
      mapObs.observe(mapEl);
    } else {
      ensureMapInitialized();
    }
  }

  // 8. Avis clients ("Vos avis comptent")
  function renderStars(n) {
    const val = Math.max(1, Math.min(5, Math.round(Number(n) || 5)));
    return "★".repeat(val) + "☆".repeat(5 - val);
  }

  async function loadPublicReviews() {
    const listEl = document.getElementById("reviews-list");
    if (!listEl) return;
    try {
      const res = await fetch("/api/reviews", { cache: "no-store" });
      if (!res.ok || !(res.headers.get("Content-Type") || "").includes("application/json")) return;
      const data = await res.json();
      const items = Array.isArray(data.reviews) ? data.reviews : [];
      if (!items.length) return;

      listEl.textContent = "";
      items.forEach((r) => {
        const card = document.createElement("article");
        card.className = "review-card";
        const top = document.createElement("div");
        top.className = "review-card__top";
        const stars = document.createElement("div");
        stars.className = "review-card__stars";
        stars.textContent = renderStars(r.rating);
        const src = document.createElement("span");
        src.className = "review-card__source";
        src.textContent = r.source || "Site";
        top.appendChild(stars);
        top.appendChild(src);

        const body = document.createElement("p");
        body.className = "review-card__text";
        body.textContent = r.comment;

        const author = document.createElement("div");
        author.className = "review-card__author";
        const strong = document.createElement("strong");
        strong.textContent = r.author;
        author.appendChild(strong);
        const parts = [];
        if (r.city) parts.push(r.city);
        if (r.service) parts.push(r.service);
        if (parts.length) author.appendChild(document.createTextNode(` · ${parts.join(" — ")}`));

        card.appendChild(top);
        card.appendChild(body);
        card.appendChild(author);
        listEl.appendChild(card);
      });

      const metaText = document.getElementById("rating-meta-text");
      if (metaText) {
        metaText.textContent = `Note publique Google (9 avis) · ${items.length} avis affiché${items.length > 1 ? "s" : ""}`;
      }
    } catch {}
  }

  window.CAB_RELOAD_REVIEWS = loadPublicReviews;
  loadPublicReviews();

  const starBtns = Array.from(document.querySelectorAll(".star-btn"));
  const ratingInput = document.getElementById("review-rating");
  if (starBtns.length && ratingInput) {
    starBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const val = Number(btn.getAttribute("data-star")) || 5;
        ratingInput.value = String(val);
        starBtns.forEach((b) => b.classList.toggle("is-active", Number(b.getAttribute("data-star")) <= val));
      });
    });
  }

  const reviewForm = document.getElementById("review-form");
  if (reviewForm) {
    const errBox = document.getElementById("review-error");
    const okBox = document.getElementById("review-success");
    const submitBtn = document.getElementById("review-submit");

    reviewForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.classList.remove("is-visible");
      okBox.classList.remove("is-visible");

      const payload = {
        author: reviewForm.author.value.trim(),
        city: reviewForm.city.value.trim(),
        service: reviewForm.service.value,
        rating: Number(ratingInput?.value || 5),
        comment: reviewForm.comment.value.trim(),
        website: reviewForm.website.value,
      };
      if (payload.author.length < 2) {
        errBox.textContent = "Merci d'indiquer votre prénom ou nom.";
        errBox.classList.add("is-visible");
        return;
      }
      if (payload.comment.length < 10) {
        errBox.textContent = "Votre avis doit contenir au moins 10 caractères.";
        errBox.classList.add("is-visible");
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Envoi…";
      try {
        const res = await fetch("/api/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Erreur lors de l'envoi.");
        reviewForm.reset();
        if (ratingInput) ratingInput.value = "5";
        starBtns.forEach((b) => b.classList.add("is-active"));
        okBox.classList.add("is-visible");
      } catch (err) {
        errBox.textContent = err.message || "Envoi indisponible pour le moment.";
        errBox.classList.add("is-visible");
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Envoyer mon avis";
      }
    });
  }
})();
