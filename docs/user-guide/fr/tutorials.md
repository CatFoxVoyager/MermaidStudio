# Tutoriels

Bienvenue dans la section des tutoriels de MermaidStudio ! Ce guide vous fait parcourir des scénarios courants, avec des instructions pas à pas.

> **Nouveautés de la palette de formes** : 12 nouvelles formes de nœuds ont été ajoutées (v1.5), dont `double-circle` — écrite `((( Node )))` dans le code ou choisie dans l'éditeur visuel. Les formes peuvent aussi être déclarées avec la syntaxe de directive `@{ shape: double-circle }`.

> **Nouveautés de Mermaid 13** : l'export ASCII, les diagrammes JSON/YAML, les diagrammes imbriqués, le clic-vers-la-source, la disposition Grid et le jeu de thèmes v13. Le tutoriel 7 les présente un par un.

## Tutoriel 1 : Créer un parcours d'inscription

### Objectif : Créer un logigramme complet de parcours d'inscription

```mermaid
flowchart TD
    A[Start] --> B[Enter Email]
    B --> C{Valid Email?}
    C -->|No| D[Show Error]
    D --> B
    C -->|Yes| E[Check if Exists]
    E --> F{User Exists?}
    F -->|Yes| G[Show "Email Taken"]
    G --> B
    F -->|No| H[Create Account]
    H --> I[Send Welcome Email]
    I --> J[End]
```

### Instructions pas à pas

#### 1. Démarrer le diagramme
1. Cliquez sur « Nouveau diagramme » dans la barre d'outils
2. Sélectionnez le modèle « Flowchart »
3. Donnez-lui un titre : « Parcours d'inscription utilisateur »

#### 2. Créer le flux de base

```mermaid
flowchart TD
    A[Start] --> B[Enter Email]
    B --> C{Valid Email?}
    C --> D[Create Account]
    D --> E[End]
```

- Saisissez le code ci-dessus dans l'éditeur
- L'aperçu se met à jour automatiquement

#### 3. Ajouter la gestion des erreurs

```mermaid
flowchart TD
    A[Start] --> B[Enter Email]
    B --> C{Valid Email?}
    C -->|No| D[Show Error]
    D --> B
    C -->|Yes| E[Create Account]
    E --> F[End]
```

- Ajoutez la logique conditionnelle avec ses branches
- Utilisez `|No|` et `|Yes|` pour étiqueter les branches

#### 4. Ajouter la vérification de l'existence de l'utilisateur

```mermaid
flowchart TD
    A[Start] --> B[Enter Email]
    B --> C{Valid Email?}
    C -->|No| D[Show Error]
    D --> B
    C -->|Yes| E{User Exists?}
    E -->|Yes| F[Show "Email Taken"]
    F --> B
    E -->|No| G[Create Account]
    G --> H[End]
```

- Ajoutez la décision de vérification de l'existence
- Créez des boucles de retour pour les erreurs

#### 5. Finitions

```mermaid
flowchart TD
    A[Start] --> B[Enter Email]
    B --> C{Valid Email?}
    C -->|No| D[Show Error]
    D --> B
    C -->|Yes| E{User Exists?}
    E -->|Yes| F[Show "Email Taken"]
    F --> B
    E -->|No| G[Create Account]
    G --> H[Send Welcome Email]
    H --> I[End]
```

- Ajoutez l'étape d'envoi de l'e-mail de bienvenue
- Mettez en forme avec un espacement cohérent

#### 6. Mettre le diagramme en forme

Utilisez l'éditeur visuel pour :
- Modifier les couleurs selon le type de nœud
- Ajouter des icônes aux formes
- Ajuster l'espacement et la disposition
- Rendre le diagramme plus agréable à regarder

### Code complet

