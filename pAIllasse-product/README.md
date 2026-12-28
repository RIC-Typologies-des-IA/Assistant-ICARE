# Configuration produit Assistant ICARE pour pAIllasse

Ce répertoire contient le descripteur déclaratif et les ressources métier du produit Assistant ICARE. Le runtime générique est fourni par [pAIllasse](https://github.com/RIC-Typologies-des-IA/pAIllasse).

## Frontière des dépôts

- **pAIllasse** possède le shell PWA, le stockage générique, les adaptateurs d'inférence, le moteur de scoring, les moteurs d'expérimentation et de workflow, les documents génériques et la collaboration.
- **Assistant-ICARE** possède la méthode ICARE, les prompts, le référentiel, le guide, l'ontologie, les critères I-C-A-R-E, les ressources et les migrations de ses données historiques.
- Le runtime ne doit pas importer ni interpréter de concept métier ICARE.

## Contrat produit

`product.json` suit le contrat `schemaVersion: 1` de `pAIllasse/browser/product.schema.json` et est validé par `browser/src/product-config.js`.

L'identifiant `org.ric.assistant-icare` est conservé : il correspond à l'espace de stockage déjà utilisé par le mécanisme de reprise historique. Il ne doit pas être remplacé par le nom d'affichage du produit.

Les cinq critères de scoring sont déclarés dans `scoring.criteria`. Le moteur ne connaît ni leur nombre ni leur signification. Les prompts intégrés sont déclarés dans `prompts.items` et chargés depuis les ressources de ce répertoire. Les documents et ressources méthodologiques restent ici. Les ressources `content.documents` sont préservées et empaquetées hors ligne, mais le shell actuel n'expose pas encore de navigateur dédié au référentiel produit : l'entrée « Mes documents » ouvre l'éditeur personnel générique. Il ne faut donc pas présenter ces ressources comme une bibliothèque métier déjà consultable. Les métadonnées `presentation` (titres, navigation et principes) sont conservées et validées par le contrat produit ; leur raccordement aux libellés et composants du shell générique est un chantier UI distinct, volontairement séparé des PR de collaboration documentaire actuellement empilées.

Les capacités expérimentales, de workflow, de collaboration et d'annotations restent désactivées tant que leur parcours métier n'a pas été raccordé et validé de bout en bout. Les prompts produit restent consultables et sélectionnables même avant la configuration d'un profil d'inférence ; l'envoi de messages reste naturellement indisponible tant qu'aucun moteur n'est configuré. Le workflow historique est conservé comme ressource et validé contre le moteur générique ; sa mise en production reste distincte de sa simple présence.

## Ressources et conservation

Les ressources sous `resources/` sont des copies destinées au nouveau runtime. Les fichiers historiques sous `browser/`, `prompt/` et à la racine du dépôt ne sont ni déplacés ni supprimés par cette configuration. La reprise des bases utilisateur historiques n'est pas exécutée par le descripteur.

La migration de `icare-browser`, des préférences locales et des personnalisations historiques est portée par `legacy-migration.js` dans ce dépôt. Elle est opportuniste : elle reprend la base historique uniquement si celle-ci est déjà accessible depuis l'origine de publication courante. Aucun mécanisme de compatibilité inter-domaines, de redirection ou d'export/import entre anciennes et nouvelles origines n'est prévu. Si la base historique n'est pas présente, le produit démarre normalement avec un espace neuf ; l'absence de reprise n'est pas un blocage de publication. Quand la source est accessible, l'adaptateur utilise les primitives génériques de pAIllasse : ouverture historique en lecture seule, comptage par produit et import atomique avec marqueur. La source historique n'est jamais supprimée ; les conflits bloquent la reprise plutôt que d'écraser les données. Les tests vérifient l'idempotence, la conservation des payloads et des credentials chiffrés, ainsi que la préservation des préférences locales. Le runtime générique ne connaît ni le nom `icare-browser`, ni les magasins ICARE, ni leurs clés.

## Validation et prévisualisation

Le module `extension.js` enregistre l'adaptateur de stockage. Il est bundlé explicitement par le workflow de prévisualisation, puis chargé avant le runtime ; il n'est jamais référencé ni exécuté depuis `product.json`.

Le workflow `.github/workflows/paillasse-product-preview.yml` :

1. récupère le runtime depuis `pAIllasse/main` ;
2. valide le descripteur avec le validateur réellement livré par ce runtime ;
3. vérifie les ressources et le workflow historique avec les contrats génériques ;
4. exécute les tests et contrôles du runtime ;
5. construit la PWA et assemble les ressources ICARE dans un artefact de prévisualisation.

Pour ouvrir l'artefact, ouvrir `assistant-icare.html`. Cette entrée sélectionne le descripteur ICARE, charge l'extension approuvée avant le runtime et ajoute l'extension, le descripteur et ses ressources au précache du Service Worker. La première ouverture doit être effectuée en ligne afin que le Service Worker installe ce précache.

Cette prévisualisation prépare le produit ICARE sur le runtime pAIllasse. La migration historique est facultative et couverte par des bases synthétiques en CI ; elle ne conditionne pas la publication. Aucun maintien de l'ancienne origine ou de l'ancien domaine n'est recherché.
