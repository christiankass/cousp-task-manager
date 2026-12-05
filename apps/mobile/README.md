# COUSP Task — application mobile (Expo)

Application Android / iOS pour les agents et responsables : connexion, accueil, mes tâches,
fiche tâche (démarrer, mettre en attente, soumettre, valider / demander des corrections),
commentaires, photos jointes, notifications (dans l'appli et push), langue FR/EN.

Depuis décembre 2026 :

- **Nouvelle tâche** (bouton en haut de « Mes tâches » et sur l'accueil, pour les comptes qui ont le droit
  de créer des tâches) : titre, structure, type, priorité, échéance, responsable et collaborateurs.
- **Attribuer une tâche** depuis sa fiche (rubrique « Équipe ») : ajouter un collaborateur ou confier la
  responsabilité à quelqu'un d'autre (gestionnaire de la structure, ou responsable qui délègue).
- **Missions** (nouvel onglet) : missions dont on est chef ou membre, fiche mission, envoi du rapport par le
  chef de mission (il part en validation comme une tâche soumise).
- **Position de la mission** : au moment d'envoyer le rapport, le chef de mission peut joindre sa position
  actuelle. C'est facultatif, désactivé par défaut, demandé une seule fois (pas de suivi en continu ni en
  arrière-plan), et le téléphone demande l'autorisation.

## Lancer en développement

```bash
cd apps/mobile
npm install
# Adresse de l'API (par défaut http://10.0.2.2:8000/api/v1 = émulateur Android → machine hôte)
EXPO_PUBLIC_API_URL=http://192.168.1.20:8000/api/v1 npx expo start
```

Scannez le QR code avec l'application **Expo Go** (même réseau Wi-Fi que l'ordinateur qui fait tourner l'API).

## Notifications push

Le téléphone envoie son jeton Expo à `POST /api/v1/devices` après la connexion ; le serveur
l'utilise pour chaque notification de tâche (`PUSH_NOTIFICATIONS=true`). Les notifications
push ne fonctionnent que sur un vrai téléphone. Pour une version installable (APK / TestFlight),
créer un projet EAS (`eas init`) : son `projectId` est ajouté à `app.json` automatiquement.

## Vérifications

```bash
npm run typecheck
```
