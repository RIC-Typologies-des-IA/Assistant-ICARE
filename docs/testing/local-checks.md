# Vérifications locales ICARE

Le script `scripts/check-local.sh` reproduit les contrôles des workflows GitHub Actions du dépôt : navigateur, publication Pages, runtime Pi, modèles formels TLA+ et construction de la VM NixOS.

## Prérequis

- Linux ou macOS avec Bash.
- Node.js **24 ou supérieur** et npm.
- Python 3 (validation JSON).
- Java 21 ou supérieur pour TLC.
- `curl` pour télécharger automatiquement TLA+ tools 1.8.0 si le JAR n'est pas déjà présent.
- Nix avec la prise en charge des flakes pour reproduire le job de construction de la VM.
- Pour Chromium, les bibliothèques système attendues par Playwright. Sur une machine Linux vierge, `npx playwright install --with-deps chromium` peut être nécessaire (cette commande peut demander les droits administrateur).

## Lancer tous les contrôles

Depuis la racine du dépôt :

```bash
bash scripts/check-local.sh
```

C'est le profil complet : il installe les dépendances de test, reconstruit les ressources du navigateur et les composants WASM, exécute les validations statiques et tous les tests automatisés, vérifie les modèles TLA+, puis construit la VM NixOS/QEMU.

Le premier passage peut être long : téléchargements npm, navigateur Chromium, JAR TLA+ et dépendances Nix. Les passages suivants réutilisent les caches npm, Playwright et Nix. Les dépendances npm sont installées dans les répertoires concernés ; aucun secret ou service distant ICARE n'est nécessaire pour les tests automatisés.

## Profils ciblés

```bash
bash scripts/check-local.sh --browser
bash scripts/check-local.sh --runtime
bash scripts/check-local.sh --formal
bash scripts/check-local.sh --no-nix
```

- `--browser` : installation/build browser, contrôles des modules et artefacts Pages, tests Node, WASM, smoke tests Chromium/PWA et tests Enterprise Gateway.
- `--runtime` : installation des dépendances Pi, `npm test`, syntaxe du lanceur et du serveur.
- `--formal` : les trois vérifications TLC (suppression récursive, accès projet, forêts de conversations/configurations).
- `--no-nix` : profil complet sauf la construction de la VM, souvent la partie la plus coûteuse.

Les profils ciblés ne prétendent pas valider les autres workflows. Pour une validation avant PR aussi proche que possible de GitHub Actions, utiliser le profil complet sans option.

## Logs et limites

Chaque exécution écrit un journal horodaté dans `.artifacts/local-checks/`, avec le temps de chaque étape. Ce répertoire est un artefact local et n'a pas vocation à être commité.

Ces contrôles reproduisent les jobs automatisés, pas les tests matériels ou de déploiement : ils ne démarrent pas Lemonade, ne téléchargent pas de modèle LLM, ne valident pas un NPU, ne déploient pas GitHub Pages et ne remplacent pas un test sur une vraie machine Linux/QEMU. Le job TLC nécessite Java ; le build de VM nécessite Nix et peut consommer beaucoup de temps et d'espace disque.
