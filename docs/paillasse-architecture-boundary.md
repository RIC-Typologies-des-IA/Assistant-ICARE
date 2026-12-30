# Frontière d'architecture avec pAIllasse

## Décision de responsabilité

Le dépôt [pAIllasse](https://github.com/RIC-Typologies-des-IA/pAIllasse) est le socle technique commun. Il porte toute la plomberie nécessaire aux applications qui l'utilisent :

- identités humaines, identités d'installation et identités d'appareil ;
- gestion des clés, enrôlement et révocation des appareils ;
- vérification des identités et attestations de confiance ;
- politiques d'accès, autorisations, invitations et adhésions ;
- découverte publique et signalisation via NOSTR, sans conférer de droit d'accès ;
- transport pair-à-pair, synchronisation, réplication et persistance collaborative ;
- stockage technique, reprise, récupération, rotation des clés et révocation.

**ICARE ne porte que sa méthode maïeutique, ses contenus, ses référentiels et ses règles métier.** Il consomme les interfaces et les décisions d'autorisation fournies par pAIllasse. Il ne définit pas un second système d'identité, de confiance, de partage, de réseau ou de synchronisation.

## Conséquence pour ce dépôt

Les implémentations de collaboration, d'identité, d'accès, de réplication ou de synchronisation encore présentes dans ce dépôt sont des composants historiques ou transitoires. Leur présence ne change pas la frontière cible et ne doit pas conduire à développer ici une seconde infrastructure.

Toute évolution de ces capacités doit être conçue dans pAIllasse, puis consommée ici au travers de contrats publics et versionnés. Les données métier et la méthode ICARE restent dans ce dépôt ; les mécanismes génériques qui les transportent, les protègent ou les partagent relèvent de pAIllasse.

## Règles de dépendance

1. La dépendance va d'ICARE vers pAIllasse, jamais l'inverse.
2. Une découverte NOSTR, une invitation ou la possession d'un lien ne donne aucun accès aux données.
3. L'identité technique d'un appareil, la reconnaissance d'une personne et l'autorisation sur un projet sont trois décisions distinctes.
4. ICARE ne réimplémente pas localement une capacité déjà portée par pAIllasse.
5. Le transfert des composants historiques doit préserver les données existantes et expliciter les étapes de migration ; la documentation ne prétend pas que ce transfert est déjà achevé.

