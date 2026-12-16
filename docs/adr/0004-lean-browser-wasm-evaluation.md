# ADR 0004 — Évaluation d'une exécution Lean/WebAssembly dans le navigateur

- Date : 2026-12-16
- Statut : évaluation technique ; aucune dépendance d'exécution adoptée

## Contexte

ICARE est une application statique exécutée dans le navigateur. Le moteur JavaScript
reste le runtime de production pendant la migration formelle. L'étape WebAssembly
ne doit introduire ni serveur applicatif, ni service distant, ni migration du stockage.

Le noyau Lean est actuellement un modèle pur de contrats et d'invariants. Le besoin
éventuel est d'exécuter quelques fonctions métier pures dans un Worker navigateur,
sans déplacer le DOM, IndexedDB, le réseau ou les fournisseurs d'inférence dans Lean.

## Candidat étudié : Lean VIR

Le dépôt officiel `leanprover/lean-vir` est le candidat le plus proche de ce besoin.
Il exécute des déclarations Lean sélectionnées dans le navigateur au moyen de
l'interpréteur IR de Lean compilé en `wasm32-wasip1`. Il empaquette l'IR des modules ;
ce n'est pas un compilateur général transformant n'importe quel programme Lean en
un module Wasm autonome.

Le flux d'intégration documenté consiste à marquer des fonctions exportées,
construire un paquet de ressources avec Lake et appeler les fonctions depuis
JavaScript. Le projet fournit une API d'interopérabilité minimale officiellement
supportée. En revanche, la conversion automatique des records et types inductifs,
les aides DOM/React et les codecs JSON sûrs restent expérimentaux ou hors du
périmètre supporté.

## Conséquence pour ICARE

Une expérimentation doit se limiter à des fonctions pures, déterministes, avec une
frontière d'interopérabilité simple et explicite. Les effets restent en JavaScript :
DOM, IndexedDB, réseau, appels aux moteurs d'inférence, horodatage et génération
d'identifiants.

Le Worker éventuel reçoit une requête sérialisée par l'adaptateur navigateur et
renvoie un résultat. Le protocole devra être testé sur les navigateurs cibles,
avec annulation, erreurs, délais, taille du runtime, coût de démarrage, mémoire,
performances et comportement hors-ligne. Le format persistant actuel n'est pas
un protocole de migration : les données existantes seront adaptées à la frontière
en mémoire, sans réécriture sur disque.

## Décision actuelle

Aucune dépendance `lean_vir`, aucun Worker et aucun artefact Wasm ne sont ajoutés
dans cette PR. La version Lean utilisée par le noyau et la version du runtime VIR
doivent être explicitement compatibles ; le support de l'API et des codecs varie
selon les versions. Il faut d'abord produire un spike séparé qui compile et exécute
une fonction pure minimale avec la version exacte du toolchain ICARE.

La migration de runtime ne sera envisagée qu'après comparaison de résultats
JavaScript/Lean sur les mêmes fixtures et démonstration de non-régression. Tant que
ce seuil n'est pas atteint, le runtime JS existant reste la référence.

## Références techniques

- Lean VIR : https://github.com/leanprover/lean-vir
- Périmètre officiellement supporté : https://github.com/leanprover/lean-vir/blob/main/docs/SUPPORT.md
- Guide d'intégration navigateur : https://github.com/leanprover/lean-vir/blob/main/docs/guides/EMBEDDED_RESOURCES.md
- Guide des frontières de données : https://github.com/leanprover/lean-vir/blob/main/docs/guides/DATA_BOUNDARIES.md
