import sharp from 'sharp';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const iconsDir = path.join(__dirname, '..', 'client', 'public', 'icons');
const publicDir = path.join(__dirname, '..', 'client', 'public');
const src = path.join(iconsDir, 'logoicone.png');

// favicon-32x32.png et favicon-16x16.png (transparents)
await sharp(src)
  .resize(32, 32, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(path.join(iconsDir, 'favicon-32x32.png'));
console.log('favicon-32x32.png');

await sharp(src)
  .resize(16, 16, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(path.join(iconsDir, 'favicon-16x16.png'));
console.log('favicon-16x16.png');

// apple-touch-icon 180x180 (fond blanc)
await sharp(src)
  .resize(180, 180, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 1 } })
  .png()
  .toFile(path.join(publicDir, 'apple-touch-icon.png'));
console.log('apple-touch-icon.png (180x180)');

// favicon.ico simulé via PNG 32x32 copié à la racine public
await sharp(src)
  .resize(32, 32, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(path.join(publicDir, 'favicon.png'));
console.log('favicon.png (32x32, à la racine public)');

console.log('\nGénération favicon terminée !');
