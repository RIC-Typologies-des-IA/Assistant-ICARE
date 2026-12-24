# Configuration produit Assistant ICARE pour pAIllasse

Ce répertoire est la configuration déclarative du produit Assistant ICARE exécuté par le runtime PWA générique pAIllasse.

## Frontière des dépôts

- Le runtime PWA, les moteurs d'inférence, le scoring générique, les expériences, les workflows génériques et la collaboration temps réel appartiennent à [pAIllasse](https://github.com/RIC-Typologies-des-IA/pAIllasse).
- Les prompts ICARE, le référentiel, le guide, l'ontologie, les cinq dimensions du scoring et les ressources méthodologiques restent dans Assistant-ICARE.
- Le logo RIC et l'attribution « Laboratoire IA du RIC » sont fournis par le shell commun pAIllasse. Les titres, textes, libellés et ressources de l'assistant sont déclarés dans `product.json`.

## Ressources et conservation

Les ressources sous `resources/` sont des copies destinées au nouveau runtime. Les fichiers historiques sous `browser/`, `prompt/` et à la racine du dépôt ne sont ni déplacés ni supprimés. Aucune base utilisateur n'est migrée ou modifiée par cette configuration.

Le prompt système actif initial combine le prompt web compact et le guide ICARE. Le prompt agentique historique est conservé comme modèle non actif : il dépend des outils métier de l'ancienne PWA, qui ne sont pas encore portés dans pAIllasse. Le référentiel et l'ontologie sont disponibles comme documents, mais leur recherche automatique et leurs opérations métier ne sont pas encore branchées au dialogue.

Le profil `icare-dimensions` déclare les cinq dimensions I-C-A-R-E. Le moteur de scoring reste générique ; le protocole Lemonade SystemOne peut exécuter ce profil avec un modèle local configuré par l'utilisateur.

Les rôles de collaboration `owner/member` préservent la gouvernance historique ICARE. La capacité de collaboration reste désactivée dans cette première configuration tant que l'interface d'invitation, la sauvegarde/restauration d'identité et la propagation des révocations ne sont pas terminées.

Le workflow historique est conservé et référencé par la configuration. Son branchement aux exécuteurs et à l'interface reste à réaliser.

## Construire la PWA de prévisualisation

Depuis un checkout du runtime pAIllasse :

```sh
PAILLASSE_PRODUCT_DIR=/chemin/vers/Assistant-ICARE/pAIllasse-product npm run build
npm run verify:product-build
```

Le workflow GitHub Actions `paillasse-product-preview.yml` assemble ce produit et publie le dossier `dist/` comme artefact de prévisualisation. Il ne remplace pas le déploiement historique Assistant-ICARE.
