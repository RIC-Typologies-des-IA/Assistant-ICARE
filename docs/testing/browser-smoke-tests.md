# Stratégie de smoke tests du client ICARE

Les smoke tests sont des parcours de bout en bout exécutés dans Chromium avec Playwright. Ils vérifient le comportement réellement visible par l'utilisateur, les appels réseau simulés, les transitions d'état et la persistance navigateur. Ils complètent les tests unitaires : ils ne les remplacent pas.

Bombadil ajoute une exploration property-based de l'interface : il génère des séquences d'actions et de valeurs, explore les changements de viewport et vérifie des invariants à chaque état observé. Il complète les scénarios Playwright déterministes ; il ne les remplace pas.

## Règle obligatoire pour chaque évolution

Toute PR qui ajoute, modifie ou retire un comportement utilisateur doit faire évoluer les smoke tests dans la même PR.

Le changement de test doit couvrir au minimum :
1. le parcours nominal complet de la fonctionnalité, depuis l'interface jusqu'au résultat observable ;
2. les états persistés et leur restauration après rechargement, si la fonctionnalité conserve des données ;
3. les erreurs, entrées invalides, refus et états limites pertinents ;
4. les permissions, secrets, cookies et frontières réseau concernés ;
5. les variantes d'environnement ou de rôle affectées (autonome/entreprise, desktop/mobile, etc.).

Une PR qui ne nécessite réellement aucun nouveau scénario doit l'expliquer dans sa description. Une modification de sélecteur ou une assertion purement cosmétique ne remplace pas un scénario fonctionnel.

## Couverture de référence

Le fichier `browser/test/smoke.mjs` est le parcours intégré principal. Il doit conserver une couverture représentative de :

- démarrage, premier projet, changement de projet et annulation de création ;
- configuration autonome : fournisseur, URL, modèle, clé, découverte et test ;
- configuration entreprise : URL HTTPS, récupération des modèles texte et audio, routage, cookies SSO sans clé fournisseur, validation des erreurs ;
- bascule autonome/entreprise et restauration de la configuration après rechargement ;
- envoi et rendu Markdown sécurisé, contexte méthodologique et historique ;
- persistance IndexedDB, propositions, statuts, progression et rejeu temporel ;
- export/import isolé par projet et conservation de la provenance ;
- navigation, disposition responsive, volet projets et thèmes clair/sombre ;
- mise à jour PWA lorsque le changement touche le cycle de vie ou le cache.

Les endpoints externes doivent être simulés de façon déterministe. Les tests ne doivent jamais dépendre d'une clé réelle, d'un compte d'entreprise, d'un service distant ou d'un modèle téléchargé.

## Exploration Bombadil

La spécification `browser/test/bombadil.spec.ts` conserve les propriétés et les générateurs d'actions navigateur par défaut de Bombadil, puis ajoute deux invariants ICARE :

- le document ne déborde pas horizontalement du viewport (les panneaux internes peuvent défiler) ;
- lorsque le graphe du workflow et le panneau de commentaires sont tous deux visibles, leurs zones ne se chevauchent pas.

Le runner `browser/test/bombadil.mjs` démarre un serveur HTTP local éphémère sur le contenu de `browser/`, lance une campagne headless bornée et ferme le serveur à la fin. Il n'utilise ni compte, ni secret, ni service externe. Les interactions destructrices éventuelles restent confinées au contexte navigateur temporaire de Bombadil ; aucune donnée de production ne doit être utilisée.

Installation et exécution locales, depuis `browser/` :

```sh
npm install --no-save playwright @bytecodealliance/jco@1.40.0 parse5@7.3.0 @antithesishq/bombadil@0.8.1
npx playwright install chromium
npm run build:vendor
npm run build:components
npm run test:bombadil
```

La campagne CI est limitée à 90 secondes de fuzzing et 20 secondes par exécution. Les traces sont publiées comme artefact GitHub Actions pendant sept jours, y compris en cas d'échec, pour permettre leur inspection et leur reproduction. Un run sans violation n'est pas une preuve de correction ; une violation doit être triée avant de modifier ou d'assouplir une propriété.

## Exécution locale des tests déterministes

Depuis le dossier `browser/` après installation de Playwright et de Chromium :

```bash
node --test test/*.test.js
node test/smoke.mjs
node test/pwa-update.mjs
node --test ../enterprise-gateway/test/*.test.mjs
```

La CI exécute ces contrôles sur chaque pull request, même lorsque les changements ne concernent pas directement le dossier `browser/`, afin d'éviter qu'une évolution transversale contourne les parcours critiques.
