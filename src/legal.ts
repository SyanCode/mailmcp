import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * Public pages: landing page, legal notice and privacy policy.
 * Facts about the publisher are read from the environment; while they are missing, a visible
 * placeholder is shown ("[À COMPLÉTER : ...]"). Never invent them. The facts of the project's own
 * instance are below: they apply only to its domain, and the environment always wins.
 */

const esc = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function fact(env: NodeJS.ProcessEnv, key: string, label: string): string {
  const v = (env[key] ?? "").trim();
  return v ? esc(v) : `<mark>[À COMPLÉTER : ${esc(label)} — variable ${key}]</mark>`;
}

export const LEGAL_PATH = "/mentions-legales";
export const PRIVACY_PATH = "/confidentialite";

const CSP = "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";

const SITE_URL = "https://mmcp.sxncorp.fr";

const OWN_INSTANCE: NodeJS.ProcessEnv = {
  LEGAL_PUBLISHER_NAME: "Syan HILAIRE--BENAMOR, micro-entrepreneur (SXN Web)",
  LEGAL_PUBLISHER_ADDRESS: "Le Puy-Sainte-Réparade (13610), France",
  LEGAL_CONTACT_EMAIL: "syan@sxnweb.fr",
  LEGAL_PUBLICATION_DIRECTOR: "Syan HILAIRE--BENAMOR",
  LEGAL_REGISTRATION: "SIRET 944 208 271 00014, TVA non applicable (article 293 B du CGI)",
  LEGAL_HOST: "Syan HILAIRE--BENAMOR, sur son propre serveur (auto-hébergement), Le Puy-Sainte-Réparade (13610), France, syan@sxnweb.fr",
  LEGAL_LOG_RETENTION: "14 jours",
};

/** The environment, completed with the project's own facts when the request is for its domain. */
function legalFacts(env: NodeJS.ProcessEnv, host: string | undefined): NodeJS.ProcessEnv {
  if ((host ?? "").toLowerCase().split(":")[0] !== new URL(SITE_URL).hostname) return env;
  const set = Object.fromEntries(Object.keys(OWN_INSTANCE).filter((k) => env[k]?.trim()).map((k) => [k, env[k]]));
  return { ...OWN_INSTANCE, ...set };
}

interface PageMeta {
  /** Full <title>, 50–60 characters, brand last. */
  title: string;
  /** Meta description, 120–160 characters. */
  description: string;
  path: string;
}

function layout(meta: PageMeta, body: string): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(meta.title)}</title>
<meta name="description" content="${esc(meta.description)}">
<link rel="canonical" href="${SITE_URL}${meta.path === "/" ? "/" : meta.path}">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="mailmcp">
<meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(meta.description)}">
<meta property="og:url" content="${SITE_URL}${meta.path}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(meta.title)}">
<meta name="twitter:description" content="${esc(meta.description)}">
${meta.path === "/" ? `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: "mailmcp", url: `${SITE_URL}/`, inLanguage: "fr" })}</script>` : ""}
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#222}footer{margin-top:3rem;padding-top:1rem;border-top:1px solid #ccc;font-size:.9rem}footer a{margin-right:1rem}mark{background:#fff3b0}</style>
</head>
<body>
<main>
${body}
</main>
<footer>
<nav aria-label="Liens légaux"><a href="/">Accueil</a><a href="${LEGAL_PATH}">Mentions légales</a><a href="${PRIVACY_PATH}">Politique de confidentialité</a></nav>
</footer>
</body>
</html>
`;
}

function home(): string {
  return layout(
    {
      title: "Serveur MCP pour messagerie auto-hébergée – mailmcp",
      description:
        "mailmcp relie une messagerie auto-hébergée (IMAP/SMTP) à un assistant IA via le protocole MCP. Service privé, accès par jeton d'authentification.",
      path: "/",
    },
    `<h1>mailmcp : serveur MCP pour messagerie auto-hébergée</h1>
