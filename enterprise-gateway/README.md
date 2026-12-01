# ICARE Enterprise Gateway

Le gateway est un service distant administré par l'organisation. Dans ICARE Browser, l'utilisateur ne renseigne que son URL ; les clés fournisseurs restent sur le serveur et ne sont jamais envoyées au navigateur.

## Contrat

Le gateway expose une façade compatible OpenAI :
- `GET /v1/models`
- `POST /v1/chat/completions`
- `POST /v1/audio/transcriptions`
- `GET /v1/icare/config` (modèles par défaut visibles pour l'identité authentifiée)

Les identifiants de modèles visibles par le navigateur sont des alias administrés. Chaque alias est associé côté serveur à un fournisseur, un modèle amont, une URL HTTPS fixe et une variable d'environnement contenant la clé API. Le client ne peut jamais choisir une URL amont ni transmettre une clé fournisseur.

## Déploiement

Prérequis : Node.js 22 ou supérieur, un reverse proxy TLS et un fournisseur d'identité d'entreprise.

1. Copier `config.example.json` vers `config.json`.
2. Adapter les origines exactes autorisées et les modèles publiés.
3. Injecter les clés API dans l'environnement du service (par exemple `ICARE_OPENAI_API_KEY`) depuis le gestionnaire de secrets de l'entreprise. Ne pas les mettre dans le fichier de configuration, l'image du conteneur ou le dépôt.
4. Lancer `npm start` avec `ICARE_GATEWAY_CONFIG=/etc/icare-gateway/config.json`.
5. Conserver le service lié à `127.0.0.1` derrière un reverse proxy HTTPS. Ne pas l'exposer directement sur Internet.
6. Configurer le reverse proxy pour authentifier chaque requête avec le fournisseur d'identité de l'entreprise, supprimer toute valeur entrante du header d'identité, puis injecter lui-même `X-ICARE-Authenticated-User` (et éventuellement les groupes). Le service refuse les requêtes sans cette identité.
7. Faire passer les tests avec `npm test` et vérifier les règles de pare-feu, TLS, CORS et les journaux du reverse proxy.

Exemple de principe Nginx (à adapter à l'IdP et à son module d'authentification) :

```nginx
location / {
  error_page 418 = @icare_cors_preflight;
  if ($request_method = OPTIONS) { return 418; }
  auth_request /oauth2/auth;
  auth_request_set $icare_user $upstream_http_x_auth_request_user;
  proxy_set_header X-ICARE-Authenticated-User $icare_user;
  proxy_set_header X-ICARE-Authenticated-Groups $upstream_http_x_auth_request_groups;
  proxy_set_header X-Forwarded-For $remote_addr;
  proxy_pass http://127.0.0.1:8787;
}
location @icare_cors_preflight {
  proxy_pass http://127.0.0.1:8787;
}
```

Le proxy doit authentifier réellement la session (OIDC/SAML via un composant éprouvé), écraser les headers d'identité et de groupes reçus du client, injecter les valeurs issues de l'IdP et empêcher tout accès réseau direct au port du gateway. Les requêtes OPTIONS de pré-vol CORS doivent être traitées sans authentification, mais aucune opération métier ne doit l'être. Le gateway écoute sur loopback par défaut précisément pour cette raison. Si le service est exposé directement, un client pourrait falsifier le header d'identité : ce mode de déploiement serait non sécurisé.

## Configuration côté administrateur

`config.example.json` est volontairement sans secret. Les clés sont injectées par variables d'environnement ou par le gestionnaire de secrets de la plateforme. Les modèles non déclarés ou sans capacité adéquate sont refusés. Les URL amont doivent être HTTPS et sont définies uniquement par l'administrateur. Un modèle peut aussi déclarer `allowedGroups` dans la configuration ; seuls les groupes transmis par l'IdP via le header de confiance peuvent alors le voir et l'utiliser.

Les limites par défaut incluent quotas par identité, tailles maximales de requête, délai amont et absence de journalisation des prompts. Les requêtes de streaming sont refusées dans cette première version. Le gateway ne fournit pas de stockage de conversation : les projets restent dans le navigateur.

## Configuration côté utilisateur

Dans Configuration > Moteurs d'inférence, saisir l'URL HTTPS du gateway. Les catalogues de modèles texte et transcription sont fournis par le gateway. Les champs de clés et les endpoints directs sont ignorés dans ce mode. Le navigateur n'obtient jamais les clés fournisseurs. Le endpoint de configuration fournit automatiquement les alias de modèles par défaut autorisés pour l'utilisateur ; en mode entreprise, aucun choix de fournisseur ni de modèle n'est nécessaire côté utilisateur.

L'authentification est déléguée à l'IdP d'entreprise placé devant le gateway. Le navigateur envoie les cookies de session avec les requêtes cross-origin. Pour les navigateurs qui bloquent les cookies tiers, déployer l'application et le gateway sous le même site d'entreprise (domaine personnalisé GitHub Pages, par exemple `icare.example.org` et `gateway.icare.example.org`) ou ajouter un flux OIDC Authorization Code + PKCE avec échange de jeton côté gateway. Ne pas désactiver l'authentification pour contourner ce problème.

## Garanties et limites

- Les clés fournisseur ne sont jamais exposées au client.
- Le client ne contrôle ni les destinations amont ni les modèles amont.
- CORS est limité à une liste exacte d'origines HTTPS.
- Les routes d'inférence exigent une identité fournie par un reverse proxy de confiance.
- Les quotas sont en mémoire dans cette première version ; une installation multi-instance doit utiliser un limiteur partagé.
- Le gateway ne remplace ni l'IdP, ni le pare-feu, ni la gestion des secrets, ni les contrôles contractuels de conservation des données chez le fournisseur.
- Cette première livraison ne prétend pas fournir un SSO universel : la configuration de l'IdP/reverse proxy reste spécifique à l'organisation.


## Relais du scoring ICARE

La Gateway annonce `capabilities.scoring=true` dans `/v1/icare/config` uniquement si `scoring.endpointUrl` est configuré. ICARE vérifie cette capacité avant d’enregistrer une route scoring vers cette Gateway. Renseigner `scoring.endpointUrl` dans le fichier de configuration local. L’URL doit utiliser HTTPS, sauf si le service est explicitement hébergé sur loopback HTTP. La Gateway valide le contrat de requête, relaie le texte vers l’endpoint administré et contrôle que la réponse contient cinq scores indépendants I/C/A/R/E compris entre 0 et 1. Elle n’embarque aucun moteur, poids, runtime ou dépendance de scoring.


## Scoring Jev (iajev)

Le scoring peut utiliser Jev directement depuis la Gateway, sans exposer la clé dans ICARE Browser. La configuration d’exemple utilise :

```json
"scoring": {
  "provider": "iajev",
  "apiKeyEnv": "ICARE_JEV_API_KEY",
  "model": "jev"
}
```

Injecter `ICARE_JEV_API_KEY` dans l’environnement du service depuis le gestionnaire de secrets. Ne pas mettre la clé dans `config.json`, dans le navigateur ou dans un dépôt. Créer une clé et acheter des crédits depuis [iajev](https://iajev.com/).

La Gateway appelle l’API officielle `https://iajev.com/api/v1/decisions/run` cinq fois, une décision `score` indépendante pour I, C, A, R et E. Une échelle ordonnée de six niveaux (0 à 5) est normalisée en score 0–1. Chaque décision porte une `Idempotency-Key` déterministe propre au texte, au modèle et à la dimension ; un texte strictement identique avec la même configuration réutilise donc les décisions idempotentes. Jev facture au minimum un crédit par décision : une évaluation complète peut coûter au minimum cinq crédits, davantage selon le volume d’entrée. Le bouton de test déclenche un scoring réel et peut être facturé.

La Gateway expose `GET /v1/icare/scoring/models` pour consulter les modèles disponibles sans transmettre la clé au navigateur. Les erreurs de solde, d’authentification, de modèle indisponible et de quota sont renvoyées à l’interface. L’option `provider: "custom"` avec `endpointUrl` reste disponible pour un service de scoring existant.
