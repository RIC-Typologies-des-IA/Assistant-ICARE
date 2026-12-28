# Configuration produit Assistant ICARE pour pAIllasse

Ce répertoire contient le descripteur déclaratif et les ressources métier du produit Assistant ICARE. Le runtime générique est fourni par [pAIllasse](https://github.com/RIC-Typologies-des-IA/pAIllasse).

## Frontière des dépôts

- **pAIllasse** possède le shell PWA, le stockage générique, les adaptateurs d'inférence, le moteur de scoring, les moteurs d'expérimentation et de workflow, les documents génériques et la collaboration.
- **Assistant-ICARE** possède la méthode ICARE, les prompts, le référentiel, le guide, l'ontologie, les critères I-C-A-R-E, les ressources et les migrations de ses données historiques.
- Le runtime ne doit pas importer ni interpréter de concept métier ICARE.

## Contrat produit

`product.json` suit le contrat `schemaVersion: 1` de `pAIllasse/browser/product.schema.json` et est validé par `browser/src/product-config.js`.

L'identifiant `org.ric.assistant-icare` est conservé : il correspond à l'espace de stockage déjà utilisé par le mécanisme de reprise historique. Il ne doit pas être remplacé par le nom d'affichage du produit.

Les cinq critères de scoring sont déclarés dans `scoring.criteria`. Le moteur ne connaît ni leur nombre ni leur signification. Les prompts intégrés sont déclarés dans `prompts.items` et chargés depuis les ressources de ce répertoire. Les documents et ressources méthodologiques restent ici.

Les capacités expérimentales, de workflow, de collaboration et d'annotations restent désactivées tant que leur parcours métier n'a pas été raccordé et validé de bout en bout. Le workflow historique est conservé comme ressource et validé contre le moteur générique ; sa mise en production reste distincte de sa simple présence.

## Ressources et conservation

Les ressources sous `resources/` sont des copies destinées au nouveau runtime. Les fichiers historiques sous `browser/`, `prompt/` et à la racine du dépôt ne sont ni déplacés ni supprimés par cette configuration. La reprise des bases utilisateur historiques n'est pas exécutée par le descripteur.

La migration de `icare-browser`, des préférences locales et des personnalisations historiques doit être implémentée dans Assistant-ICARE. pAIllasse ne doit fournir que des primitives génériques de lecture historique, de stockage, de chiffrement et de marqueurs de migration.

## Validation et prévisualisation

Le workflow `.github/workflows/paillasse-product-preview.yml` :

1. récupère le runtime depuis `pAIllasse/main` ;
2. valide le descripteur avec le validateur réellement livré par ce runtime ;
3. vérifie les ressources et le workflow historique avec les contrats génériques ;
4. exécute les tests et contrôles du runtime ;
5. construit la PWA et assemble les ressources ICARE dans un artefact de prévisualisation.

Pour ouvrir l'artefact, charger l'index avec le paramètre :

```text
?product=./products/assistant-icare/product.json
```

Cette prévisualisation ne remplace pas le déploiement historique Assistant-ICARE et ne migre aucune donnée utilisateur.
