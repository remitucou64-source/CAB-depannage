# SARL CAB Dépannage — Nouveau site vitrine

Refonte minimaliste, lumineuse et responsive du site de la **SARL CAB Dépannage** (chauffage, pompes à chaleur, climatisation et dépannage plomberie à Aureilhan — Hautes-Pyrénées).

## Aperçu technique
- **100 % statique** (HTML5, CSS3, JavaScript vanilla) — aucun outil de build ni dépendance externe requis.
- Prêt pour **GitHub Pages** et un éventuel nom de domaine personnalisé (`cab-depannage.fr`).
- **Sans cookie ni traceur** (carte zone + itinéraire Google Maps ouvert au clic, formulaire de contact statique préparant l'e-mail + copie en 1 clic).
- **Accessible & responsive** (desktop, tablette et mobile avec barre d'action rapide en bas d'écran).

## Structure
- `index.html` — Page principale (Accueil, Services, Action du moment, Tarifs en onglets, À propos & certifications, Contact)
- `mentions-legales.html` — Mentions légales mises à jour (Aureilhan, SIREN/SIRET, RCS Tarbes)
- `politique-de-confidentialite.html` — Politique RGPD simplifiée
- `assets/css/styles.css` — Palette et mise en page
- `assets/js/main.js` — Menu mobile, onglets tarifs, pré-remplissage formulaire et animations discrètes
- `assets/images/` — Identité visuelle, badges de qualification et visuels éditoriaux
- `manifest.webmanifest`, `robots.txt`, `sitemap.xml` — SEO et métadonnées

## Déploiement
- **Site en ligne (Cloudflare Pages) :** https://cab-depannage.pages.dev
- **Mise à jour automatique** à chaque push sur la branche `main`.

## Édition en direct (`/admin`)
- Rendez-vous sur https://cab-depannage.pages.dev/admin pour modifier directement les **textes**, **polices/couleurs/tailles**, **tarifs**, **horaires**, **photos** et l'affichage de l'offre du moment sans toucher au code.
- Les modifications sont sauvegardées dans **Cloudflare KV** (`CAB_CMS`) et les identifiants sont chiffrés dans les secrets Cloudflare Pages (`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `SESSION_SECRET`) — jamais présents dans ce dépôt.

## Mise à jour rapide
Toutes les informations (horaires, tarifs, offre du moment, téléphone, e-mail) se modifient directement dans `index.html`.
