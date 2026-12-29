# PULSE//DJ

Prototype de jeu DJ mobile, autonome et sans dépendance. Il fonctionne dans le navigateur sur Android et iOS et peut être ajouté à l’écran d’accueil comme une PWA.

## Lancer le jeu

Depuis la racine du dépôt :

```bash
python3 -m http.server 8080
```

Ouvre ensuite `http://localhost:8080/dj/` sur ton ordinateur ou ton téléphone. L’audio démarre après un premier toucher, comme le demandent les navigateurs mobiles.

## Ce que contient le prototype

- 6 pads synthétisés : kick, snare, charley, basse, accords et lead.
- 4 pads utilisateur pour importer tes propres fichiers audio.
- Un mixeur avec 5 bus et un contrôle master.
- Une loop station A/B : enregistre 2 mesures (32 pas en doubles croches), superpose les loops et efface-les.
- Un tempo réglable de 70 à 160 BPM.
- 4 gigs progressifs, des sets de 45 secondes et une carrière sauvegardée localement.
- Une manifest PWA et un cache hors-ligne pour l’interface.

Les formats audio importés dépendent du décodage Web Audio du navigateur. Les MP3, WAV, OGG et M4A sont généralement pris en charge selon l’appareil.

## Vérifications

```bash
node --check dj/logic.js
node --check dj/audio.js
node --check dj/app.js
node --check dj/sw.js
node --test tests/dj-logic.test.cjs tests/dj-audio.test.cjs
```

La progression est stockée dans `localStorage` sous la clé `pulse-dj-career-v1`. Les sons importés restent dans la session en cours et ne sont pas envoyés sur un serveur.