```mermaid
flowchart TD
    A([Start]) --> B[Enter Email]
    B --> C{Valid Email?}
    C -->|No| D[<b>Show Error</b><br/>Invalid format]
    D --> B
    C -->|Yes| E{User Exists?}
    E -->|Yes| F[<b>Email Taken</b><br/>Choose another]
    F --> B
    E -->|No| G[<b>Create Account</b><br/>Save user data]
    G --> H[<b>Send Email</b><br/>Welcome message]
    H --> I([End])

    style A fill:#4CAF50,stroke:#388E3C,color:white
    style I fill:#4CAF50,stroke:#388E3C,color:white
    style D fill:#f44336,stroke:#d32f2f,color:white
    style F fill:#ff9800,stroke:#f57c00,color:white
    style B fill:#2196F3,stroke:#1976D2,color:white
    style G fill:#9C27B0,stroke:#7B1FA2,color:white
    style H fill:#FF9800,stroke:#F57C00,color:white
```

---

## Tutoriel 2 : Diagramme de séquence d'un achat en ligne

### Objectif : Modéliser le processus de validation de commande dans une application e-commerce

```mermaid
sequenceDiagram
    participant User
    participant Cart
    participant Payment
    participant Inventory
    participant Order

    User->>Cart: Add to Cart
    Cart-->>User: Cart Updated

    User->>Cart: View Cart
    Cart-->>User: Display Items

    User->>Payment: Checkout
    Payment->>Inventory: Check Stock
    Inventory-->>Payment: Stock Available

    Payment->>User: Payment Form
    User->>Payment: Enter Details
    Payment->>Payment: Process Payment
    Payment-->>User: Payment Success

    Payment->>Order: Create Order
    Order-->>User: Order Confirmed

    Order->>Inventory: Reserve Items
    Inventory-->>Order: Items Reserved
```

### Mise en œuvre pas à pas

#### 1. Créer la structure de base

```mermaid
sequenceDiagram
    participant User
    participant Cart
    participant Payment
    participant Order

    User->>Cart: Add to Cart
    Cart-->>User: Cart Updated

    User->>Cart: View Cart
    Cart-->>User: Display Items
```

- Définissez d'abord tous les participants
- Ajoutez les premières interactions avec le panier

#### 2. Ajouter le processus de validation de commande

```mermaid
sequenceDiagram
    participant User
    participant Cart
    participant Payment
    participant Order

    User->>Cart: Add to Cart
    Cart-->>User: Cart Updated

    User->>Cart: View Cart
    Cart-->>User: Display Items

    User->>Payment: Checkout
    Payment->>Order: Create Order
    Order-->>User: Order Confirmed
```

- Ajoutez le déclenchement de la validation de commande
- Reliez-le à la création de la commande

#### 3. Ajouter le flux de paiement

```mermaid
sequenceDiagram
    participant User
    participant Cart
    participant Payment
    participant Order

    User->>Cart: Add to Cart
    Cart-->>User: Cart Updated

    User->>Cart: View Cart
    Cart-->>User: Display Items

    User->>Payment: Checkout
    Payment->>User: Payment Form
    User->>Payment: Enter Details
    Payment->>Payment: Process Payment
    Payment-->>User: Payment Success

    Payment->>Order: Create Order
    Order-->>User: Order Confirmed
```

- Ajoutez l'interaction avec le formulaire de paiement
- Incluez les étapes de traitement du paiement

#### 4. Ajouter la vérification du stock

```mermaid
sequenceDiagram
    participant User
    participant Cart
    participant Payment
    participant Inventory
    participant Order

    User->>Cart: Add to Cart
    Cart-->>User: Cart Updated

    User->>Cart: View Cart
    Cart-->>User: Display Items

    User->>Payment: Checkout
    Payment->>Inventory: Check Stock
    Inventory-->>Payment: Stock Available

    Payment->>User: Payment Form
    User->>Payment: Enter Details
    Payment->>Payment: Process Payment
    Payment-->>User: Payment Success

    Payment->>Order: Create Order
    Order-->>User: Order Confirmed
```

