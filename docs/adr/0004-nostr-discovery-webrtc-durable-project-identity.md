# ADR 0004 — Découverte Nostr et collaboration WebRTC avec identité durable des projets

- Date : 2026-12-24
- Statut : proposée
- Portée : client navigateur autonome, découverte de pairs, invitations renouvelables, coédition et voix
- Décisions liées : [ADR 0002 — Version autonome navigateur en priorité](0002-autonomous-browser-first.md), [ADR 0003 — Coédition navigateur avec WebRTC, Yjs et TURN fédérable](0003-browser-collaboration-webrtc-yjs-turn.md), [Fondations de la collaboration ICARE](../collaboration-foundation.md), [Protocole d'accès et d'adhésion aux projets ICARE](../project-access-protocol.md)
- Inspiration étudiée : [Elixir Echo](https://github.com/leag1234/elixirecho), qui utilise Nostr pour la découverte et la signalisation, puis WebRTC pour les communications directes.

## Résumé

Cette ADR propose de séparer trois responsabilités qui ne doivent pas être confondues :

1. **L'identité durable du projet ICARE** : elle identifie le projet dans les données locales, les exports et les sauvegardes. Elle ne dépend ni de Nostr ni d'une session réseau.
2. **La découverte et la signalisation Nostr** : elles permettent à des navigateurs de se retrouver et d'échanger les seules informations nécessaires à l'établissement d'une connexion. Les relais publics peuvent être utilisés sans exploiter de serveur de découverte ICARE.
3. **La collaboration WebRTC** : une fois la connexion établie, les navigateurs échangent directement les données de collaboration et, si les participants l'activent, la voix. Nostr ne transporte pas les mises à jour documentaires ni les flux audio.

Un lien de collaboration est une porte d'entrée renouvelable vers un projet durable. Un nouveau lien associé au même identifiant de projet doit retrouver la réplique locale existante au lieu de créer un doublon. Cet identifiant ne confère toutefois aucun droit d'accès.

Cette ADR est une proposition d'architecture. Elle n'autorise aucune modification du code applicatif, des données existantes, des formats persistés ou des exports. Les choix de bibliothèques et de protocoles cryptographiques restent à valider par des prototypes.

## Contexte et contraintes

ICARE est d'abord une application web autonome. Le client statique s'exécute dans le navigateur, conserve les données localement et ne doit pas imposer l'installation d'un serveur ICARE ou d'un agent natif chez les participants.

Le besoin produit est de pouvoir partager un lien par n'importe quel canal, ouvrir le même projet depuis plusieurs navigateurs, coéditer les documents et workflows en temps réel, et éventuellement parler ensemble pendant le travail. L'interface doit mettre les documents et le travail commun au centre. La vidéo des participants n'est pas un objectif produit.

Le réseau de découverte ne doit pas devenir un serveur applicatif central. ICARE doit pouvoir utiliser des relais Nostr publics existants, sans les administrer. Les participants ne doivent pas dépendre de la conservation permanente d'un événement Nostr pour conserver leur projet.

Le dépôt définit déjà l'URI canonique `icare://project/<project-id>` et un manifeste de projet versionné dans `pi-runtime/src/collaboration/project.js`. Cette URI identifie le projet et ne confère aucun droit. La présente ADR propose de réutiliser cette identité existante, pas d'introduire un second identifiant métier ni de modifier le format actuel sans décision distincte.

Le dépôt contient des primitives CRDT locales expérimentales (vecteurs de versions, MV-register et OR-set), mais la documentation précise qu'elles ne sont pas encore reliées à une réplication collaborative complète des objets métier. Il ne faut donc pas présenter ICARE comme disposant déjà d'un moteur CRDT distribué opérationnel. La synchronisation navigateur reste à concevoir et à valider.

## Décision proposée

### 1. Nostr sert à la découverte et à la signalisation

Les clients ICARE se connectent à un ensemble configurable de relais Nostr publics. Ces relais servent de points de rendez-vous entre participants.

Ils peuvent transporter :
- des annonces de disponibilité ou de rendez-vous ;
- des identifiants opaques permettant de retrouver les événements d'une session ;
- les messages de négociation WebRTC nécessaires à l'échange des offres/réponses SDP et des candidats ICE ;
- les informations minimales de présence utiles avant l'établissement du canal direct.

Ils ne transportent pas :
- le contenu des projets ICARE ;
- le journal métier ou l'historique des modifications ;
- les mises à jour CRDT de coédition ;
- les documents, commentaires ou pièces jointes ;
- les flux audio.

Après établissement de WebRTC, les abonnements Nostr propres à la négociation peuvent être arrêtés. Nostr ne reste pas sur le chemin des échanges interactifs. Il peut être réutilisé lors d'une nouvelle négociation, d'une reconnexion ou d'une nouvelle invitation.

Les événements Nostr ne sont pas considérés comme un stockage ICARE. Les relais appliquent leurs politiques habituelles de rétention, d'expiration, de filtrage et de disponibilité. ICARE n'impose pas une suppression artificiellement rapide des événements : les données publiées par cette couche ne sont pas des secrets métier et la rétention ordinaire des relais n'est pas, à elle seule, un risque justifiant une purge agressive.

Le client doit néanmoins éviter de publier en clair le nom du projet, son URI ICARE, les contenus métier, les secrets d'invitation ou les identifiants humains internes. Les métadonnées réseau restent observables : adresses IP, horaires, fréquence, taille des événements et corrélations entre participants. La minimisation de ces métadonnées est une option de confidentialité, pas une condition de fonctionnement du premier prototype.

### 2. Les relais publics sont le mode de découverte par défaut

Le client peut utiliser plusieurs relais publics indépendants. Il n'est pas nécessaire de déployer un serveur Nostr propre à ICARE pour permettre la découverte.

Le client doit :
- permettre une liste de relais configurables et remplaçables ;
- tolérer l'indisponibilité ou la suppression d'événements sur un relais ;
- dédupliquer les événements reçus de plusieurs relais ;
- authentifier les messages de signalisation et vérifier leur rattachement à la session attendue ;
- éviter qu'un lien impose arbitrairement un relais inconnu ou non approuvé ;
- permettre à une organisation de proposer une liste de relais préférés sans rendre son infrastructure obligatoire pour les autres participants.

La disponibilité des relais publics reste une dépendance externe au moment de la découverte. Elle ne devient pas une dépendance de stockage ou d'exécution métier une fois les données présentes localement et les pairs connectés.

### 3. WebRTC prend le relais pour les échanges interactifs

Après la découverte et la signalisation, les navigateurs établissent une connexion WebRTC.

- **DataChannels** transportent les messages de synchronisation, les modifications collaboratives, les curseurs, les sélections et les signaux de présence.
- **WebRTC Audio** transporte la voix lorsque les participants activent la conversation.
- **Aucun flux vidéo n'est requis** dans l'expérience ICARE.
- Les données métier restent soumises aux règles d'autorisation et de validation ICARE, même si le canal WebRTC est chiffré.

La connexion directe est privilégiée. STUN aide ICE à trouver un chemin direct, mais ne relaie pas les paquets. Certains NAT, pare-feu et réseaux d'entreprise empêchent une connexion directe. Un TURN facultatif peut alors relayer le trafic WebRTC. TURN n'est pas un service de découverte et ne remplace pas Nostr. Il n'est pas obligatoire pour le scénario nominal, mais l'absence de TURN peut rendre certains réseaux incompatibles.

Le premier prototype peut mesurer le fonctionnement en connexion directe et documenter les cas d'échec. La décision de fournir un TURN mutualisé, un TURN administré par une organisation ou aucun TURN en production doit être prise à partir de ces mesures. Aucun secret TURN permanent ne doit être embarqué dans les fichiers statiques de la PWA.

### 4. L'identité du projet est durable et indépendante du réseau

ICARE conserve une identité stable pour chaque projet, fondée sur l'identifiant déjà défini par l'URI canonique `icare://project/<project-id>`.

Cet identifiant :
- est créé une seule fois à la création du projet ;
- reste identique lors du renouvellement d'un lien de collaboration ;
- est conservé dans les données du projet, les exports et les sauvegardes ;
- permet de retrouver une réplique locale existante ;
- n'est ni un secret ni une preuve d'autorisation ;
- ne doit pas être utilisé tel quel comme identifiant de routage public Nostr.

Il ne faut pas créer un doublon d'identité dans le modèle métier. Si une évolution de format est nécessaire pour garantir la conservation de l'identifiant lors d'un export ou d'une restauration, elle fera l'objet d'une proposition séparée, avec analyse de compatibilité et arbitrage préalable.

L'identifiant de projet doit survivre au changement de navigateur, à la restauration d'une sauvegarde et au déplacement du projet entre appareils. Il ne peut donc pas exister uniquement dans IndexedDB ou dans un état de session.

### 5. Les identifiants de découverte et les secrets sont distincts

Le protocole sépare explicitement :

| Élément | Durée de vie | Visibilité et rôle |
|---|---|---|
| Identifiant ICARE du projet | Permanente | Identifie le projet dans les données ICARE ; ne donne aucun droit |
| Identité du participant | Durable selon le mécanisme d'identité retenu | Attribue les contributions à un acteur autorisé |
| Identité de réplique/appareil | Durable pour une réplique | Distingue les appareils ; ne remplace pas l'identité humaine |
| Secret de découverte | Renouvelable | Permet aux participants autorisés de calculer ou retrouver un rendez-vous |
| Identifiant opaque de rendez-vous Nostr | Renouvelable | Sert au routage et à l'abonnement sur les relais |
| Secret/capacité d'invitation | Limitée et révocable | Sert au parcours d'accès ; ne doit pas être confondu avec l'identifiant du projet |
| Identifiants de session WebRTC | Éphémères | Servent à la négociation réseau |

Le rendez-vous Nostr doit être opaque et dérivé d'un secret de découverte, ou protégé par un mécanisme cryptographique équivalent. L'URI ICARE, l'identifiant métier du projet et le secret original ne sont pas publiés en clair dans les tags ou contenus accessibles aux relais.

Le détail de la dérivation (par exemple HMAC avec une fonction de hachage appropriée), la rotation des secrets et le format des événements restent à spécifier et à tester. Il ne faut pas inventer une construction cryptographique ad hoc. Le prototype doit s'appuyer sur des primitives reconnues et faire relire le protocole avant une mise en production.

Un identifiant opaque peut rester corrélable dans le temps par un relais qui le voit plusieurs fois. Cette architecture ne promet donc pas l'anonymat des participants ni l'absence de métadonnées.

### 6. Les liens sont renouvelables, l'identité du projet ne change pas

Un lien de collaboration contient ou transporte les informations nécessaires pour :
- identifier le projet ICARE de manière stable ;
- retrouver le rendez-vous de découverte ;
- présenter la demande d'accès ou la capacité autorisée ;
- négocier une connexion WebRTC.

Le lien peut être régénéré sans créer un nouveau projet. Le nouveau lien conserve le même identifiant ICARE de projet, mais peut utiliser un nouveau secret de découverte, un nouvel identifiant de rendez-vous et une nouvelle capacité d'accès.

Le renouvellement d'un lien ne doit pas réinitialiser les données, l'historique ou les permissions du projet. Il ne révoque pas automatiquement les anciennes invitations, sauf si l'utilisateur choisit explicitement de les révoquer ou si la politique d'invitation l'impose.

Le lien ne constitue pas un stockage distant. Il ne garantit pas à lui seul qu'un pair soit en ligne ou que les données les plus récentes soient disponibles.

## Parcours et scénarios de référence

### Création et première invitation

1. Alice crée un projet ICARE. Le client crée son identifiant durable.
2. Alice choisit de partager le projet.
3. ICARE prépare une invitation et un rendez-vous Nostr opaque.
4. Alice transmet le lien par le canal de son choix : messagerie, courriel, QR code ou autre.
5. Bob ouvre le lien. Le client charge l'application statique, puis utilise les informations de découverte pour retrouver Alice.
6. Les navigateurs échangent les informations de signalisation sur Nostr.
7. Ils établissent WebRTC et commencent les échanges directs.
8. Le protocole d'accès ICARE vérifie les droits. Le fait de connaître le lien ou l'identifiant du projet ne donne pas automatiquement accès au contenu privé.

### Réouverture six mois plus tard avec un nouveau lien

1. Alice ouvre le projet existant.
2. Elle génère un nouveau lien de collaboration.
3. Le nouveau lien conserve le même identifiant ICARE de projet, mais renouvelle les informations de rendez-vous et, si nécessaire, les secrets d'invitation.
4. Bob ouvre le nouveau lien.
5. ICARE cherche l'identifiant de projet dans ses répliques locales.
6. Si le projet existe déjà, le client ouvre cette réplique et met à jour les informations de connexion. Il ne crée pas un second projet.
7. Après autorisation, les navigateurs connectés synchronisent les modifications selon le protocole de réplication retenu.

### Réouverture d'un ancien lien dont le rendez-vous a disparu

Un relais peut ne plus fournir l'événement de découverte correspondant à un ancien lien. Le lien ne garantit donc pas que le rendez-vous soit encore disponible.

Le client doit présenter un état compréhensible et permettre à un participant autorisé qui possède encore le projet de générer un nouveau lien. La génération d'un nouveau lien republie un rendez-vous, sans changer l'identité du projet.

Si aucun participant autorisé n'est en ligne et qu'aucune réplique ou sauvegarde accessible n'existe, la découverte ne peut pas recréer les données manquantes. C'est une limite assumée d'une architecture sans stockage applicatif central.

### Import ou restauration sur un autre navigateur

1. L'utilisateur importe une sauvegarde contenant l'identité durable du projet.
2. ICARE retrouve l'identifiant de projet dans les données importées.
3. Si une réplique portant déjà cet identifiant existe, le client ne l'écrase pas.
4. Le client propose une opération de rapprochement ou de synchronisation, en préservant les contributions et les modifications locales.
5. La résolution des divergences suit les règles de réplication ICARE et ne se réduit pas à « remplacer par la dernière copie ».

Le cas de deux copies modifiées indépendamment doit être traité comme une convergence de répliques, pas comme une duplication de projet ni comme une fusion aveugle.

## Règles d'idempotence et de fusion locale

L'ouverture d'un lien doit être idempotente vis-à-vis de l'identité du projet :

- même identifiant de projet + réplique locale existante : ouvrir la réplique existante ;
- même identifiant de projet + nouveau lien : mettre à jour les informations de découverte et de session, pas créer un projet ;
- même identifiant de projet + import d'une copie : déclencher le parcours de rapprochement, pas écraser ;
- nouvel identifiant de projet : créer un nouveau projet ;
- identifiant identique mais manifeste ou historique divergents : préserver les deux états et lancer une synchronisation contrôlée.

L'identifiant durable n'est pas une clé de déduplication suffisante pour décider quelle version est correcte. Les versions, événements, contextes causaux, auteurs et permissions doivent guider la fusion. Une collision réelle ou une restauration incohérente doit être signalée, jamais résolue silencieusement.

## Gouvernance et sécurité des invitations

Le protocole existant `docs/project-access-protocol.md` reste la référence pour les rôles `owner` et `member`.

Les invariants existants restent applicables :
- connaître l'URI ou l'identifiant du projet ne donne aucun membership ;
- connaître un identifiant opaque de découverte ne donne aucun droit métier ;
- une demande d'adhésion n'est pas un grant ;
- seul un owner actif peut accorder un rôle ;
- un member peut contribuer, mais ne peut pas promouvoir un autre participant ;
- les droits sont revalidés à la reconnexion ;
- les opérations d'un participant révoqué ne sont pas publiées automatiquement ;
- l'identité humaine, l'identité de réplique et l'identité technique du canal restent distinctes.

Une invitation peut conduire à une demande d'adhésion ou, si un owner l'a explicitement préautorisée, à une capacité limitée et révocable. Le choix de ce mécanisme doit être cohérent avec le protocole d'accès existant. La possession d'une URL ne doit jamais contourner la gouvernance.

Les messages de signalisation doivent être authentifiés et liés cryptographiquement aux participants et à la négociation attendue. Il faut empêcher la substitution d'offres SDP, de réponses ou de candidats ICE par un relais ou un tiers. La protection DTLS de WebRTC ne suffit pas si l'identité des extrémités de la négociation n'est pas correctement vérifiée.

Les données Nostr de découverte ne contiennent pas de secrets métier en clair. Les secrets d'invitation ne sont pas écrits dans les journaux applicatifs ni dans les paramètres envoyés au serveur de fichiers statiques. Le format exact du lien (fragment URL, secret remis au client, échange contre une autorisation courte) reste à définir avec le parcours d'accès.

## Voix et expérience de collaboration

La voix est une fonction complémentaire de la coédition, pas le centre de l'interface.

L'interface cible place le document, le workflow ou le modèle étudié au centre. Elle peut afficher :
- les participants présents et leur état de connexion ;
- les curseurs, sélections et zones consultées par les autres participants ;
- un indicateur de synchronisation ;
- une barre de conversation audio avec commandes micro et sortie audio ;
- les états de reconnexion et les éventuels conflits à examiner.

Aucune grille vidéo n'est nécessaire. La caméra n'est pas demandée par défaut et le client ne doit pas activer de piste vidéo pour établir une conversation audio.

Pour plusieurs participants, une topologie maillée WebRTC crée des connexions entre les pairs et peut augmenter rapidement la bande passante et le nombre de connexions. Le prototype doit mesurer la qualité audio et la charge selon la taille du groupe. Une limite de groupe ne doit pas être choisie sans mesure. Si les groupes doivent devenir plus grands, un SFU ou une autre topologie pourra être étudié séparément, sans imposer une infrastructure média dans le premier parcours.

## Responsabilités logiques

| Composant | Responsabilité | Ne doit pas |
|---|---|---|
| Identité et manifeste ICARE | Identité stable et description du projet | Dépendre d'un relais Nostr ou d'un ID de session |
| Répertoire local des projets | Retrouver la réplique par identifiant durable | Remplacer une réplique existante à l'ouverture d'un lien |
| Invitation Manager | Créer, renouveler et révoquer les invitations | Assimiler le lien à un membership |
| Discovery Adapter Nostr | Publier et rechercher les rendez-vous opaques | Stocker les données métier ou décider des droits |
| Signaling Adapter | Échanger SDP, ICE et messages de négociation | Transporter les mises à jour documentaires après connexion |
| WebRTC Transport | DataChannels et audio direct ou relayé par TURN | Définir les règles métier ou les autorisations |
| Collaboration Sync | Répliquer les modifications autorisées | Résoudre automatiquement les conflits de sens |
| Presence Manager | Diffuser présence, curseurs et sélections | Persister ces signaux comme données de référence |
| Project Access Policy | Vérifier les rôles et les autorisations | Faire confiance au seul identifiant de projet |
| Local Persistence | Conserver les données et les opérations hors ligne | Dépendre de la disponibilité de Nostr |

Les modules métier ne doivent pas dépendre de Nostr ou de WebRTC. Les adaptateurs de transport traduisent les événements réseau vers les contrats internes.

## Modèle de données et compatibilité

Cette ADR ne modifie aucun format existant.

Les éléments à réutiliser ou à examiner sont :
- l'URI canonique `icare://project/<project-id>` ;
- le manifeste versionné `org.ric.icare.project` ;
- l'enveloppe d'événement existante et son identifiant stable ;
- les champs d'attribution des acteurs et des répliques ;
- les primitives CRDT locales déjà présentes ;
- le protocole d'accès et les grants de membership existants ;
- les formats d'export et d'import du client navigateur.

La documentation actuelle distingue les primitives CRDT locales d'une réplication distribuée complète. La présente ADR conserve cette distinction. Elle ne suppose ni que les primitives soient déjà branchées sur les objets métier, ni que le client navigateur possède déjà un moteur de réplication temps réel.

Yjs peut être évalué pour des séquences de texte riche ou certains états transitoires de coédition. Il n'est pas adopté comme format métier persistant. Le journal d'opérations et les objets ICARE restent la référence à préserver. Toute bibliothèque doit être intégrée par des adaptateurs et testée contre les invariants du domaine.

L'ADR 0003 proposait une architecture WebRTC avec Yjs et TURN. La présente ADR affine et remplace sa proposition de signalisation par Nostr et rend TURN facultatif pour le chemin nominal. Elle ne transforme pas les propositions Yjs ou TURN en décisions de production. Elle corrige également une formulation de l'ADR 0003 : les primitives CRDT locales du dépôt ne constituent pas encore un journal collaboratif entièrement répliqué et intégré aux objets métier du client navigateur.

## Inspiration Elixir Echo et licence

Elixir Echo a servi de référence architecturale pour :
- l'utilisation de relais Nostr comme réseau de rendez-vous et de signalisation ;
- la transmission d'un lien de session par un canal quelconque ;
- l'établissement de connexions WebRTC après la découverte ;
- la séparation entre identité, chiffrement de groupe, signalisation et transport ;
- la possibilité d'associer une conversation audio à la collaboration.

ICARE reprend ces idées à un niveau architectural, pas le code source du projet. Elixir Echo est distribué sous GPL-3.0 alors qu'ICARE est sous MIT. Aucune portion substantielle de code GPL ne doit être copiée dans ICARE sans décision juridique distincte. Toute implémentation ICARE doit être indépendante et vérifier les licences de ses propres dépendances.

MLS (Messaging Layer Security, RFC 9420) peut être évalué pour la gestion cryptographique de groupes et le renouvellement des clés. Il ne remplace ni le modèle d'accès ICARE ni le moteur de coédition. Son intégration n'est pas décidée dans cette ADR. Il faudra notamment relier l'identité cryptographique d'un participant à son identité métier autorisée et à ses contributions.

## Alternatives examinées

### Relais Nostr utilisés comme stockage documentaire ou transport CRDT

Non retenu. Le besoin décrit ici est la découverte et la négociation initiale. Les mises à jour documentaires passent par WebRTC après connexion. Les relais ne sont pas une base de données du projet ni le journal de référence.

### Service de signalisation ICARE hébergé

Non retenu comme dépendance par défaut. Il imposerait à ICARE d'exploiter un service central alors que les relais Nostr publics peuvent fournir le rendez-vous. Une signalisation privée peut rester une option de déploiement si une organisation l'exige.

### Nostr remplacé par un serveur de rendez-vous propriétaire

Non retenu comme choix initial. Cela créerait une infrastructure ICARE à exploiter et à rendre disponible. Les relais Nostr publics sont un mécanisme mutualisé existant. L'adaptateur doit toutefois permettre de changer de relais ou de fournisseur.

### Synchronisation documentaire par Nostr

Non retenue. Elle ajouterait des règles de rétention, de taille, de reprise et de cohérence qui ne sont pas nécessaires au parcours interactif visé.

### Connexion WebRTC uniquement, sans TURN possible

C'est le chemin nominal, mais pas une garantie universelle. Le prototype doit mesurer les réseaux où la connexion directe échoue. Le besoin de TURN sera arbitré à partir de résultats multi-réseaux, et non supposé.

### Serveur applicatif central et SFU dès la première version

Non retenu pour le premier prototype. Cela simplifierait certains scénarios de groupe, mais ajouterait une infrastructure obligatoire. Une topologie média centralisée pourra être réévaluée si les mesures montrent que le maillage ne répond pas aux tailles de groupe attendues.

## Plan de validation avant implémentation

1. **Identité durable** : vérifier comment l'identifiant de projet existant est conservé dans la création, le stockage local, l'export, l'import et la restauration. Ajouter des tests de compatibilité sans modifier le format actuel.
2. **Déduplication locale** : ouvrir plusieurs liens ayant le même identifiant et vérifier qu'une seule réplique de projet est retrouvée. Tester l'import d'une copie divergente sans écrasement.
3. **Protocole Nostr minimal** : définir les types d'événements, les tags, les identifiants opaques, les signatures, les expirations éventuelles et la rotation des rendez-vous. Ne publier aucun contenu métier.
4. **Relais publics** : tester plusieurs relais, doublons, événements absents, relais indisponibles, filtrage, reconnexion et renouvellement de lien. Vérifier qu'aucun serveur ICARE n'est nécessaire à la découverte.
5. **Signalisation** : tester l'authentification des offres/réponses SDP et candidats ICE, l'intégrité de la négociation et les tentatives de substitution.
6. **WebRTC direct** : tester plusieurs navigateurs, appareils et réseaux, y compris les réseaux d'entreprise et les changements de réseau.
7. **TURN facultatif** : mesurer les cas où ICE échoue en direct, puis tester un relais TURN si le besoin est confirmé.
8. **Coédition** : synchroniser deux puis plusieurs répliques sur des données ICARE représentatives. Tester opérations concurrentes, ordre différent, duplication, perte de connexion, reprise et révocation.
9. **Voix sans vidéo** : tester micro, sortie audio, permissions navigateur, coupure, reconnexion et qualité selon la taille du groupe. Vérifier qu'aucune piste vidéo n'est créée.
10. **Gouvernance** : tester owner/member, demande d'accès, invitation révoquée, participant révoqué hors ligne et opérations conservées localement mais non publiées.
11. **Sécurité et vie privée** : vérifier les contenus réellement visibles par un relais Nostr, les métadonnées exposées, la gestion des secrets et les journaux.
12. **Licence** : vérifier les licences de toutes les dépendances avant leur ajout. Ne pas importer de code GPL-3.0 d'Elixir Echo.
13. **Smoke tests UI** : tester l'ouverture d'un lien, la réutilisation d'un projet existant, le panneau de présence, la zone de commentaires, le workflow graphique et la barre audio sans chevauchement ni perte d'interactivité.

Aucune fonctionnalité ne passe en production sur la seule base de la présente ADR. Le prototype doit fournir des résultats reproductibles et une décision explicite sur les limites du groupe, les relais, TURN, la sécurité et la compatibilité des données.

## Conséquences attendues

### Positives

- Les utilisateurs peuvent partager un lien par le canal de leur choix.
- ICARE peut utiliser des relais Nostr publics sans gérer son propre service de découverte.
- Nostr ne transporte pas les documents, les mises à jour collaboratives ou la voix.
- Les échanges interactifs passent directement entre navigateurs lorsque le réseau le permet.
- Un nouveau lien peut retrouver le même projet sans créer de doublon.
- L'identité du projet survit aux changements de rendez-vous, de navigateur et aux restaurations si elle est préservée dans les exports.
- L'expérience peut associer coédition et voix sans imposer de vidéo.
- Les données métier et les règles de gouvernance restent sous le contrôle d'ICARE.

### Limites et coûts

- La découverte dépend de la disponibilité des relais choisis au moment où les participants se retrouvent.
- Les relais peuvent conserver des événements et observer des métadonnées de communication.
- Un ancien lien peut perdre son rendez-vous ; un nouveau lien doit alors être publié par un participant autorisé.
- WebRTC direct ne fonctionne pas sur tous les réseaux. TURN peut être nécessaire pour certains participants.
- Sans pair en ligne ni sauvegarde, une réplique locale ne peut pas récupérer des données absentes.
- Le maillage audio et data peut limiter la taille des groupes.
- Le moteur de synchronisation ICARE doit encore être conçu et validé pour le client navigateur.
- La reconnaissance d'un identifiant de projet ne prouve ni l'identité d'un participant ni ses droits.

## Références

- [Elixir Echo — dépôt](https://github.com/leag1234/elixirecho)
- [Elixir Echo — architecture](https://github.com/leag1234/elixirecho/blob/main/docs/architecture.md)
- [Elixir Echo — sécurité](https://github.com/leag1234/elixirecho/blob/main/docs/security.md)
- [Nostr — NIPs](https://github.com/nostr-protocol/nips)
- [WebRTC API — MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API)
- [WebRTC — W3C](https://www.w3.org/TR/webrtc/)
- [RFC 9420 — Messaging Layer Security](https://www.rfc-editor.org/rfc/rfc9420)
- [RFC 8445 — Interactive Connectivity Establishment (ICE)](https://www.rfc-editor.org/rfc/rfc8445)
- [RFC 8656 — Traversal Using Relays around NAT (TURN)](https://www.rfc-editor.org/rfc/rfc8656)
- [Yjs — documentation](https://docs.yjs.dev/)
- [coturn — dépôt](https://github.com/coturn/coturn)
- [Fondations de la collaboration ICARE](../collaboration-foundation.md)
- [Protocole d'accès et d'adhésion aux projets ICARE](../project-access-protocol.md)