<p>Serveur MCP (Model Context Protocol) reliant une messagerie auto-hébergée (IMAP/SMTP) à un assistant IA. Ce service est privé : l'accès au point d'entrée <code>/mcp</code> est réservé aux personnes disposant d'un jeton d'authentification, et l'interface d'administration n'est pas accessible publiquement par défaut.</p>
<h2>Outils proposés à l'assistant</h2>
<p>Chaque outil accepte un argument facultatif <code>account</code> pour choisir la boîte à utiliser.</p>
<ul>
<li><code>mail_list_accounts</code> : liste les boîtes avec leur adresse et leur description (à quoi sert chacune).</li>
<li><code>mail_list_folders</code> : liste les dossiers avec le nombre de messages et de non lus.</li>
<li><code>mail_search</code> : recherche par dossier, non lus, texte, expéditeur, objet ou date.</li>
<li><code>mail_read</code> : lit un message à partir de son UID.</li>
<li><code>mail_send</code> : envoie un message par SMTP.</li>
</ul>
<h2>Connexion depuis Claude</h2>
<p>Le point d'entrée est <code>/mcp</code>, en HTTPS, avec l'en-tête <code>Authorization: Bearer</code> suivi du jeton. Claude Code se connecte avec la commande <code>claude mcp add --transport http</code> ; Claude Desktop passe par <code>mcp-remote</code>. Les connecteurs personnalisés de claude.ai, qui s'authentifient par OAuth, ne sont pas encore pris en charge.</p>
<h2>Plusieurs boîtes, un seul serveur</h2>
<p>Une instance gère plusieurs boîtes IMAP/SMTP, chacune avec sa description. Une interface d'administration permet d'ajouter une boîte avec son adresse, son mot de passe et une description : la connexion IMAP et SMTP est testée avant l'enregistrement, et les identifiants sont stockés chiffrés (AES-256-GCM). L'administration est locale par défaut ; l'accès depuis le domaine public exige le jeton et un code d'authentification TOTP.</p>
<h2>Licence et code source</h2>
<p>mailmcp est distribué sous licence MIT. Voir aussi les <a href="${LEGAL_PATH}">mentions légales</a> et la <a href="${PRIVACY_PATH}">politique de confidentialité</a>.</p>`,
  );
}

function legalNotice(env: NodeJS.ProcessEnv): string {
  return layout(
    {
      title: "Mentions légales et éditeur du service – mailmcp",
      description:
        "Mentions légales du service mailmcp (mmcp.sxncorp.fr) : éditeur, directeur de la publication, hébergeur et licence MIT du logiciel.",
      path: LEGAL_PATH,
    },
    `<h1>Mentions légales</h1>
<h2>Éditeur du site</h2>
<p>Site : mmcp.sxncorp.fr<br>
Éditeur : ${fact(env, "LEGAL_PUBLISHER_NAME", "nom ou raison sociale de l'éditeur")}<br>
Adresse : ${fact(env, "LEGAL_PUBLISHER_ADDRESS", "adresse postale de l'éditeur")}<br>
Contact : ${fact(env, "LEGAL_CONTACT_EMAIL", "adresse e-mail de contact")}<br>
Directeur de la publication : ${fact(env, "LEGAL_PUBLICATION_DIRECTOR", "nom du directeur de la publication")}<br>
Immatriculation (SIRET / RCS / n° de TVA) : ${fact(env, "LEGAL_REGISTRATION", "numéro SIRET, RCS ou TVA de l'éditeur")}</p>
<h2>Hébergeur</h2>
<p>${fact(env, "LEGAL_HOST", "nom, adresse et contact de l'hébergeur")}</p>
<h2>Propriété intellectuelle</h2>
<p>Le logiciel mailmcp est distribué sous licence MIT.</p>
<h2>Données personnelles</h2>
<p>Voir la <a href="${PRIVACY_PATH}">politique de confidentialité</a>.</p>`,
  );
}

function privacy(env: NodeJS.ProcessEnv): string {
  return layout(
    {
      title: "Politique de confidentialité et cookies – mailmcp",
      description:
        "Données traitées par mailmcp, cookie de session technique de l'administration, durée de conservation des journaux et exercice de vos droits RGPD.",
      path: PRIVACY_PATH,
    },
    `<h1>Politique de confidentialité</h1>