- Ajoutez le participant du service d'inventaire
- Incluez la validation du stock

#### 5. Ajouter le traitement de la commande

```mermaid
sequenceDiagram
    participant User
    participant Cart
    participant Payment
    participant Inventory
    participant Order

    User->>Cart: Add to Cart
    Cart-->>User: Cart Updated

    User->>Cart: View Cart
    Cart-->>User: Display Items

    User->>Payment: Checkout
    Payment->>Inventory: Check Stock
    Inventory-->>Payment: Stock Available

    Payment->>User: Payment Form
    User->>Payment: Enter Details
    Payment->>Payment: Process Payment
    Payment-->>User: Payment Success

    Payment->>Order: Create Order
    Order-->>User: Order Confirmed

    Order->>Inventory: Reserve Items
    Inventory-->>Order: Items Reserved
```

- Complétez le flux de commande
- Ajoutez la réservation de l'inventaire

### Mise en œuvre complète

```mermaid
sequenceDiagram
    participant User as Customer
    participant Cart as Shopping Cart
    participant Payment as Payment Service
    participant Inventory as Inventory System
    participant Order as Order Service
    participant Email as Email Service

    User->>Cart: Browse Products
    Cart-->>User: Display Products

    User->>Cart: Add to Cart
    Cart-->>User: Item Added

    User->>Cart: View Cart
    Cart-->>User: Show Cart Contents

    User->>Payment: Initiate Checkout
    Payment->>Cart: Get Cart Details
    Cart-->>Payment: Return Items

    Payment->>Inventory: Check Inventory
    Inventory-->>Payment: Stock Available

    Payment->>User: Show Payment Form
    User->>Payment: Enter Payment Info

    Payment->>Payment: Process Payment
    alt Successful Payment
        Payment-->>User: Payment Confirmed
        Payment->>Order: Create Order
        Order-->>Order: Generate Order ID
        Order->>Inventory: Reserve Items
        Inventory-->>Order: Items Reserved
        Order->>User: Order Confirmation
        Order->>Email: Send Confirmation
        Email-->>User: Email Sent
    else Payment Failed
        Payment-->>User: Payment Failed
        Payment->>User: Show Error
    end
```

---

## Tutoriel 3 : Concevoir le diagramme de classes d'un blog

### Objectif : Créer un modèle de domaine pour une application de blog

```mermaid
classDiagram
    class Post {
        +string id
        +string title
        +string content
        +Date createdAt
        +Date updatedAt
        +status: PostStatus
        +author: User
        +tags: Tag[]
        +comments: Comment[]

        +publish()
        +unpublish()
        +addComment(text)
        +updateContent(newContent)
        +addTag(tag)
    }

    class User {
        +string id
        +string username
        +string email
        +string password
        +Role role
        +Date joinedAt
        +posts: Post[]
        +comments: Comment[]

        +createPost(title, content)
        +deletePost(post)
        +editComment(comment, text)
        +changeRole(newRole)
    }

    class Comment {
        +string id
        +string content
        +Date createdAt
        +author: User
        +post: Post

        +edit(text)
        +delete()
        +report()
    }

    class Tag {
        +string id
        +string name
        +color: string
        +posts: Post[]

        +useIn(post)
        +removeFrom(post)
    }

    class PostStatus {
        <<enumeration>>
        DRAFT
        PUBLISHED
        ARCHIVED
    }

    class Role {
        <<enumeration>>
        ADMIN
        AUTHOR
        READER
    }

    User "1" -- "0..*" Post : creates
    User "1" -- "0..*" Comment : writes
    Post "1" -- "0..*" Comment : has
    Post "1" -- "0..*" Tag : tagged with
```

### Construire le diagramme de classes

#### 1. Définir les entités principales

