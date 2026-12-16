# Noyau formel Lean d'ICARE

Ce paquet est une bibliothèque Lean 4 pure. Il ne dépend pas de Lanes, ne démarre
aucun serveur et n'introduit aucun service à déployer. Il formalise progressivement
les contrats métier exécutés par le client navigateur.

## Modèle de workflow

- `IcareCore/Workflow/Types.lean` décrit les types de nœuds et de données.
- `IcareCore/Workflow/Graph.lean` décrit les références de données et les arêtes
  de contrôle. Le modèle prend en compte les champs déjà présents dans les workflows
  ICARE : `next`, `onTrue`, `onFalse` et `onError`.
- `IcareCore/Workflow/Proofs.lean` vérifie les propriétés de compatibilité, le
  workflow standard et le rejet d'une branche d'erreur qui cible une étape absente.
- `lake exe icareContracts` exporte le contrat de typage canonique en JSON.
  La CI compare cette sortie au contrat utilisé par le navigateur.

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

Pour régénérer le contrat navigateur depuis la racine du dépôt :

    cd lean-core
    lake exe icareContracts | jq . > ../browser/workflow-contracts.json

Le navigateur continue d'exécuter le moteur JavaScript existant. Aucun remplacement
du runtime ne sera effectué avant une conformité démontrée par tests et, le cas
échéant, validation du portage WebAssembly dans un Worker.
