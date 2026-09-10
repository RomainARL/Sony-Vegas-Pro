# Étude IA

Application personnelle de révision assistée par IA (PDF + chat RAG + quiz + flashcards + notes),
réalisée à partir du cahier des charges type Graspr AI. Usage personnel uniquement : pas de compte,
pas de paiement, une seule base de données locale dans le navigateur.

## Démarrer

```bash
npm install
npm run dev
```

Ouvre l'app, va dans **Réglages** (en haut à droite dans `/app`) et renseigne ta clé API Anthropic.
Elle est stockée uniquement dans IndexedDB, dans ton navigateur, et n'est envoyée qu'à
`api.anthropic.com`.

## Fonctionnement

- **Accueil (`/`)** : compte à rebours avant l'examen, emploi du temps éditable, reprise du dernier
  document ouvert.
- **Espace de révision (`/app`)** : import de PDF (glisser-déposer), organisation en dossiers/matières,
  puis pour chaque document : lecture avec surlignage → explication IA, chat RAG multi-documents avec
  citations cliquables, résumé + points clés, quiz, flashcards (répétition espacée façon SM-2),
  vrai/faux, et un éditeur de notes (Tiptap) avec épinglage de pages et enrichissement IA.
- Les onglets **Cours vidéo** et **Transcription audio** sont volontairement des stubs : le cahier
  des charges les place en dernier dans la roadmap V1 (coût/complexité disproportionnés).

## Choix techniques (et simplifications assumées)

Tout tourne dans le navigateur, sans backend :

- **Stockage** : IndexedDB via Dexie (documents, chunks, notes, quiz, flashcards, emploi du temps,
  réglages). Pas de serveur, pas de synchronisation multi-appareils.
- **IA** : appels directs côté client à l'API Messages d'Anthropic, avec la clé de l'utilisateur.
  Adapté à un usage personnel comme précisé dans le cahier des charges.
- **RAG** : au lieu d'une base vectorielle (pgvector/Pinecone) + API d'embeddings, la recherche de
  passages pertinents utilise un index TF-IDF + similarité cosinus calculé localement
  (`src/lib/retrieval.ts`). Largement suffisant pour un corpus de documents personnel, sans appel API
  supplémentaire par chunk.
- **Citations PDF** : le clic sur une citation fait défiler jusqu'à la bonne page (et la met en
  surbrillance brièvement), plutôt qu'un surlignage au pixel près du passage exact.

## Stack

React + TypeScript + Vite, Tailwind CSS, Dexie (IndexedDB), pdf.js, Tiptap.
