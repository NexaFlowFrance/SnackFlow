<p align="center">
  <a href="https://snackflow.fr">
    <img src="client/public/logo.png" alt="SnackFlow" width="320" />
  </a>
</p>

<h3 align="center">Gérez vos commandes. Sans commission.</h3>

<p align="center">
  Le logiciel de commande en ligne gratuit pour snacks, kebabs, fast-foods et restaurants,<br />
  installé sur votre propre serveur.
</p>

<p align="center">
  <strong>by <a href="https://nexaflow.fr">NexaFlow</a></strong>
</p>

<p align="center">
  <a href="https://snackflow.fr"><img src="https://img.shields.io/badge/site-snackflow.fr-fb575d?style=flat-square" alt="snackflow.fr" /></a>
  <a href="https://nexaflow.fr"><img src="https://img.shields.io/badge/by-NexaFlow-8b4dff?style=flat-square" alt="by NexaFlow" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache%202.0%20%2B%20Commons%20Clause-blue?style=flat-square" alt="Licence Apache 2.0 + Commons Clause" /></a>
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-336791?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Docker-ready-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker" />
</p>

<p align="center">
  <a href="https://snackflow.fr">Site officiel</a> ·
  <a href="#aperçu">Aperçu</a> ·
  <a href="#installation-en-une-commande">Installation</a> ·
  <a href="#fonctionnalités">Fonctionnalités</a> ·
  <a href="#paiement-en-ligne">Paiement</a> ·
  <a href="#contribuer">Contribuer</a> ·
  <a href="#english-summary">English</a>
</p>

---

<table align="center">
  <tr>
    <td align="center"><h2>0 %</h2>de commission</td>
    <td align="center"><h2>0 €</h2>d'abonnement</td>
    <td align="center"><h2>100 %</h2>de vos revenus</td>
  </tr>
</table>

**SnackFlow** permet à un restaurant de prendre ses commandes en ligne (click & collect et livraison) sur sa propre installation, **sans reverser un centime** à une plateforme. Le paiement en ligne passe par le prestataire de votre choix (Stancer, Stripe, Mollie, PayPlug ou SumUp) et l'argent arrive directement sur votre compte. Conçu en France et développé à Metz par **[NexaFlow](https://nexaflow.fr)**, SnackFlow est **offert par NexaFlow**, avec son code source, à tous les restaurateurs.

