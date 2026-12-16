# ADR 0003 — Noyau métier formel Lean, sans runtime serveur

- Date : 2026-12-16
- Statut : acceptée pour la première tranche d'implémentation
- Complète l'ADR 0002 — application autonome navigateur.

## Décision

ICARE reste une application distribuée par URL et exécutée dans le navigateur.
Aucun serveur applicatif ICARE, runtime Lanes, base distante ou service obligatoire
n'est introduit par cette migration.

Nous adoptons progressivement les pratiques de conception de Lanes : cœur fonctionnel
pur, effets isolés aux frontières, invariants explicites, tests de propriétés et preuves
Lean — sans adopter son runtime serveur ni ajouter Lanes comme dépendance.

Le premier noyau Lean est une bibliothèque de domaine. Elle ne connaît ni les API DOM,
ni IndexedDB, ni les fournisseurs d'inférence. Les moteurs configurés par l'utilisateur
restent des adaptateurs d'exécution indépendants du modèle métier.

## Première tranche livrée

Le contrat de typage des workflows et un modèle minimal de graphe sont décrits en Lean.
Les propriétés suivantes sont prouvées dans le noyau :

- un résultat documentaire (ToolResult) ne peut pas alimenter directement le scoring ;
- le LLM accepte un ToolResult comme contexte ;
- la sortie accepte un ScoreReport ;
- le workflow standard est bien formé ;
- le graphe volontairement invalide reliant un outil au scoring est rejeté.

Le contrat est exporté en JSON par un exécutable Lean et comparé en CI au contrat
utilisé par le moteur JavaScript. Cela évite une divergence silencieuse entre modèle
formel et comportement du navigateur.

## Frontières et étapes suivantes

- Le moteur JavaScript reste le runtime effectif de cette première tranche.
- Les effets navigateur (DOM, stockage, réseau, Web Crypto) restent dans les adaptateurs.
- Les propriétés de sécurité et les machines à états déjà modélisées en TLA+ restent
  vérifiées par TLC ; Lean ne remplace pas ces modèles par simple changement d'outil.
- La compilation et l'exécution WebAssembly du noyau dans un Worker constituent une
  étape distincte, à valider sur les navigateurs cibles avant de déplacer le runtime.
- Les transitions d'expériences, les branches, les suppressions de sous-arbres et la
  persistance locale seront migrées ensuite, avec des tests de conformité avant de
  remplacer toute implémentation JavaScript existante.

## Conséquences

La migration est incrémentale et réversible. Le format JSON des workflows reste
inchangé. Aucun projet ou paramètre utilisateur n'est migré ni réécrit par cette tranche.
