# ADR 0003 — Noyau métier formel Lean, sans runtime serveur

- Date : 2026-12-16
- Statut : acceptée pour une migration incrémentale, sans migration des données
- Complète l'ADR 0002 — application autonome navigateur.

## Décision

ICARE reste une application distribuée par URL et exécutée dans le navigateur.
Aucun serveur applicatif ICARE, runtime Lanes, base distante ou service obligatoire
n'est introduit par cette migration.

Nous adoptons progressivement les pratiques de conception de Lanes : cœur fonctionnel
pur, effets isolés aux frontières, invariants explicites, tests de propriétés et preuves
Lean — sans adopter son runtime serveur ni ajouter Lanes comme dépendance.

Le noyau Lean est une bibliothèque de domaine. Il ne connaît ni les API DOM,
ni le stockage navigateur, ni les fournisseurs d'inférence. Les moteurs configurés
par l'utilisateur restent des adaptateurs d'exécution indépendants du modèle métier.

## Modèle formel livré à ce stade

Le contrat de typage des workflows et un modèle de graphe sont décrits en Lean.
Les propriétés prouvées couvrent la compatibilité des entrées/sorties, la bonne
formation du workflow standard, le rejet d'une connexion de données incompatible
et le rejet d'une branche d'erreur dont la destination n'existe pas.

Le modèle inclut les arêtes de contrôle existantes `next`, `onTrue`, `onFalse`
et `onError`, ainsi que les règles pures de routage. Il formalise aussi la fermeture
récursive des branches supprimées et les références d'exécutions associées. Des
tests navigateur vérifient que la suppression d'un sous-arbre ne touche pas aux
forks antérieurs ni aux snapshots/traces des branches indépendantes. Le champ JavaScript `next`, qui accepte aujourd'hui une chaîne ou
une liste, est normalisé en liste uniquement dans le modèle Lean interne. Les
références de données (`input`, `include`) restent distinctes des arêtes de contrôle.

Le contrat de types est exporté en JSON par Lean et comparé en CI au contrat
utilisé par le moteur JavaScript. Cette vérification empêche une divergence
silencieuse entre le noyau formel et le navigateur.

## Règle de préservation des données

**Aucun changement de format ni aucune migration de données utilisateurs ne sont
autorisés implicitement par ce chantier.**

En particulier, les formats JSON existants, `schemaVersion: 1`, les clés de
stockage local, les structures de projets et d'expériences, les configurations
des fournisseurs et moteurs, les paramètres, les traces et les données de travail
existantes doivent rester lisibles et conservés tels quels.

Lean doit s'adapter à ces contrats existants. Une représentation interne différente
est acceptable uniquement si elle est sans effet sur les données sérialisées et
si les tests démontrent la conservation aller-retour.

Si une évolution exige réellement une migration, elle fera l'objet d'une proposition
séparée exposant : la limitation actuelle, les données concernées, les risques,
les alternatives sans migration, la compatibilité de lecture/écriture et le plan
de sauvegarde/retour arrière. Aucune transformation ne sera mise en œuvre avant
une décision explicite de l'utilisateur.

## Frontières et étapes suivantes

- Le moteur JavaScript reste le runtime effectif tant que la parité complète n'est
  pas démontrée.
- Les effets navigateur (DOM, stockage, réseau, Web Crypto) restent dans les adaptateurs.
- Les modèles TLA+ existants continuent d'être vérifiés par TLC ; Lean ne les remplace
  pas par simple changement d'outil.
- La suite porte sur la sémantique des transitions et des expériences, puis sur les
  invariants de suppression de sous-arbres et de persistance locale.
- La compilation/exécution WebAssembly dans un Worker est une étape distincte,
  à valider sur les navigateurs cibles avant tout déplacement du runtime.

## Conséquences

La migration est incrémentale, réversible et sans changement de schéma par défaut.
Le stockage local existant reste la source de vérité des données de l'utilisateur.
