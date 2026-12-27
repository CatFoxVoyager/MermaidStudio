# Guide de démarrage rapide

Prenez en main MermaidStudio en quelques minutes !

## 1. Configuration initiale

### Ouvrir MermaidStudio
1. Rendez-vous sur [www.mermaidstudio.net](https://www.mermaidstudio.net)
2. L'application se charge directement dans votre navigateur
3. Aucune inscription requise — tout est stocké localement sur votre appareil (IndexedDB)

### Familiarisez-vous
- **Barre latérale** : vos fichiers et dossiers
- **Espace de travail** : onglets d'éditeur (Code + Aperçu en direct côte à côte, ou l'éditeur **Visuel** par glisser-déposer)
- **Barre d'état** : statut actuel et informations

> **Nouveautés** : le menu **Échelle de l'interface** avec ajustement automatique et préréglages de 10 à 200 % (v3.2/v3.3), une **boîte de dialogue de nommage** lors de la création d'un diagramme (v3.2), des **commandes de zoom** dans l'aperçu (v1.7) et une **interface en français** (basculez entre EN/FR dans le menu, v1.6).

## 2. Créer votre premier diagramme

### Option A : Partir de zéro
1. Cliquez sur **« Nouveau diagramme »** dans la barre d'outils
2. Nommez le diagramme dans la boîte de dialogue et confirmez (un nom par défaut est pré-rempli)
3. Saisissez votre code Mermaid dans l'éditeur
4. L'aperçu en direct se met à jour automatiquement

```mermaid
flowchart TD
    A[Start] --> B[Hello World!]
    B --> C[End]
```

### Option B : Utiliser un modèle
1. Cliquez sur le bouton **« Modèles »**
2. Choisissez une catégorie (logigrammes, séquences, etc.)
3. Cliquez sur « Utiliser le modèle »

### Option C : Générer avec l'IA
1. Cliquez sur l'icône d'éclair (**« Générer avec IA »**)
2. Saisissez : « Créer un logigramme simple »
3. Générez — l'IA s'exécute **dans le navigateur, sur votre GPU** (WebGPU), sans compte ni clé API

## 3. Édition de base

### Logigramme simple
```mermaid
flowchart LR
    Start --> Process --> End
```

- **Saisissez directement** dans l'éditeur
- **L'aperçu se met à jour** au fil de la frappe
- **Les erreurs** s'affichent en texte rouge

### Éléments courants
```mermaid
flowchart TD
    A[(Start)] --> B[Process]
    B --> C{Decision}
    C -->|Yes| D[Action 1]
    C -->|No| E[Action 2]
    D --> F[(End)]
    E --> F
```

### Raccourcis clavier
- `Ctrl/Cmd + S` : Enregistrer
- `Ctrl/Cmd + N` : Nouveau
- `Ctrl/Cmd + K` : Palette de commandes
- `Ctrl/Cmd + /` : Basculer l'assistant IA
- `F11` : Aperçu en plein écran

## 4. Enregistrer et organiser

### Enregistrer les diagrammes
1. **L'enregistrement automatique** se fait au fil de la frappe
2. **L'enregistrement manuel** avec `Ctrl + S`
3. **Enregistrer sous** pour créer une copie

### Créer des dossiers
1. Cliquez sur **« + »** dans la barre latérale
2. Saisissez le nom du dossier
3. Faites glisser les diagrammes dans les dossiers

### Ajouter des étiquettes
Lors de l'enregistrement :
1. Saisissez les étiquettes séparées par des virgules
2. Exemple : `flowchart, user, onboarding`

## 5. Exporter votre travail

### Export rapide
1. Cliquez sur le bouton **« Exporter »** (ou `Ctrl/Cmd + E`)
2. Choisissez un format :
   - PNG (pour les documents)
   - SVG (vectoriel, redimensionnable)
   - Copier en Markdown, le code d'intégration ou le lien de partage

### Partager en ligne
1. Cliquez sur **« Partager »**
2. Copiez le lien — le diagramme est encodé dans l'URL elle-même
3. Toute personne qui ouvre le lien voit le diagramme dans son navigateur ; rien n'est envoyé à un serveur

## 6. Fonctionnalités avancées

### Assistance par IA
- **Générer** : « Créer un parcours de connexion utilisateur »
- **Réparer** : sélectionnez l'erreur + « Réparer avec IA »
- **Améliorer** : sélectionnez le texte + « Améliorer avec IA »

### Historique des versions
1. Cliquez sur **« Historique des versions »** (dans le menu « Plus d'actions » de l'espace de travail)
2. Consultez les 50 dernières versions
3. Restaurez n'importe quelle version en un clic

### Éditeur visuel
1. Cliquez sur **« Éditeur visuel »**
2. Faites glisser des formes sur le canevas
3. Connectez les nœuds automatiquement
4. Appliquez des couleurs et des polices

## 7. Tâches courantes

### Créer un logigramme
```mermaid
flowchart TD
    Start --> Input
    Input --> Validate
    Validate -->|Valid| Process
    Validate -->|Invalid| Error
    Process --> End
    Error --> Input
```

### Créer un diagramme de séquence
```mermaid
sequenceDiagram
    participant User
    participant System

    User->>System: Login
    System->>System: Verify credentials
    System-->>User: Login success
```

### Créer un diagramme de classes
```mermaid
classDiagram
    class User {
        +string name
        +string email
        +login()
        +logout()
    }

    class Order {
        +string id
        +Date date
        +addItem()
    }

    User "1" -- "0..*" Order : places
```

## 8. Dépannage

### L'aperçu ne fonctionne pas ?
- Vérifiez les erreurs de syntaxe — l'aperçu affiche le message d'erreur de Mermaid
- Assurez-vous que les crochets et accolades sont fermés
- Utilisez **Réparer avec IA** depuis l'assistant IA

### L'IA ne répond pas ?
- L'IA s'exécute localement sur votre GPU via **WebGPU** — pas de clé API ni de téléchargement de modèle en cours de session
- Utilisez un navigateur compatible WebGPU (Chrome ou Edge ; la prise en charge par Safari varie)
- Choisissez une taille de machine plus petite (« low ») dans les paramètres de l'IA si le chargement échoue

### Performances lentes ?
- Fermez les onglets inutilisés
- Videz le cache du navigateur
- Utilisez le mode navigation privée

## 9. Astuces et conseils

### Conseils de productivité
1. **Utilisez des modèles** pour les diagrammes courants
2. **Les raccourcis clavier** font gagner du temps
3. **L'assistance par IA** accélère la création
4. **L'historique des versions** évite la perte de données

### Bonnes pratiques
1. **Commencez simple**, puis ajoutez de la complexité
2. **Utilisez des commentaires** (`%% This is a note`)
3. **Organisez** avec des dossiers et des étiquettes
4. **Exportez régulièrement** vos diagrammes importants

## Besoin d'aide ?

- **Menu d'aide** : cliquez sur Aide dans l'application
- **Raccourcis clavier** : consultez la liste complète dans Aide
- **Signaler des problèmes** : [dépôt GitHub](https://github.com/CatFoxVoyager/MermaidStudio/issues)

---

**Étapes suivantes** :
- Essayez les [tutoriels complets](./tutorials.md)
- Consultez la [documentation de l'API](../../api/README.md)

Bonne création de diagrammes !

*Mis à jour : 2026-12-07*
