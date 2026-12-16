import { generateEncryptionKey } from "../server/encryption";

console.log("\nGénération d'une clé de chiffrement sécurisée\n");
console.log("Cette clé sera utilisée pour chiffrer les mots de passe SMTP et API keys en base de données.");
console.log("IMPORTANT: Gardez cette clé secrète et ne la commitez JAMAIS dans Git!\n");

const key = generateEncryptionKey();

console.log("Votre clé de chiffrement:");
console.log("━".repeat(80));
console.log(key);
console.log("━".repeat(80));

console.log("\nAjoutez cette ligne dans votre fichier .env:");
console.log(`ENCRYPTION_KEY=${key}`);

console.log("\nVous pouvez maintenant:");
console.log("  1. Copier cette clé dans votre .env");
console.log("  2. Redémarrer le serveur");
console.log("  3. Configurer vos paramètres SMTP en toute sécurité\n");
