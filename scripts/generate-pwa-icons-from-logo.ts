import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Get directory paths
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.join(__dirname, '..', 'client', 'public');
const iconsDir = path.join(publicDir, 'icons');
const logoPath = path.join(iconsDir, 'logoicone.png');

// Icon sizes to generate
const sizes = [72, 96, 128, 144, 152, 180, 192, 384, 512];
const maskableSizes = [192, 512];

console.log('Génération des icônes PWA à partir de logoicone.png...\n');

// Check if logoicone.png exists
if (!fs.existsSync(logoPath)) {
  console.error('Erreur: logoicone.png introuvable dans client/public/icons/');
  console.error('Veuillez placer votre logo dans client/public/icons/logoicone.png');
  process.exit(1);
}

// Create icons directory if it doesn't exist
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
  console.log('Dossier icons/ créé');
}

console.log('IMPORTANT: Ce script copie logo.png vers les différentes tailles.');
console.log('Pour une qualité optimale, utilisez Sharp ou un service en ligne pour redimensionner.');
console.log('\nInstallation de Sharp (optionnel mais recommandé):');
console.log('   pnpm add -D sharp\n');

// Try to use Sharp if available
let sharp: any;
try {
  // @ts-ignore - Sharp is optional dependency
  sharp = (await import('sharp')).default;
  console.log('Sharp détecté - utilisation pour redimensionnement haute qualité\n');
} catch {
  console.log('Sharp non disponible - copie directe du logo (qualité moindre)\n');
}

// Generate standard icons
for (const size of sizes) {
  const outputPath = path.join(iconsDir, `icon-${size}x${size}.png`);
  
  if (sharp) {
    // Use Sharp for high-quality resize
    await sharp(logoPath)
      .resize(size, size, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 0 }
      })
      .png()
      .toFile(outputPath);
    console.log(`Généré: icon-${size}x${size}.png (Sharp)`);
  } else {
    // Fallback: copy original logo
    fs.copyFileSync(logoPath, outputPath);
    console.log(`Copié: icon-${size}x${size}.png (redimensionnement manuel requis)`);
  }
}

// Generate maskable icons (with padding for safe area)
for (const size of maskableSizes) {
  const outputPath = path.join(iconsDir, `icon-maskable-${size}x${size}.png`);
  
  if (sharp) {
    // Maskable icons need 10% padding (safe area)
    const logoSize = Math.floor(size * 0.8); // 80% of canvas
    const padding = Math.floor((size - logoSize) / 2);
    
    await sharp(logoPath)
      .resize(logoSize, logoSize, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 0 }
      })
      .extend({
        top: padding,
        bottom: padding,
        left: padding,
        right: padding,
        background: { r: 147, g: 51, b: 234, alpha: 1 } // Purple background
      })
      .png()
      .toFile(outputPath);
    console.log(`Généré: icon-maskable-${size}x${size}.png (Sharp + padding)`);
  } else {
    // Fallback: copy original logo
    fs.copyFileSync(logoPath, outputPath);
    console.log(`Copié: icon-maskable-${size}x${size}.png (padding manuel requis)`);
  }
}

console.log('\nGénération terminée!');
console.log('\nProchaines étapes:');
if (!sharp) {
  console.log('1. Installer Sharp: pnpm add -D sharp');
  console.log('2. Relancer ce script pour une meilleure qualité');
}
console.log('3. Désinstaller l\'app PWA sur votre appareil');
console.log('4. Vider le cache du navigateur');
console.log('5. Réinstaller l\'app avec "Installer l\'application"');
console.log('\nLes icônes utilisent maintenant votre logo.png!');
