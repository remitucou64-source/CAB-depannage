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
})();