```mermaid
classDiagram
    class Post {
        +string id
        +string title
        +string content
        +Date createdAt
        +Date updatedAt
        +status: PostStatus
        +author: User
        +tags: Tag[]
        +comments: Comment[]
    }

    class User {
        +string id
        +string username
        +string email
        +string password
        +Role role
        +Date joinedAt
    }

    class Comment {
        +string id
        +string content
        +Date createdAt
        +author: User
        +post: Post
    }
```

- Commencez par les entités de base
- Ajoutez les attributs principaux

#### 2. Ajouter les méthodes et les relations

```mermaid
classDiagram
    class Post {
        +string id
        +string title
        +string content
        +Date createdAt
        +Date updatedAt
        +status: PostStatus
        +author: User
        +tags: Tag[]
        +comments: Comment[]

        +publish()
        +unpublish()
        +addComment(text)
        +updateContent(newContent)
        +addTag(tag)
    }

    class User {
        +string id
        +string username
        +string email
        +string password
        +Role role
        +Date joinedAt
        +posts: Post[]
        +comments: Comment[]

        +createPost(title, content)
        +deletePost(post)
        +editComment(comment, text)
        +changeRole(newRole)
    }

    class Comment {
        +string id
        +string content
        +Date createdAt
        +author: User
        +post: Post

        +edit(text)
        +delete()
        +report()
    }

    User "1" -- "0..*" Post : creates
    User "1" -- "0..*" Comment : writes
    Post "1" -- "0..*" Comment : has
```

- Ajoutez des méthodes à chaque classe
- Définissez les relations

#### 3. Ajouter les classes complémentaires

```mermaid
classDiagram
    class Post {
        +string id
        +string title
        +string content
        +Date createdAt
        +Date updatedAt
        +status: PostStatus
        +author: User
        +tags: Tag[]
        +comments: Comment[]

        +publish()
        +unpublish()
        +addComment(text)
        +updateContent(newContent)
        +addTag(tag)
    }

    class User {
        +string id
        +string username
        +string email
        +string password
        +Role role
        +Date joinedAt
        +posts: Post[]
        +comments: Comment[]

        +createPost(title, content)
        +deletePost(post)
        +editComment(comment, text)
        +changeRole(newRole)
    }

    class Comment {
        +string id
        +string content
        +Date createdAt
        +author: User
        +post: Post

        +edit(text)
        +delete()
        +report()
    }

    class Tag {
        +string id
        +string name
        +color: string
        +posts: Post[]

        +useIn(post)
        +removeFrom(post)
    }

    class PostStatus {
        <<enumeration>>
        DRAFT
        PUBLISHED
        ARCHIVED
    }

    class Role {
        <<enumeration>>
        ADMIN
        AUTHOR
        READER
    }

    User "1" -- "0..*" Post : creates
    User "1" -- "0..*" Comment : writes
    Post "1" -- "0..*" Comment : has
    Post "1" -- "0..*" Tag : tagged with
```

- Ajoutez les classes d'énumération
- Complétez les relations

### Fonctionnalités avancées

#### Utiliser les notes et les stéréotypes

```mermaid
classDiagram
    class User {
        <<Entity>>
        +string id
        +string username
        +string email
        +Role role

        <<Service>>
        +authenticate(password)
        +logout()
    }

    class UserService {
        <<Service>>
        +login(email, password)
        +register(userData)
        +resetPassword(email)
    }

    note for User "Core user entity with authentication"
    note for UserService "Handles user-related operations"
```

#### Ajouter des contraintes

```mermaid
classDiagram
    class Post {
        +string id
        +string title
        +string content
        +author: User

        +validateContent()*
    }

    class Comment {
        +string id
        +string content
        +maxLength: 1000
    }

    Post "1" -- "0..*" Comment
    Post ..|> Content : extends

    class Content {
        <<abstract>>
        +string id
        +string content
    }
```

---

## Tutoriel 4 : Créer un diagramme d'architecture

### Objectif : Concevoir une architecture de microservices

