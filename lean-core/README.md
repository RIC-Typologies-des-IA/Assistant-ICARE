# Noyau formel Lean d'ICARE

Ce paquet est une bibliothèque Lean 4 pure. Il ne dépend pas de Lanes, ne démarre
aucun serveur et n'introduit aucun service à déployer. Il formalise progressivement
les contrats métier exécutés par le client navigateur.

## Première tranche

- Le contrat de typage des nœuds de workflow est défini dans
  IcareCore/Workflow/Types.lean.
- Les dépendances de données, les transitions et la bonne formation d'un graphe
  sont décrites dans IcareCore/Workflow/Graph.lean.
- Les propriétés de compatibilité et le workflow standard sont vérifiés par le
  noyau de preuve Lean dans IcareCore/Workflow/Proofs.lean.
- lake exe icareContracts exporte le contrat canonique sous forme JSON.
  Le fichier browser/workflow-contracts.json est sa représentation publiée ;
  la CI vérifie qu'il est toujours à jour et que le moteur JavaScript respecte
  exactement les mêmes entrées et sorties.

Le modèle distingue le type d'une étape de son exécuteur concret.
Le choix d'un moteur d'inférence, local ou distant, reste une configuration
d'exécution du client et ne modifie pas le contrat métier du nœud.

## Vérification locale

Depuis ce dossier :

    lake build
    lake exe icareContracts

Pour régénérer le contrat navigateur depuis la racine du dépôt :

    cd lean-core
    lake exe icareContracts | jq . > ../browser/workflow-contracts.json

Le noyau est compilé et ses théorèmes vérifiés dans la CI. Le navigateur continue
pour l'instant d'exécuter le moteur JavaScript existant : cette première tranche
établit une frontière formelle et une conformité vérifiée avant tout portage
supplémentaire en WebAssembly.
