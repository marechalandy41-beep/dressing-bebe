# Dressing de bébé 👶

Appli pour préparer la garde-robe de bébé avant (et après) son arrivée, à deux.

- **Préparation** : objectifs par taille et par catégorie (pré-remplis pour Naissance et 1 mois), barre de progression, ce qui manque, pièces encore à laver.
- **Dressing** : inventaire par taille, quantités, lavé/pas lavé, achat/cadeau/prêt avec « offert par ».
- **Partage** : l'autre parent crée son compte et saisit le code d'invitation (Réglages). Les ajouts s'affichent en direct.

Stack : Vite + React + TypeScript, Supabase (projet `dressing-bebe`, ref `wnhcqwohgfdkmmueluyk`, Paris), sécurisé par RLS par foyer.

## Lancer en local
```
npm install
npm run dev
```

## Déployer sur Vercel
Importer le repo GitHub dans Vercel (preset Vite détecté). Variables facultatives (valeurs par défaut déjà dans le code) : voir `.env.example`.
Ensuite, dans Supabase > Authentication > URL Configuration, mettre l'URL Vercel comme « Site URL » pour que le lien de confirmation d'e-mail renvoie vers l'appli.