```mermaid
graph TB
    subgraph "Client Layer"
        Web[Web Application]
        Mobile[Mobile App]
        API_Gateway[API Gateway]
    end

    subgraph "API Layer"
        Auth[Auth Service]
        Users[User Service]
        Products[Product Service]
        Orders[Order Service]
        Payments[Payment Service]
    end

    subgraph "Data Layer"
        Redis[(Redis Cache)]
        PostgreSQL[(PostgreSQL)]
        MongoDB[(MongoDB)]
        Kafka[(Kafka)]
    end

    subgraph "External Services"
        Stripe[Stripe API]
        Email[Email Service]
        Notification[Push Notification]
    end

    Web --> API_Gateway
    Mobile --> API_Gateway

    API_Gateway --> Auth
    API_Gateway --> Users
    API_Gateway --> Products
    API_Gateway --> Orders
    API_Gateway --> Payments

    Auth --> PostgreSQL
    Users --> PostgreSQL
    Products --> MongoDB
    Orders --> PostgreSQL
    Payments --> PostgreSQL

    Auth --> Redis
    Users --> Redis
    Products --> Redis
    Orders --> Redis

    Payments --> Kafka
    Orders --> Kafka

    Payments --> Stripe
    Orders --> Email
    Orders --> Notification

    style Web fill:#4CAF50,stroke:#388E3C,color:white
    style Mobile fill:#4CAF50,stroke:#388E3C,color:white
    style API_Gateway fill:#2196F3,stroke:#1976D2,color:white
    style Auth fill:#FF9800,stroke:#F57C00,color:white
    style Users fill:#9C27B0,stroke:#7B1FA2,color:white
    style Products fill:#9C27B0,stroke:#7B1FA2,color:white
    style Orders fill:#9C27B0,stroke:#7B1FA2,color:white
    style Payments fill:#f44336,stroke:#d32f2f,color:white
```

### Créer le diagramme d'architecture

#### 1. Définir les couches

```mermaid
graph TB
    subgraph "Client Layer"
        Web[Web Application]
        Mobile[Mobile App]
        API_Gateway[API Gateway]
    end

    subgraph "API Layer"
        Auth[Auth Service]
        Users[User Service]
        Products[Product Service]
        Orders[Order Service]
        Payments[Payment Service]
    end

    subgraph "Data Layer"
        Redis[(Redis Cache)]
        PostgreSQL[(PostgreSQL)]
        MongoDB[(MongoDB)]
    end
```

- Séparez le diagramme en couches logiques
- Ajoutez les composants principaux

#### 2. Ajouter les services externes

```mermaid
graph TB
    subgraph "Client Layer"
        Web[Web Application]
        Mobile[Mobile App]
        API_Gateway[API Gateway]
    end

    subgraph "API Layer"
        Auth[Auth Service]
        Users[User Service]
        Products[Product Service]
        Orders[Order Service]
        Payments[Payment Service]
    end

    subgraph "Data Layer"
        Redis[(Redis Cache)]
        PostgreSQL[(PostgreSQL)]
        MongoDB[(MongoDB)]
    end

    subgraph "External Services"
        Stripe[Stripe API]
        Email[Email Service]
    end
```

- Incluez les services tiers
- Montrez les intégrations

#### 3. Relier les composants

```mermaid
graph TB
    subgraph "Client Layer"
        Web[Web Application]
        Mobile[Mobile App]
        API_Gateway[API Gateway]
    end

    subgraph "API Layer"
        Auth[Auth Service]
        Users[User Service]
        Products[Product Service]
        Orders[Order Service]
        Payments[Payment Service]
    end

    subgraph "Data Layer"
        Redis[(Redis Cache)]
        PostgreSQL[(PostgreSQL)]
        MongoDB[(MongoDB)]
    end

    subgraph "External Services"
        Stripe[Stripe API]
        Email[Email Service]
    end

    Web --> API_Gateway
    Mobile --> API_Gateway

    API_Gateway --> Auth
    API_Gateway --> Users
    API_Gateway --> Products
    API_Gateway --> Orders
    API_Gateway --> Payments

    Auth --> PostgreSQL
    Users --> PostgreSQL
    Products --> MongoDB
    Orders --> PostgreSQL
    Payments --> PostgreSQL

    Payments --> Stripe
    Orders --> Email
```