> [!NOTE]
> **Gratuit pour les restaurants, pas à revendre.** Utilisez, modifiez et installez SnackFlow librement pour votre propre établissement. En revanche, le revendre, le proposer en SaaS payant ou facturer son installation ou son hébergement à des tiers est interdit (voir [Licence](#licence)).

## Aperçu

<p align="center">
  <img src="docs/screenshots/mobile.jpg" alt="SnackFlow sur mobile : menu, personnalisation et suivi de commande" />
</p>

<p align="center"><em>Côté client : un menu clair, installable comme une application, sans téléchargement.</em></p>

<p align="center">
  <img src="docs/screenshots/menu.png" alt="Menu en ligne et panier sur ordinateur" />
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/orders.png" alt="Mur des commandes en cuisine" /><p align="center"><strong>Mur des commandes</strong> : valider, préparer, imprimer le ticket</p></td>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Tableau de bord du restaurateur" /><p align="center"><strong>Tableau de bord</strong> : ventes, commandes à traiter, canaux et meilleures ventes</p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/payment.png" alt="Choix du prestataire de paiement" /><p align="center"><strong>Paiement en ligne</strong> : votre prestataire, vos clés, votre argent</p></td>
    <td width="50%"><img src="docs/screenshots/products.png" alt="Gestion du menu et des produits" /><p align="center"><strong>Gestion de la carte</strong> : produits, options, promos, ruptures</p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/statistics.png" alt="Statistiques de vente" /><p align="center"><strong>Statistiques</strong> : ce qui se vend, quand, et à quel rythme</p></td>
    <td width="50%"><img src="docs/screenshots/new-order.png" alt="Saisie d'une commande au comptoir" /><p align="center"><strong>Commande au comptoir</strong> : saisie en quelques clics, par téléphone ou sur place</p></td>
  </tr>
</table>

<sub>Captures réalisées avec un restaurant de démonstration fictif.</sub>

## Fonctionnalités

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/icons/app.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Application installable (PWA)</strong><br />Vos clients ajoutent le restaurant à leur écran d'accueil, sans passer par un App Store.</td>
    <td width="50%" valign="top"><img src="docs/icons/order.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Commande en ligne</strong><br />Menu avec photos, formats, sauces et suppléments, plat du jour, promotions, choix du créneau, suivi en temps réel.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/icons/payment.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Paiement en ligne au choix</strong><br /><a href="https://www.stancer.com">Stancer</a>, <a href="https://stripe.com/fr">Stripe</a>, <a href="https://www.mollie.com/fr">Mollie</a>, <a href="https://www.payplug.com/fr">PayPlug</a> ou <a href="https://www.sumup.com/fr-fr/">SumUp</a>. Paiement obligatoire, au choix du client, ou sur place uniquement. Remboursement automatique si vous refusez une commande.</td>
    <td width="50%" valign="top"><img src="docs/icons/kitchen.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Cuisine</strong><br />Mur des commandes en quatre étapes, articles à cocher pendant la préparation, alerte sonore, ruptures de stock en un clic, ticket de 80 mm à imprimer depuis le navigateur, saisie des commandes par téléphone ou au comptoir.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/icons/slots.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Créneaux et horaires</strong><br />Créneaux de 10 minutes avec un nombre maximum de commandes, horaires qui passent minuit, refus automatique des commandes non validées à temps (délai réglable).</td>
    <td width="50%" valign="top"><img src="docs/icons/delivery.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Livraison</strong><br />Zone en kilomètres, frais de base et au kilomètre, minimum de commande.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/icons/loyalty.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Fidélité</strong><br />Points crédités automatiquement, récompenses à utiliser directement en commandant.</td>
    <td width="50%" valign="top"><img src="docs/icons/promo.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Codes promo</strong><br />Pourcentage ou montant fixe, minimum de commande, nombre d'utilisations, date de fin.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/icons/search.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Panel restaurateur</strong><br />Tableau de bord clair, carte à réorganiser par glisser-déposer, import depuis un tableur, recherche instantanée avec <code>Ctrl K</code>. Utilisable sur ordinateur, tablette et téléphone.</td>
    <td width="50%" valign="top"><img src="docs/icons/stats.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Statistiques</strong><br />Chiffre d'affaires comparé à la période précédente, meilleures ventes, heures de pointe, canaux de vente, meilleurs clients, export comptable CSV.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/icons/email.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Emails</strong><br />Confirmation au client, alerte au restaurant à chaque commande, messages à vos clients avec lien de désinscription.</td>
    <td width="50%" valign="top"><img src="docs/icons/team.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Équipe</strong><br />Comptes pour la cuisine ou le comptoir, sans accès au paiement ni aux réglages sensibles.</td>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/icons/security.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>RGPD et sécurité</strong><br />Données chez vous, accès et suppression des données par lien vérifié, anonymisation automatique des anciennes commandes, double authentification.</td>
    <td width="50%" valign="top"><img src="docs/icons/multi.svg" width="20" height="20" align="top" alt="" />&nbsp; <strong>Un ou plusieurs restaurants</strong><br />Un restaurant par installation (<code>STANDALONE</code>, par défaut) ou plusieurs restaurants sur la même installation, gérés par un administrateur (<code>MULTI</code>).</td>
  </tr>
</table>

## Installation en une commande

**Pas besoin d'être développeur.** Il vous faut simplement :

- un **serveur Linux** (VPS Ubuntu ou Debian) : on en trouve à partir de 4 à 6 € par mois chez les hébergeurs français ;
- *(conseillé)* un **nom de domaine**, par exemple `commande.mon-snack.fr`, qui pointe vers l'adresse IP du serveur, pour avoir un site sécurisé en HTTPS (indispensable pour le paiement en ligne).

Connectez-vous au serveur, puis copiez-collez cette ligne :

```bash
curl -fsSL https://raw.githubusercontent.com/NexaFlowFrance/snackflow/main/install.sh | sudo bash
```

Le script [`install.sh`](install.sh) s'occupe de tout :

1. il installe Docker et les outils nécessaires ;
2. il vous demande votre nom de domaine, votre email et un mot de passe ;
3. il génère tous les secrets et configure le HTTPS automatique (certificat Let's Encrypt) ;
4. il démarre SnackFlow et vous donne l'adresse de votre site.

Ouvrez ensuite votre site : il vous demande le nom de votre restaurant, puis vous guide pour créer votre menu, régler vos horaires et, si vous le souhaitez, activer le paiement en ligne.

> [!TIP]
> **Mettre à jour SnackFlow** : relancez simplement la même commande. Votre configuration et vos données sont conservées, et la base de données se met à jour toute seule.

### Installation manuelle avec Docker

Prérequis : Docker et Docker Compose.

```bash
git clone https://github.com/NexaFlowFrance/snackflow.git
cd snackflow
cp .env.example .env
```

Éditez `.env` et renseignez au minimum :

| Variable | Rôle |
|---|---|
| `POSTGRES_PASSWORD` | mot de passe de la base |
| `JWT_SECRET` | signe les sessions (`openssl rand -base64 48`) |
| `ENCRYPTION_KEY` | chiffre les clés de paiement et le mot de passe SMTP (`openssl rand -base64 48`) |
| `MASTER_ADMIN_EMAIL` / `MASTER_ADMIN_PASSWORD` | compte administrateur créé au premier démarrage |
| `APP_URL` | adresse publique exacte de votre site (liens des emails, retours de paiement) |

Puis :

```bash
docker compose up -d
```

Ouvrez **http://localhost:3000** : l'assistant vous demande le nom de votre restaurant, puis connectez-vous sur `/login` avec le compte administrateur.

Pour le HTTPS automatique, ajoutez `DOMAIN=commande.mon-snack.fr` et `COMPOSE_PROFILES=https` dans `.env` : le service [Caddy](https://caddyserver.com) inclus obtient et renouvelle le certificat tout seul. Toutes les options sont décrites dans [`.env.example`](.env.example).

<details>
<summary><strong>Installation sans Docker</strong></summary>

<br />

Prérequis : Node.js 20 ou plus, [pnpm](https://pnpm.io), PostgreSQL 16, ImageMagick (conversion des images en WebP).

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm build

createdb snackflow
cp .env.example .env   # puis complétez-le, avec DATABASE_URL=postgresql://utilisateur:motdepasse@localhost:5432/snackflow
NODE_ENV=production pnpm start
```

Les tables sont créées au premier démarrage. Les images envoyées (logos, photos de produits) sont stockées dans `uploads/`, dans le dossier de lancement.

</details>

## Paiement en ligne

Chaque restaurant choisit son prestataire dans **Réglages → Paiement**, colle ses clés, et SnackFlow vérifie la connexion avant de les enregistrer. Il n'y a rien à configurer sur le serveur.

| Prestataire | Pour qui | Identifiants à fournir |
|---|---|---|
| **Stancer** | Prestataire français aux frais réduits | clé secrète `sprod_…` et clé publique `pprod_…` |
| **Stripe** | Le plus répandu, nombreux moyens de paiement | clé secrète `sk_live_…` |
| **Mollie** | Européen, ouverture de compte simple | clé API `live_…` |
| **PayPlug** | Prestataire français pour les commerçants | clé secrète |
| **SumUp** | Si vous avez déjà un terminal SumUp | clé API et code marchand |

Comment ça marche :

1. le client valide son panier : la commande est enregistrée **en attente de paiement**, invisible en cuisine ;
2. il est redirigé vers la **page de paiement sécurisée du prestataire** : aucun numéro de carte ne passe par votre serveur ;
3. à son retour, SnackFlow **demande au prestataire** si le bon montant a bien été encaissé, puis envoie la commande en cuisine. Si le client ne revient pas (onglet fermé), une vérification automatique s'en charge ;
4. si vous refusez une commande payée, ou si elle n'est pas validée à temps, le client est **remboursé automatiquement**.

Le site doit être en HTTPS : c'est une exigence des prestataires. Pour vos essais, utilisez les clés « test » de votre prestataire.

## Mise en production

- Servez SnackFlow en **HTTPS** : le service Caddy inclus le fait automatiquement. Avec votre propre reverse proxy (nginx, Traefik…), transmettez l'en-tête `X-Forwarded-Proto`.
- Réglez `TZ` sur le fuseau horaire du restaurant (`Europe/Paris` par défaut) : les horaires et les créneaux en dépendent.
- **Sauvegardez** la base et les images envoyées, par exemple chaque nuit :
  `docker compose exec -T db pg_dump -U snackflow snackflow > sauvegarde-$(date +%F).sql`
  et le volume Docker `uploads`.
- Conservez précieusement `ENCRYPTION_KEY` : sans elle, les clés de paiement et le mot de passe SMTP enregistrés deviennent illisibles.
- Les données personnelles des commandes de plus de 36 mois sont anonymisées automatiquement chaque nuit (réglable avec `DATA_RETENTION_MONTHS`).
- En mode `STANDALONE`, la page du restaurant est servie à la racine du site. En mode `MULTI`, la racine liste les restaurants et chacun a son adresse `/<identifiant>`.

## Développement

```bash
corepack enable
pnpm install
cp .env.example .env   # renseignez DATABASE_URL vers un PostgreSQL local
pnpm dev               # serveur + application (Vite) sur http://localhost:3000
```

| Commande | Rôle |
|---|---|
| `pnpm dev` | serveur de développement avec rechargement à chaud (un seul restaurant) |
| `pnpm dev:multi` | idem en mode multi-établissements |
| `pnpm check` | vérification des types (TypeScript) |
| `pnpm test` | tests ; avec `TEST_DATABASE_URL`, ajoute les tests du paiement sur une vraie base PostgreSQL |
| `pnpm build` | compile l'application (Vite) et le serveur (esbuild) dans `dist/` |
| `pnpm start` | lance la version compilée |

Les mêmes vérifications tournent à chaque modification sur GitHub ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

### Stack technique

**Application** React 19, Vite, Tailwind CSS 4, shadcn/ui (Radix), TanStack Query, wouter · **API** tRPC 11, Express · **Base** PostgreSQL 16, Drizzle ORM

### Structure du dépôt

```
client/src/
  pages/                pages : commande, suivi, tableau de bord, commandes, réglages…
  components/order/     panier et personnalisation des produits
  components/orders/    mur des commandes et actions sur une commande
  components/menu/      carte : produits, catégories, options, import
  components/settings/  réglages : restaurant, horaires, paiement, emails, équipe…
  components/console/   console de l'administrateur (mode multi-établissements)
server/
  routers/              API, un fichier par domaine ; niveaux d'accès dans _procedures.ts
  payments/             paiement en ligne : un fichier par prestataire dans providers/
  orderService.ts       création d'une commande (tous les prix sont recalculés ici)
  pricing.ts            règles de calcul : promos, suppléments, livraison, horaires
  migrations.ts         création et mise à jour automatiques de la base
  email.ts              tous les emails envoyés
drizzle/schema.ts       schéma de la base (source de vérité)
database/schema.sql     le même schéma en SQL, utilisé pour une base neuve
install.sh              installation en une commande
```

**Ajouter un prestataire de paiement** : créez un fichier dans [`server/payments/providers/`](server/payments/providers) qui respecte l'interface `PaymentProvider` ([`types.ts`](server/payments/types.ts)), enregistrez-le dans [`server/payments/index.ts`](server/payments/index.ts) et ajoutez ses tests dans [`providers.test.ts`](server/payments/providers.test.ts).

## Sécurité

- **Prix calculés par le serveur** : le navigateur n'envoie que des produits et des quantités ; prix, promotions, suppléments, frais de livraison et remises sont recalculés à partir de la base.
- **Paiement hébergé** : aucune donnée de carte ne transite par SnackFlow, et chaque paiement est vérifié auprès du prestataire avant d'envoyer la commande en cuisine.
- **Clés chiffrées** : clés de paiement et mot de passe SMTP sont chiffrés en base (AES-256-GCM) et ne sont jamais renvoyés au navigateur.
- **Sessions** : cookie signé (HMAC-SHA256), `HttpOnly` et `SameSite=Lax` ; changer de mot de passe déconnecte les autres appareils ; double authentification disponible ; verrouillage après plusieurs échecs.
- **Cloisonnement** : en mode multi-établissements, un restaurant ne peut ni voir ni modifier les données d'un autre.
- **RGPD** : consulter ou supprimer ses données demande un lien envoyé à l'adresse email du client ; la désinscription des emails passe par un lien signé.
- **Durcissement** : en-têtes de sécurité (CSP, HSTS…), limitation du nombre de requêtes sur les points sensibles, journaux expurgés des secrets, dépendances auditées.

**Signaler une faille** : n'ouvrez pas d'issue publique contenant des détails exploitables. Écrivez à [contact@nexaflow.fr](mailto:contact@nexaflow.fr).

## Contribuer

Les contributions sont les bienvenues : corrections, traductions, documentation, tests, nouveaux prestataires de paiement et nouvelles fonctionnalités (la gestion des livreurs est par exemple sur la feuille de route).

1. Ouvrez une [issue](https://github.com/NexaFlowFrance/snackflow/issues) pour discuter d'un changement important avant de vous lancer.
2. Forkez le dépôt et créez une branche (`git checkout -b ma-correction`).
3. Vérifiez que `pnpm check` et `pnpm test` passent, puis proposez une pull request en décrivant le problème résolu.

## Licence

SnackFlow est distribué sous **[Apache License 2.0](LICENSE) avec la condition [Commons Clause](https://commonsclause.com)**.

| Autorisé | Interdit |
|---|---|
| Installer SnackFlow pour **votre propre restaurant**, y compris pour vendre vos produits | **Vendre** SnackFlow ou une version modifiée |
| Modifier le code et l'adapter à vos besoins | Le proposer en **SaaS payant** à d'autres restaurants |
| Le redistribuer gratuitement, en conservant [`LICENSE`](LICENSE) et [`NOTICE`](NOTICE) | **Facturer** son installation, son hébergement ou son support à des tiers |
| Contribuer au projet | Retirer la mention de copyright de NexaFlow |

En cas de doute, c'est le texte du fichier [`LICENSE`](LICENSE) qui fait foi. Pour un usage commercial non couvert, contactez [NexaFlow](mailto:contact@nexaflow.fr).

---

<p align="center">
  <strong>SnackFlow, une solution <a href="https://nexaflow.fr">NexaFlow</a></strong><br />
  Agence web et studio de développement sur mesure, à Metz.<br />
  <a href="https://snackflow.fr">snackflow.fr</a> · <a href="https://nexaflow.fr">nexaflow.fr</a> · <a href="mailto:contact@nexaflow.fr">contact@nexaflow.fr</a>
</p>

---

### English summary

**SnackFlow** is a free, self-hosted online ordering system for takeaway restaurants, **by [NexaFlow](https://nexaflow.fr)**: installable PWA, menu with photos and options, pickup slots, delivery zones, loyalty points, promo codes, kitchen order board and tickets, analytics, staff accounts, with **0% commission**. Online payment goes through the restaurant's own provider account (Stancer, Stripe, Mollie, PayPlug or SumUp) on the provider's hosted payment page; card data never touches the server, and refused orders are refunded automatically. One installation runs one restaurant (`STANDALONE`) or several (`MULTI`).

One-line install on a Linux server: `curl -fsSL https://raw.githubusercontent.com/NexaFlowFrance/snackflow/main/install.sh | sudo bash` (Docker, PostgreSQL and automatic HTTPS included). Or run it manually with `cp .env.example .env`, fill in the secrets, then `docker compose up -d`; the database is created and migrated automatically. Stack: React 19 + Vite + Tailwind on the front end, Express + tRPC + Drizzle ORM + PostgreSQL on the back end.

Licensed under **Apache 2.0 with the Commons Clause**: restaurants may use and modify it freely for their own business, but selling it, offering it as a paid SaaS, or charging third parties for hosting, installing or supporting it is not allowed. Contributions are welcome.
