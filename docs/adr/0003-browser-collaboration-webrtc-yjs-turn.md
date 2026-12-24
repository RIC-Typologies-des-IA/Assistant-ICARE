# ADR 0003 — Coédition navigateur avec WebRTC, Yjs et TURN fédérable

- Date : 2026-12-21
- Statut : proposée
- Portée : client navigateur autonome, coédition multi-participants et infrastructure réseau facultative
- Décisions liées : [ADR 0002 — Version autonome navigateur en priorité](0002-autonomous-browser-first.md), [Journal d'opérations CRDT ICARE](../crdt-operation-journal.md), [Protocole d'accès et d'adhésion aux projets](../project-access-protocol.md)

## Contexte

ICARE doit pouvoir partager une session de travail par URL ou QR code et permettre à plusieurs participants de modifier un même projet ou workflow en temps réel.

La contrainte produit reste celle de l'ADR 0002 : le client principal est distribué comme application web statique et exécuté dans le navigateur. Les participants ne doivent pas installer de service natif. La coédition ne doit pas rendre obligatoire un serveur applicatif ICARE central ni déplacer les données privées vers un fournisseur de transport.

Les topologies réseau des organisations ne permettent pas de supposer qu'une connexion directe entre navigateurs fonctionnera toujours. Un relais TURN doit donc être disponible. Il peut être mutualisé, exploité par ICARE ou fourni par chaque organisation.

Le dépôt contient déjà un journal d'opérations CRDT et une réplication applicative historique dans le runtime Pi. Cette implémentation ne constitue pas encore le transport temps réel du client navigateur. L'application navigateur et le modèle de données existant doivent rester compatibles. Cette ADR ne décide ni de remplacer le journal existant ni de migrer les données utilisateur.

## Décision proposée

Construire une couche de collaboration navigateur indépendante du stockage local et du modèle métier ICARE, avec les composants suivants :

- **WebRTC DataChannels** pour transporter les messages entre navigateurs. La connexion directe est privilégiée lorsque le réseau le permet.
- **Yjs** comme candidat prioritaire pour le modèle de données collaboratif et la convergence des modifications concurrentes. Son intégration doit passer par des adaptateurs explicites vers les structures ICARE existantes.
- **coturn** comme implémentation de référence du service STUN/TURN auto-hébergeable.
- **Signalisation minimale** pour échanger les offres/réponses SDP et les candidats ICE. Elle ne stocke pas le contenu des projets et ne devient pas un serveur applicatif ICARE.
- **URL et QR code d'invitation** pour rejoindre une session depuis un navigateur. Les invitations sont révocables, limitées dans le temps et associées à des permissions.
- **Politique TURN configurable** permettant de choisir un relais mutualisé par défaut ou un relais administré par une organisation.

La livraison du client reste un ensemble de ressources web statiques et de WebAssembly. WebRTC est fourni par le navigateur ; aucun binaire natif, agent local ou processus OpenTunnel n'est requis chez les participants.

Cette décision est une direction d'architecture à prototyper. Elle n'autorise pas encore l'ajout de dépendances de production ni la migration du modèle de données.

## Architecture logique

```text
                    Service de signalisation
                   (SDP, ICE, présence minimale)
                         /             \
                        /               \
              Navigateur A           Navigateur B
              ICARE WebAssembly     ICARE WebAssembly
              Yjs + adaptateurs     Yjs + adaptateurs
                    |                     |
                    +---- WebRTC ----------+
                         DataChannel
                      direct si possible
                             |
                     sinon relais TURN
                             |
                    coturn ou TURN choisi

        IndexedDB A                         IndexedDB B
        état local                          état local
```

Le service de signalisation aide les navigateurs à établir la connexion. Il n'est pas sur le chemin des messages applicatifs après l'établissement de WebRTC, sauf nouvelle négociation ou reprise.

Lorsque ICE ne trouve aucun chemin direct utilisable, les navigateurs peuvent utiliser une allocation TURN. Un seul relais TURN peut relayer les deux sens d'une connexion. Les politiques d'entreprise peuvent toutefois imposer un fournisseur ou un relais précis.

## Responsabilités et frontières

| Composant | Responsabilité | Ne doit pas |
|---|---|---|
| `CollaborationSession` | Cycle de vie d'une session, participants et état de connexion | Connaître les détails de coturn |
| `InvitationManager` | Créer, expirer et révoquer les invitations et leurs droits | Traiter un identifiant de session comme une preuve d'identité |
| `SignalingTransport` | Échanger SDP, ICE et événements nécessaires à l'établissement | Recevoir le contenu métier en clair |
| `WebRTCTransport` | Ouvrir les DataChannels et transmettre les messages | Définir les règles métier ou les droits |
| `CRDTSync` | Synchroniser les mises à jour collaboratives et gérer les reprises | Écraser les décisions métier par une règle technique arbitraire |
| `PresenceManager` | Diffuser présence, curseurs et sélections éphémères | Persister ces signaux comme données de référence |
| `TurnProviderConfig` | Décrire les serveurs STUN/TURN autorisés et leur politique | Contenir des identifiants TURN permanents dans le client |
| Adaptateurs ICARE | Traduire les structures collaboratives vers les objets métier existants | Modifier implicitement les formats persistés ou les exports |

Les modules métier ne dépendent ni de WebRTC, ni de Yjs, ni de coturn. Les adaptateurs isolent les choix de transport et de synchronisation.

## Parcours d'une session

1. Un participant crée une session depuis un projet local.
2. ICARE génère une invitation contenant un secret aléatoire à forte entropie. Le secret n'est pas un identifiant métier et ne doit pas apparaître dans les journaux.
3. Le créateur partage l'URL ou le QR code.
4. Le navigateur invité charge le client ICARE statique, puis présente son invitation au service de signalisation.
5. Le service vérifie l'invitation et transmet uniquement les informations nécessaires à la négociation.
6. Les navigateurs échangent SDP et candidats ICE.
7. ICE sélectionne un chemin direct ou un relais TURN selon les possibilités réseau et la politique configurée.
8. Les participants échangent les mises à jour Yjs via un DataChannel.
9. Chaque client applique les mises à jour autorisées à sa réplique locale et met à jour son interface.
10. À la déconnexion, chaque navigateur conserve son état local. À la reconnexion, les répliques échangent les mises à jour manquantes et convergent.

La présence, les curseurs et les sélections sont des données éphémères distinctes des modifications persistantes.

## TURN et confidentialité

TURN relaie des paquets ; il ne participe pas à la session WebRTC et ne reçoit pas les clés de session permettant de déchiffrer les DataChannels.

Un opérateur TURN peut observer les adresses IP et ports utilisés, les allocations, les horaires, les volumes, les tailles et la fréquence des paquets. Il peut donc déduire certaines relations de communication et habitudes d'utilisation.

Avec le chiffrement WebRTC correctement négocié, le relais ne lit pas le contenu des workflows, documents, commentaires ou mises à jour Yjs. Les noms de projets, identifiants métier et secrets d'invitation ne doivent pas être envoyés dans les métadonnées TURN.

La signalisation est une frontière de confiance distincte. Elle doit authentifier et autoriser les participants, protéger l'intégrité de la négociation et empêcher la substitution des paramètres cryptographiques. La confidentialité du transport ne remplace pas l'autorisation métier.

Les identifiants TURN sont temporaires et générés côté service de confiance. Aucun secret TURN statique ne doit être embarqué dans les fichiers publics de la PWA.

## Déploiement TURN et coûts

- **Mode par défaut** : utiliser un service TURN mutualisé exploité pour ICARE, si ce service est disponible et si ses conditions de coût, de localisation et de traitement sont acceptables.
- **Mode organisation** : permettre à une organisation de configurer son propre service STUN/TURN, par exemple coturn.
- **Mode fédéré** : permettre à une session de sélectionner les fournisseurs autorisés par les politiques des participants. Une connexion peut utiliser un seul relais pour les deux sens ; deux organisations n'ont pas besoin de déployer chacune un relais pour chaque session.
- **Mode direct** : ne pas utiliser TURN lorsque ICE établit une connexion directe conforme à la politique réseau.

coturn est le serveur de référence proposé en raison de son caractère libre, auto-hébergeable et de son usage courant. Son exploitation exige une adresse publique, une configuration réseau adaptée, une gestion des identifiants temporaires, des limites d'allocation, des quotas, une supervision et une capacité de bande passante suffisante. Le coût opérationnel principal d'un relais actif est généralement le trafic réseau.

Aucun tarif de fournisseur TURN tiers n'est arrêté par cette ADR. Le service mutualisé ne doit pas être considéré comme gratuit tant que son opérateur, ses quotas et ses conditions ne sont pas définis.

## Yjs et compatibilité avec les données existantes

Yjs est le candidat prioritaire pour le prototype de coédition du client navigateur. Son choix définitif dépend d'une preuve de compatibilité avec les structures ICARE et les invariants métier.

Le dépôt contient déjà un journal CRDT personnalisé avec opérations, contexte causal, décisions immuables, projections et mécanismes de révocation. Il faut comparer les deux modèles avant toute intégration :

- conserver le journal ICARE comme format persistant et utiliser Yjs comme couche de synchronisation temporaire ;
- ou définir une représentation collaborative Yjs et des adaptateurs bidirectionnels vers le journal ICARE.

Le prototype doit démontrer qu'il préserve les identifiants, l'historique, les décisions, les auteurs, les justifications et les règles de résolution existantes. Il ne doit pas convertir ou réécrire en masse les données historiques. Toute transformation persistante éventuelle nécessite une décision distincte et un plan de migration explicite.

La convergence technique ne tranche pas les conflits de sens, les décisions contradictoires ou les droits de validation. Ces règles restent dans le domaine ICARE et dans le protocole de gouvernance des projets.

## Sécurité et gouvernance

- Les invitations ont une durée de vie limitée, des permissions explicites et une révocation.
- Le secret d'invitation est transmis dans un fragment d'URL ou un mécanisme équivalent qui évite son envoi dans les en-têtes HTTP et les journaux du serveur. Le client l'échange contre une autorisation de session courte durée.
- L'identité du participant est distincte de l'identifiant de sa réplique et du secret d'invitation.
- Les droits de lecture, contribution et administration sont vérifiés par le protocole de session. La possession d'un canal WebRTC ne confère pas à elle seule un droit métier.
- Les opérations reçues sont validées à la frontière avant leur application au modèle local.
- Les participants révoqués ne peuvent pas publier de nouvelles opérations après revalidation des droits. Les modifications hors ligne restent conservées localement et sont mises en quarantaine si leur auteur n'est plus autorisé.
- Les clés et identifiants TURN sont temporaires, limités et absents des exports.
- Les journaux de signalisation et TURN sont minimisés et soumis à une durée de conservation définie.
- La protection WebRTC en transit ne protège pas contre un participant autorisé malveillant, un navigateur compromis ou un client ICARE compromis.

## Alternatives examinées

### OpenTunnel

OpenTunnel expose un service hébergé derrière un tunnel TCP/TLS inversé. Son modèle exige un processus client actif sur la machine qui héberge le service. Il ne fournit pas un transport navigateur-à-navigateur ni une synchronisation collaborative. Il ne répond donc pas à la contrainte d'un client WebAssembly autonome sans agent natif.

### Synchronisation HTTP périodique entre serveurs

Le dépôt possède déjà un mécanisme de réplication incrémentale entre installations. Il reste utile pour les installations persistantes et les échanges différés, mais son polling ne fournit pas à lui seul la présence et la faible latence attendues d'une coédition interactive entre navigateurs.

### Serveur applicatif central

Un serveur central simplifierait la présence, l'autorisation et la synchronisation, mais ferait de l'infrastructure ICARE une dépendance obligatoire et placerait les données applicatives sur son chemin. Il reste une option possible pour certains déploiements, mais n'est pas le choix par défaut du client autonome.

## Plan de validation avant implémentation de production

1. **Inventaire du modèle navigateur** : identifier les objets éditables, les écritures, les projections et les invariants réellement utilisés par le client statique. Ne pas déduire la compatibilité depuis le seul runtime Pi.
2. **Prototype Yjs isolé** : synchroniser deux clients navigateur sur un jeu de données de test représentatif, sans modifier les formats persistés actuels.
3. **Adaptateurs et conflits** : comparer le résultat Yjs au journal CRDT existant, notamment pour les décisions immuables, les suppressions observées, les opérations hors ordre et la révocation.
4. **Transport WebRTC** : tester connexion directe, TURN UDP, TURN TCP/TLS, perte réseau, reconnexion, reprise et plusieurs participants.
5. **coturn** : fournir une configuration reproductible, des identifiants temporaires, des quotas et des métriques sans contenu métier.
6. **Invitation et autorisation** : tester expiration, révocation, réutilisation, fuite de secret, permissions et participant révoqué hors ligne.
7. **Tests navigateur** : exécuter des smoke tests multi-contextes Chromium et vérifier l'absence de serveur ICARE applicatif obligatoire.
8. **Décision de livraison** : publier les résultats, les limites de taille de groupe, les coûts TURN estimés et les choix de persistance avant d'activer la fonctionnalité.

## Conséquences

### Positives

- Le même client web statique et WebAssembly sert tous les participants.
- Les connexions directes évitent le relais lorsque le réseau le permet.
- TURN couvre les réseaux qui bloquent les connexions directes.
- Les organisations peuvent garder la maîtrise de leur relais.
- Le transport et la signalisation restent séparés du modèle métier.
- Les données locales restent disponibles en cas de perte de connexion.

### Coûts et limites

- Une signalisation reste nécessaire pour découvrir les pairs et négocier WebRTC.
- Un service TURN mutualisé implique une exploitation et des coûts de bande passante.
- Yjs ne résout pas les conflits sémantiques ni les règles de gouvernance.
- La compatibilité avec le journal CRDT existant doit être démontrée.
- Le maillage WebRTC complet augmente le nombre de connexions avec le nombre de participants. Les limites de groupe devront être mesurées ; une topologie relayée ou un service de synchronisation dédié pourra être nécessaire pour les grands groupes.
- Une session purement pair-à-pair ne garantit pas la disponibilité du projet si tous les pairs quittent la session. La persistance locale et les mécanismes de reprise restent essentiels.

## Références

- [WebRTC API — MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API)
- [WebRTC — W3C](https://www.w3.org/TR/webrtc/)
- [Yjs — documentation](https://docs.yjs.dev/)
- [Yjs — dépôt](https://github.com/yjs/yjs)
- [coturn — dépôt](https://github.com/coturn/coturn)
- [RFC 8656 — Traversal Using Relays around NAT (TURN)](https://www.rfc-editor.org/rfc/rfc8656)
- [RFC 8445 — Interactive Connectivity Establishment (ICE)](https://www.rfc-editor.org/rfc/rfc8445)
- [Journal d'opérations CRDT ICARE](../crdt-operation-journal.md)