- Ajoutez les connexions de flux de données
- Montrez les interactions entre services

#### 4. Mettre le diagramme en forme

```mermaid
graph TB
    subgraph "Client Layer"
        Web[Web Application]
        Mobile[Mobile App]
        API_Gateway[API Gateway]
    end

    subgraph "API Layer"
        Auth[Auth Service]
        Users[User Service]
        Products[Product Service]
        Orders[Order Service]
        Payments[Payment Service]
    end

    subgraph "Data Layer"
        Redis[(Redis Cache)]
        PostgreSQL[(PostgreSQL)]
        MongoDB[(MongoDB)]
    end

    subgraph "External Services"
        Stripe[Stripe API]
        Email[Email Service]
    end

    Web --> API_Gateway
    Mobile --> API_Gateway

    API_Gateway --> Auth
    API_Gateway --> Users
    API_Gateway --> Products
    API_Gateway --> Orders
    API_Gateway --> Payments

    Auth --> PostgreSQL
    Users --> PostgreSQL
    Products --> MongoDB
    Orders --> PostgreSQL
    Payments --> PostgreSQL

    Payments --> Stripe
    Orders --> Email

    style Web fill:#4CAF50,stroke:#388E3C,color:white
    style Mobile fill:#4CAF50,stroke:#388E3C,color:white
    style API_Gateway fill:#2196F3,stroke:#1976D2,color:white
    style Auth fill:#FF9800,stroke:#F57C00,color:white
    style Users fill:#9C27B0,stroke:#7B1FA2,color:white
    style Products fill:#9C27B0,stroke:#7B1FA2,color:white
    style Orders fill:#9C27B0,stroke:#7B1FA2,color:white
    style Payments fill:#f44336,stroke:#d32f2f,color:white
```

- Ajoutez des couleurs pour distinguer les composants
- Utilisez un style cohérent

---

## Tutoriel 5 : Générer des diagrammes avec l'IA

### Objectif : Utiliser l'IA pour créer et améliorer des diagrammes

### Générer un diagramme avec l'IA

1. **Ouvrir le panneau IA**
   - Cliquez sur l'icône en forme d'éclair
   - Aucune clé API n'est nécessaire — l'IA s'exécute dans le navigateur, sur votre GPU (WebGPU)
   - Choisissez une taille de machine (« low » ou « high ») dans les paramètres de l'IA si ce n'est pas déjà fait

2. **Rédiger une consigne claire**
   ```
   "Create a sequence diagram showing the user registration flow with email verification"
   ```

3. **Vérifier et modifier**
   - L'IA génère le diagramme
   - Relisez le code
   - Effectuez des ajustements manuels si nécessaire

### Consignes courantes pour l'IA

#### Pour les logigrammes
```
"Create a flowchart for an order processing system with these steps:
- User places order
- Check inventory
- Process payment
- Ship items
- Send confirmation email"
```

#### Pour les diagrammes de séquence
```
"Create a sequence diagram for a REST API authentication flow:
1. Client sends login request
2. Server validates credentials
3. Server generates JWT
4. Client stores JWT
5. Client includes JWT in subsequent requests"
```

#### Pour les diagrammes de classes
```
"Design a class diagram for a simple blog system with:
- User class with login/register
- Post class with title/content
- Comment class
- Tag class
- Show relationships between them"
```

### Améliorer des diagrammes existants

#### Corriger les erreurs
1. Sélectionnez l'erreur dans l'éditeur
2. Cliquez sur « Réparer avec IA »
3. L'IA proposera des corrections

