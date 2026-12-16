/* Service worker minimal de SnackFlow.
   Rend l'application installable (PWA) sans mettre de pages en cache :
   toutes les requêtes passent par le réseau, donc aucune version périmée
   ne reste bloquée chez les clients après une mise à jour. */
self.addEventListener('install', function () {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});
