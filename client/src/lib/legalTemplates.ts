type Restaurant = {
  name: string;
  legalName?: string | null;
  siret?: string | null;
  tva?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
};

/** Mentions légales pré-remplies avec les informations du restaurant. */
export function legalNotice(restaurant: Restaurant): string {
  const name = restaurant.legalName || restaurant.name || "[Raison sociale]";
  const email = restaurant.email || "[Adresse email]";

  return `MENTIONS LÉGALES

1. Éditeur du site
Raison sociale : ${name}
SIRET : ${restaurant.siret || "[Numéro SIRET]"}
TVA intracommunautaire : ${restaurant.tva || "[Numéro TVA intracommunautaire]"}
Siège social : ${restaurant.address || "[Adresse du siège social]"}
Téléphone : ${restaurant.phone || "[Numéro de téléphone]"}
Email : ${email}

2. Hébergement
Le site est hébergé par [Nom, adresse et téléphone de votre hébergeur].

3. Propriété intellectuelle
L'ensemble des contenus (textes, images, logos) présents sur ce site sont la propriété exclusive de ${name} ou de ses partenaires. Toute reproduction est interdite sans autorisation préalable.

4. Données personnelles (RGPD)
Les données personnelles collectées (nom, email, téléphone, adresse de livraison) sont utilisées exclusivement pour le traitement de vos commandes. Elles ne sont jamais vendues ni partagées à des tiers sans votre consentement.
Conformément au Règlement Général sur la Protection des Données (RGPD), vous pouvez exercer vos droits d'accès, de rectification et de suppression en nous contactant à l'adresse : ${email}.
Durée de conservation : vos données de commande sont conservées pendant 3 ans à compter de la dernière commande, conformément aux obligations comptables.

5. Cookies
Ce site utilise des cookies techniques nécessaires à son fonctionnement. Aucun cookie de tracking publicitaire n'est utilisé.

6. Responsabilité
${name} s'efforce d'assurer l'exactitude des informations diffusées sur ce site. Toutefois, ${name} ne peut garantir l'exactitude, la complétude et l'actualité des informations diffusées et décline toute responsabilité en cas d'erreur ou d'omission.`;
}

/** Conditions générales d'utilisation et de vente pré-remplies. */
export function termsOfSale(restaurant: Restaurant): string {
  const name = restaurant.legalName || restaurant.name || "[Raison sociale]";

  return `CONDITIONS GÉNÉRALES D'UTILISATION ET DE VENTE

Dernière mise à jour : ${new Date().toLocaleDateString("fr-FR")}

1. Objet
Les présentes conditions générales régissent l'utilisation du service de commande en ligne proposé par ${name}.

2. Commandes
Toute commande passée sur ce site constitue un contrat de vente entre le client et ${name}. Le client s'engage à fournir des informations exactes lors de sa commande (nom, téléphone, adresse de livraison le cas échéant).
Les commandes sont confirmées par l'établissement et peuvent être refusées en cas d'indisponibilité des produits ou de fermeture exceptionnelle.

3. Prix
Les prix sont indiqués en euros, toutes taxes comprises (TTC). ${name} se réserve le droit de modifier ses prix à tout moment. Les produits sont facturés au prix en vigueur au moment de la validation de la commande.

4. Paiement
Le paiement s'effectue en ligne par carte bancaire via un prestataire de paiement sécurisé, ou sur place lors du retrait de la commande, selon les options proposées par l'établissement.

5. Retrait et livraison
Les commandes doivent être retirées à l'heure indiquée par le client lors de la commande. En cas de livraison, le client s'engage à être disponible à l'adresse indiquée. Des frais de livraison peuvent s'appliquer selon la distance.
${name} ne pourra être tenu responsable d'un retard de préparation dû à un afflux exceptionnel de commandes.

6. Annulation et remboursement
Toute demande d'annulation doit être effectuée dans les plus brefs délais en contactant directement l'établissement. Les commandes en cours de préparation ne pourront être annulées.
En cas de problème avéré (produit manquant, erreur de commande), le client peut contacter ${name} pour obtenir un avoir ou un remboursement.

7. Allergènes et informations nutritionnelles
Le client est tenu de signaler toute allergie alimentaire dans le champ "notes" de sa commande. ${name} met tout en œuvre pour informer ses clients, mais ne peut garantir l'absence totale de traces d'allergènes.

8. Droit de rétractation
Conformément à l'article L.221-28 du Code de la consommation, le droit de rétractation ne s'applique pas aux denrées alimentaires périssables.

9. Données personnelles
Les données collectées sont traitées conformément au RGPD. Pour plus d'informations, veuillez consulter nos Mentions Légales.

10. Contact
Pour toute question ou réclamation :
Email : ${restaurant.email || "[Adresse email]"}
Téléphone : ${restaurant.phone || "[Numéro de téléphone]"}

11. Droit applicable
Les présentes conditions sont soumises au droit français. Tout litige sera porté devant les juridictions compétentes.`;
}