#### Ajouter des détails
1. Sélectionnez une partie du diagramme
2. Cliquez sur « Améliorer avec IA »
3. Ajoutez des instructions comme :
   - « Ajouter des branches de gestion d'erreurs »
   - « Inclure des étapes plus détaillées »
   - « Ajouter des contrôles d'authentification »

### Bonnes pratiques pour l'IA

1. **Soyez précis** : incluez toutes les exigences dans la consigne
2. **Utilisez des exemples** : montrez des diagrammes similaires si possible
3. **Itérez** : générez plusieurs versions et combinez-les
4. **Relisez** : vérifiez toujours le résultat de l'IA
5. **Modifiez** : une retouche manuelle est souvent nécessaire

---

## Tutoriel 6 : Configurer et exporter

### Objectif : Apprendre à configurer les préférences et à exporter des diagrammes

### Personnaliser l'interface

1. **Paramètres du thème**
   - Basculez entre le mode sombre et le mode clair
   - Personnalisez les couleurs dans les paramètres avancés

2. **Préférences de l'éditeur**
   - Définissez la taille des tabulations
   - Configurez l'indentation automatique
   - Activez les numéros de ligne

3. **Paramètres de l'IA**
   - Choisissez une taille de machine (« low » ou « high ») — le modèle s'exécute localement via WebGPU, sans clé API
   - Chargez le modèle en mémoire ou déchargez-le

### Exporter des diagrammes

#### Exporter des images

1. Cliquez sur le bouton « Exporter » (ou `Ctrl/Cmd + E`)
2. Sélectionnez le format :
   - PNG pour les documents
   - SVG pour la mise à l'échelle sans perte
   - Copier en Markdown, code d'intégration (avec la version de Mermaid épinglée + SRI) ou lien de partage

#### Partager des diagrammes

