# Génération des Icônes PWA

## Vue d'ensemble

Ce script génère automatiquement toutes les icônes PWA nécessaires à partir de votre logo principal (`client/public/logo.png`).

## Utilisation

```bash
# Génération automatique avec Sharp (haute qualité)
pnpm pwa:logo
```

## Ce qui est généré

### Icônes standard (fond transparent)
- `icon-72x72.png`
- `icon-96x96.png`
- `icon-128x128.png`
- `icon-144x144.png`
- `icon-152x152.png`
- `icon-192x192.png`
- `icon-384x384.png`
- `icon-512x512.png`

### Icônes maskable (avec padding pour safe area)
- `icon-maskable-192x192.png` - Padding 10%, fond violet (#9333ea)
- `icon-maskable-512x512.png` - Padding 10%, fond violet (#9333ea)

## Pourquoi maskable ?

Les icônes maskable permettent à Android d'adapter votre icône à différentes formes (cercle, carré arrondi, etc.) sans couper les parties importantes de votre logo.

Le padding de 10% garantit que votre logo reste visible quelle que soit la forme choisie par l'appareil.

## Prérequis

- **Logo source** : `client/public/logo.png` doit exister
- **Sharp** : Installé automatiquement (`pnpm add -D sharp`)

## Quand régénérer les icônes ?

- Après modification de `logo.png`
- Si les icônes PWA ne correspondent pas au logo de l'app
- Avant un déploiement production
- Lors du setup initial de la PWA

## Comment Sharp fonctionne

Sharp est une bibliothèque de manipulation d'images haute performance qui :
1. Redimensionne les images sans perte de qualité
2. Gère la transparence correctement
3. Optimise automatiquement les PNG
4. Est beaucoup plus rapide que ImageMagick ou Canvas

## Résultat

Toutes les icônes sont générées dans `client/public/icons/` et référencées automatiquement dans :
- `vite.config.ts` (plugin PWA)
- `client/public/manifest.json`
- `client/index.html` (favicons)

## Après génération

1. **Redémarrer le serveur** : `pnpm dev:https`
2. **Sur mobile** :
   - Désinstaller l'ancienne app
   - Vider le cache du navigateur
   - Réinstaller via "Installer l'application"

## Dépannage

### "Cannot find module 'sharp'"
```bash
pnpm add -D sharp
```

### "logo.png introuvable"
Placez votre logo dans `client/public/logo.png`

### Les icônes ne sont pas à jour sur mobile
1. Désinstaller complètement l'app
2. Chrome > Paramètres > Confidentialité > Effacer données de navigation
3. Cocher "Images et fichiers en cache" + "Cookies"
4. Sélectionner "Toutes les périodes"
5. Cliquer "Effacer les données"
6. Réinstaller l'app

## Scripts disponibles

```bash
pnpm pwa:logo    # Génère icônes à partir de logo.png (recommandé)
pnpm pwa:icons   # Génère icônes génériques avec "S" (ancien)
```

## Qualité d'image

Sharp utilise libvips en arrière-plan pour un redimensionnement de qualité professionnelle :
- **Lanczos3** pour le downscaling (réduction de taille)
- **Préservation des détails** et netteté
- **Optimisation PNG** automatique
- **Gestion alpha** (transparence) correcte

## Personnalisation

Pour modifier les icônes maskable (couleur de fond, padding) :

Éditez `scripts/generate-pwa-icons-from-logo.ts` :

```typescript
// Couleur de fond des maskable (ligne ~70)
background: { r: 147, g: 51, b: 234, alpha: 1 } // Violet actuel

// Padding des maskable (ligne ~67)
const logoSize = Math.floor(size * 0.8); // 80% = 10% padding
```

## Licence

MIT - Partie de SnackFlow