<h2>Responsable du traitement</h2>
<p>${fact(env, "LEGAL_PUBLISHER_NAME", "nom de l'éditeur / responsable du traitement")} — contact : ${fact(env, "LEGAL_CONTACT_EMAIL", "adresse e-mail de contact")}</p>
<h2>Données traitées</h2>
<ul>
<li><strong>Visiteurs du site public</strong> : les pages publiques (accueil, mentions légales, confidentialité) ne contiennent ni formulaire, ni traceur, ni cookie, ni outil de mesure d'audience. Comme tout serveur web, le serveur et son proxy peuvent enregistrer dans leurs journaux techniques l'adresse IP, la date, l'URL demandée et le navigateur, à des fins de sécurité et de bon fonctionnement (intérêt légitime, art. 6.1.f RGPD). Durée de conservation : ${fact(env, "LEGAL_LOG_RETENTION", "durée de conservation des journaux")}.</li>
<li><strong>Utilisateur autorisé du service</strong> : l'accès à <code>/mcp</code> et à l'administration est protégé par un jeton. L'administration utilise un unique cookie de session technique (<code>mailmcp_admin</code>, HttpOnly, durée 1 heure) strictement nécessaire à l'authentification, qui ne requiert pas de consentement.</li>
<li><strong>Messagerie connectée</strong> : à la demande de l'utilisateur autorisé, le service lit et envoie des courriels via les boîtes configurées. Les identifiants des boîtes ajoutées via l'administration sont stockés chiffrés (AES-256-GCM) sur le serveur. Le contenu des messages n'est pas conservé par le service ; il est transmis à l'assistant IA utilisé par l'utilisateur autorisé, sous sa responsabilité.</li>
</ul>
<h2>Destinataires</h2>
<p>Les données ne sont ni vendues ni cédées. Elles sont accessibles à l'éditeur et à l'hébergeur (${fact(env, "LEGAL_HOST", "hébergeur")}) en tant que sous-traitant technique.</p>
<h2>Vos droits</h2>
<p>Conformément au RGPD, vous disposez des droits d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité. Pour les exercer, écrivez à ${fact(env, "LEGAL_CONTACT_EMAIL", "adresse e-mail de contact")}. Vous pouvez aussi introduire une réclamation auprès de la CNIL (<a href="https://www.cnil.fr" rel="noopener">www.cnil.fr</a>).</p>
<h2>Mentions légales</h2>
<p>Voir les <a href="${LEGAL_PATH}">mentions légales</a>.</p>`,
  );
}

/** Serves the public pages. Returns true when the request was handled. */
export function handlePublicPage(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  if (path === "/robots.txt") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
    res.end(
      req.method === "HEAD"
        ? undefined
        : `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /mcp\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
    );
    return true;
  }
  if (path === "/sitemap.xml") {
    const urls = ["/", LEGAL_PATH, PRIVACY_PATH];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${SITE_URL}${u}</loc></url>`)
      .join("\n")}\n</urlset>\n`;
    res.writeHead(200, { "Content-Type": "application/xml; charset=utf-8", "X-Content-Type-Options": "nosniff" });
    res.end(req.method === "HEAD" ? undefined : xml);
    return true;
  }
  let html: string;
  if (path === LEGAL_PATH) html = legalNotice(legalFacts(env, req.headers.host));
  else if (path === PRIVACY_PATH) html = privacy(legalFacts(env, req.headers.host));
  else if (path === "/" && !String(req.headers.accept ?? "").includes("application/json")) html = home();
  else return false;
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
  });
  res.end(req.method === "HEAD" ? undefined : html);
  return true;
}