1. Cliquez sur le bouton « Partager »
2. Le diagramme est encodé dans une URL (rien n'est envoyé à un serveur)
3. Copiez le lien et partagez-le

### Intégrer dans une documentation

#### Markdown
````markdown
### My Diagram

```mermaid
flowchart TD
    A[Start] --> B[Process]
    B --> C[End]
```
````

#### HTML
```html
<div class="mermaid">
  flowchart TD
    A[Start] --> B[Process]
    B --> C[End]
</div>

<script src="https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.min.js" integrity="sha384-TxQHtmX41zT7+Usuq2Lc2q3Scx8O5jnvSSzQp9Gc4i6ikEsihcZ8gi3eLehP3b5F" crossorigin="anonymous"></script>
<script>
  mermaid.initialize({ startOnLoad: true });
</script>
```

> **Remarque :** La version CDN ne contient que le cœur et n'inclut ni les plugins Mermaid ni les mises en page optionnelles (étiquettes HTML, mathématiques, icônes, rendu dessiné à la main, interactions, ELK, grille, Tidy Tree). Les intégrations collées s'affichent avec des étiquettes texte SVG et les mises en page par défaut.

### Enregistrer comme modèle

1. Créez un diagramme réutilisable
2. Cliquez sur « Enregistrer comme modèle »
3. Ajoutez un nom et une description
4. Ajoutez des étiquettes pour l'organisation
5. Accédez-y depuis la bibliothèque de modèles

### Opérations par lots

#### Copier entre projets
1. Ouvrez le diagramme source
2. Cliquez sur « Copier dans le presse-papiers »
3. Collez-le dans le projet cible
4. Ajustez au besoin

---

## Tutoriel 7 : Les nouveautés de Mermaid 13

### Objectif : Utiliser les ajouts de la v13 — export ASCII, diagrammes JSON/YAML, diagrammes imbriqués, clic vers la source et mise en page Grille

### Exporter en ASCII et copier le résultat

1. Ouvrez un logigramme et appuyez sur **Exporter**
2. Choisissez **Exporter en ASCII** — le diagramme est téléchargé sous le nom `diagram_title.txt`, dessiné avec des caractères texte
3. Ouvrez le fichier dans un terminal ou un éditeur à chasse fixe ; le rendu ASCII est destiné aux journaux, aux messages de commit et à la documentation
4. Choisissez plutôt **Copier en ASCII** pour placer le même texte dans le presse-papiers
5. Si le moteur a omis des détails, la boîte de dialogue affiche un avertissement — les exports SVG et PNG conservent chaque détail
6. Passez à une famille de diagrammes que le moteur ne sait pas rendre en texte : les deux actions ASCII disparaissent de la boîte de dialogue

### Dessiner un document JSON ou YAML

1. **Nouveau diagramme** → **Modèles** → **JSON Diagram** → **API Response**
2. Ouvrez l'**Éditeur visuel** : le canevas est en lecture seule et le bandeau en explique la raison (« Lecture seule — les diagrammes JSON/YAML ne peuvent pas être modifiés visuellement »)
3. Restez dans l'éditeur de code ; modifiez une valeur (par exemple `"status": "shipped"`) et regardez l'aperçu se redessiner
4. Répétez avec **YAML Diagram** → **Service Configuration** ; la même règle de lecture seule s'applique
5. Appliquez un thème à l'un ou l'autre comme à n'importe quel diagramme : le sélecteur de thème v13 (Default/Dark, Classic/Classic Dark, …) fonctionne sur les deux familles

### Imbriquer un diagramme dans un diagramme

1. Ouvrez **Modèles** → **Flowchart with Embedded Diagram** (ou **State Diagram with Embedded Chart**)
2. L'hôte contient un bloc tel que `mermaid seq["Request Flow"] { sequenceDiagram … }` à l'intérieur d'un logigramme
3. L'aperçu dessine le diagramme imbriqué comme un sous-diagramme encadré, et la barre d'outils de l'aperçu affiche une pastille **Lecture seule** car l'hôte ne peut pas être modifié visuellement
4. Ajoutez un cinquième niveau d'imbrication pour observer le mode d'échec : l'aperçu affiche une carte d'erreur indiquant la limite d'imbrication et la ligne
5. Supprimez le niveau supplémentaire ; à quatre niveaux, le rendu est normal

### Clic vers la source

1. Affichez un logigramme comportant plusieurs nœuds
2. Cliquez sur un nœud dans l'aperçu : l'éditeur sélectionne sa plage source, la fait défiler jusqu'à elle et fait clignoter un surlignage pendant environ deux secondes
3. Cliquez sur une arête : la même chose se produit pour la ligne source de l'arête
4. Cliquez sur le canevas vide : la sélection de l'aperçu est effacée

### Disposer les nœuds sur une grille

1. Ouvrez **Style avancé** (la bascule du même nom dans la barre d'outils de l'aperçu)
2. Réglez **Moteur de mise en page** sur **Grille** — disponible pour les logigrammes, les diagrammes de classes, d'états, ER, d'exigences, de cas d'utilisation, agentflow, d'architecture, mindmap, JSON et YAML
3. Les options de grille apparaissent : colonnes (auto ou un nombre), écart entre lignes, écart entre colonnes, écart dans une cellule, alignement horizontal et alignement vertical
4. Réglez 3 colonnes et un écart de lignes/colonnes, puis désactivez la grille pour comparer avec Dagre

### Stabiliser un rendu dessiné à la main

1. Activez la bascule **Dessiné à la main** dans les options de style de l'éditeur visuel
2. Définissez une **graine** numérique ; les traits du croquis restent identiques d'un rendu et d'un export à l'autre
3. Effacez la graine pour laisser le moteur choisir de nouveaux traits à chaque fois

---

## Conclusion

Ces tutoriels couvrent les cas d'usage les plus courants de MermaidStudio. Entraînez-vous avec différents types de diagrammes et explorez les fonctionnalités d'IA pour créer rapidement des diagrammes professionnels. Pensez à enregistrer régulièrement votre travail et à utiliser l'historique des versions pour les diagrammes importants.

*Mis à jour : 2026-12-25*
