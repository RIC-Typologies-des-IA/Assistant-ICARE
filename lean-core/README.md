# Noyau formel Lean d'ICARE

Ce paquet est une bibliothèque Lean 4 pure. Il ne dépend pas de Lanes, ne démarre
aucun serveur et n'introduit aucun service à déployer. Il formalise progressivement
les contrats métier exécutés par le client navigateur.

## Modèle de workflow

- `IcareCore/Workflow/Types.lean` décrit les types de nœuds et de données.
- `IcareCore/Workflow/Graph.lean` décrit les références de données et les arêtes
  de contrôle. Le modèle prend en compte les champs existants : `next`, `onTrue`,
  `onFalse` et `onError`.
- Les règles de routage sont pures : les branches explicites ont priorité sur
  `next`, les branches true/false retombent sur `next` en l'absence de destination
  dédiée, les tableaux `next` respectent l'ordre des candidats et ignorent les destinations
  dont le `when` évalué est faux, et une erreur sans `onError` termine le workflow
  comme dans le runtime JS. Les étapes désactivées utilisent elles aussi la sélection
  ordonnée des destinations.
- `IcareCore/Workflow/Proofs.lean` vérifie les propriétés de compatibilité,
  le workflow standard, les destinations de branches et les règles de routage.

## Expériences et suppressions de sous-arbres

- `IcareCore/Experiments.lean` projette les identifiants de branches, les parents,
  les tours sources et les exécutions.
- `IcareCore/Conversation.lean` formalise les références de tours et la fermeture
  transitive des branches supprimées : une branche est supprimée si son tour source
  disparaît, ou si sa branche parente a déjà été supprimée. La fonction `splitLaneAt`
  sépare une branche linéaire en préfixe conservé et suffixe supprimé à partir du
  premier tour sélectionné ; les preuves garantissent la reconstruction de l'ordre
  initial, la présence du tour sélectionné en tête du suffixe et son absence du préfixe.
- Les preuves couvrent la propagation aux descendants, la suppression des runs
  associés et la conservation des branches de premier niveau dont le point de
  bifurcation survit.
- Les tests JavaScript couvrent les suppressions réelles : suffixe de conversation,
  forks descendants, exécutions associées et préservation exacte des snapshots et
  traces des branches indépendantes.

## Persistance locale et contrat de stockage

`IcareCore/Persistence.lean` formalise la disposition IndexedDB déjà utilisée :
base `icare-browser`, version `1`, magasins `projects`, `turns`, `settings`,
clés `id` et index `projectId` sur `turns`.

Le contrat est exporté par Lean dans `browser/workflow-contracts.json` et comparé
en CI à `STORAGE_SCHEMA` dans `browser/storage.js`. Cette extraction rend le
schéma existant explicite et testable ; elle ne provoque aucune mise à niveau de la
base et ne change ni sa version ni ses magasins. Un test de round-trip vérifie
également que les snapshots de configuration, paramètres, traces, documents,
messages et champs d'extension opaques restent inchangés.

## Compatibilité des données — règle impérative

Le modèle Lean est une représentation interne de vérification, pas un nouveau format
de persistance. Il normalise notamment le champ JavaScript `next` (qui peut être
une chaîne ou une liste) en liste interne, sans demander de réécrire le JSON stocké.

Aucun changement n'est apporté à `schemaVersion: 1`, aux propriétés des étapes,
aux clés de stockage, aux projets, aux expériences, aux paramètres des utilisateurs
ou aux données déjà enregistrées. Les champs historiques restent lus et écrits par
le code navigateur existant. Toute évolution qui nécessiterait une migration de
données devra être isolée dans une proposition séparée, avec justification,
stratégie de compatibilité, sauvegarde et tests de non-régression, et ne sera pas
appliquée sans décision explicite.

Le choix d'un moteur d'inférence, local ou distant, reste une configuration
d'exécution du client et ne modifie pas le contrat métier du nœud.

## Vérification locale

Depuis ce dossier :

    lake build
    lake exe icareContracts

Le navigateur continue d'exécuter le moteur JavaScript existant. Aucun remplacement
du runtime ne sera effectué avant une conformité démontrée par tests et, le cas
échéant, validation du portage WebAssembly dans un Worker.
