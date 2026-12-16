// Utility pour jouer le son de notification
let notificationAudio: HTMLAudioElement | null = null;

export function playNotificationSound() {
  try {
    // Si on a déjà créé l'audio, on le réutilise
    if (notificationAudio) {
      notificationAudio.currentTime = 0;
      notificationAudio.play().catch(err => {
        console.error('Erreur lors de la lecture du son:', err);
      });
      return;
    }

    // Créer l'élément audio
    notificationAudio = new Audio('/sounds/notification.mp3');
    notificationAudio.volume = 0.8;
    
    notificationAudio.play().catch(err => {
      console.error('Erreur lors de la lecture du son:', err);
      // Si le fichier MP3 n'existe pas, on crée un son synthétique
      playSyntheticNotificationSound();
    });
  } catch (error) {
    console.error('Erreur lors de la création du son:', error);
    // Fallback sur un son synthétique
    playSyntheticNotificationSound();
  }
}

// Son de notification synthétique avec Web Audio API (fallback)
function playSyntheticNotificationSound() {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    // Créer un son de cloche en jouant plusieurs fréquences
    const frequencies = [800, 1000, 1200];
    const duration = 0.3;
    
    frequencies.forEach((freq, index) => {
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = freq;
      oscillator.type = 'sine';
      
      // Envelope pour un son de cloche
      const startTime = audioContext.currentTime + (index * 0.1);
      gainNode.gain.setValueAtTime(0, startTime);
      gainNode.gain.linearRampToValueAtTime(0.3, startTime + 0.01);
      gainNode.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
      
      oscillator.start(startTime);
      oscillator.stop(startTime + duration);
    });
  } catch (error) {
    console.error('Erreur lors de la création du son synthétique:', error);
  }
}

// Fonction pour faire vibrer l'appareil (si supporté sur mobile)
export function vibrate() {
  if ('vibrate' in navigator) {
    // Pattern: vibrer 200ms, pause 100ms, vibrer 200ms
    navigator.vibrate([200, 100, 200]);
  }
}

// Fonction complète de notification (son + vibration)
export function notifyNewOrder() {
  playNotificationSound();
  vibrate();
}
