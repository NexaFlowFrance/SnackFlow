import { useEffect, useState } from 'react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Check, Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallPrompt, setShowInstallPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // Détecter iOS
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
    setIsIOS(ios);

    // Détecter mobile (pas desktop)
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    
    // Ne pas proposer l'installation sur desktop
    if (!isMobile) return;

    // Vérifier si déjà installé
    const standalone = window.matchMedia('(display-mode: standalone)').matches || 
                      (window.navigator as any).standalone === true;
    setIsStandalone(standalone);

    // Écouter l'événement beforeinstallprompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      
      // Ne pas afficher si déjà installé ou si l'utilisateur a déjà refusé
      const hasDeclined = localStorage.getItem('pwa-install-declined');
      if (!standalone && !hasDeclined) {
        // Attendre 5 secondes avant d'afficher le prompt
        setTimeout(() => setShowInstallPrompt(true), 5000);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === 'accepted') {
      console.log('PWA installée');
    } else {
      localStorage.setItem('pwa-install-declined', Date.now().toString());
    }

    setDeferredPrompt(null);
    setShowInstallPrompt(false);
  };

  const handleDismiss = () => {
    setShowInstallPrompt(false);
    localStorage.setItem('pwa-install-declined', Date.now().toString());
  };

  // Ne rien afficher si déjà installé
  if (isStandalone) return null;

  // Prompt pour iOS
  if (isIOS && !isStandalone) {
    return (
      <Dialog open={showInstallPrompt} onOpenChange={setShowInstallPrompt}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Installer SnackFlow</DialogTitle>
            <DialogDescription>
              Installez SnackFlow sur votre iPhone pour une meilleure expérience
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Pour installer cette app sur votre appareil iOS :
            </p>
            <ol className="text-sm space-y-2 list-decimal list-inside">
              <li>Appuyez sur le bouton <strong>Partager</strong> (icône carrée avec flèche)</li>
              <li>Faites défiler et appuyez sur <strong>"Sur l'écran d'accueil"</strong></li>
              <li>Appuyez sur <strong>Ajouter</strong></li>
            </ol>
            <Button
              variant="outline"
              onClick={() => setShowInstallPrompt(false)}
              className="w-full"
            >
              Compris
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  // Prompt pour Android/Desktop
  if (deferredPrompt && showInstallPrompt) {
    return (
      <Dialog open={showInstallPrompt} onOpenChange={setShowInstallPrompt}>
        <DialogContent className="sm:max-w-md">
          <button
            onClick={handleDismiss}
            className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none"
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Fermer</span>
          </button>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Download className="h-5 w-5 text-primary" />
              Installer SnackFlow
            </DialogTitle>
            <DialogDescription>
              Installez l'application pour un accès rapide et une meilleure expérience
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <ul className="text-sm space-y-2">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>Accès instantané depuis votre écran d'accueil</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>Fonctionne hors ligne</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>Notifications de vos commandes</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>Expérience optimisée mobile</span>
              </li>
            </ul>
            <div className="flex gap-2">
              <Button
                onClick={handleInstallClick}
                className="flex-1"
              >
                <Download className="h-4 w-4 mr-2" />
                Installer
              </Button>
              <Button
                variant="outline"
                onClick={handleDismiss}
              >
                Plus tard
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return null;
}
