<!-- site-pointer -->
> Ce guide est aussi publié sur [www.mermaidstudio.net/fr/docs](https://www.mermaidstudio.net/fr/docs/).
<!-- /site-pointer -->

# Guide d'utilisation de MermaidStudio

Bienvenue dans MermaidStudio ! Ce guide vous aide à démarrer avec la création, la modification et la gestion de diagrammes Mermaid à l'aide de notre éditeur web moderne.

## Table des matières

1. [Premiers pas](#premiers-pas)
2. [Créer votre premier diagramme](#créer-votre-premier-diagramme)
3. [Utiliser l'éditeur](#utiliser-léditeur)
4. [Échelle de l'interface](#échelle-de-linterface)
5. [Utiliser l'éditeur visuel](#utiliser-léditeur-visuel)
6. [Assistance IA](#assistance-ia)
7. [Gérer vos diagrammes](#gérer-vos-diagrammes)
8. [Modèles et bibliothèques](#modèles-et-bibliothèques)
9. [Exporter et partager](#exporter-et-partager)
10. [Raccourcis clavier](#raccourcis-clavier)
11. [Résolution des problèmes](#résolution-des-problèmes)

## Premiers pas

### Qu'est-ce que MermaidStudio ?

MermaidStudio est un éditeur web moderne pour créer et modifier des diagrammes Mermaid. Il offre :

- **Éditeur de code** : éditeur de code avec coloration syntaxique et aperçu en direct
- **Éditeur visuel** : interface glisser-déposer pour créer des diagrammes visuellement
- **Intégration IA** : génération et assistance de diagrammes par IA
- **Prise en charge de plusieurs onglets** : travaillez sur plusieurs diagrammes simultanément
- **Historique des versions** : suivez les modifications et revenez aux versions précédentes
- **Bibliothèque de modèles** : modèles prêts à l'emploi pour les diagrammes courants
- **Options d'export** : SVG, PNG, texte ASCII, Markdown, code d'intégration CDN, ou partage par lien

### Configuration requise

- Navigateur web moderne (Chrome, Firefox, Safari, Edge)
- Connexion Internet pour les fonctions IA (facultative pour une utilisation hors ligne)
- Aucune installation requise — fonctionne directement dans votre navigateur

### Accéder à MermaidStudio

1. Rendez-vous sur [www.mermaidstudio.net](https://www.mermaidstudio.net/)
2. L'application se charge directement dans votre navigateur
3. Aucune inscription requise : commencez immédiatement !

## Créer votre premier diagramme

### Démarrer un nouveau diagramme

1. Cliquez sur le bouton **« Nouveau diagramme »** dans la barre d'outils supérieure
2. Une boîte de dialogue demande le nom du diagramme (un nom par défaut est pré-rempli) — confirmez pour
   le créer, annulez pour abandonner (ajouté en v3.2)
3. Un nouvel onglet s'ouvre avec un diagramme vide
4. Vous pouvez maintenant commencer à saisir votre syntaxe Mermaid

### Choisir un type de diagramme

Mermaid prend en charge différents types de diagrammes. Voici les plus courants :

```mermaid
flowchart TD
    A[Start] --> B{Choose Type}
    B --> C[Flowchart]
    B --> D[Sequence Diagram]
    B --> E[Class Diagram]
    B --> F[State Diagram]
    C --> G[Process Flow]
    D --> H[Interactions]
    E --> I[Objects/Classes]
    F --> J[State Changes]
```

### Syntaxe Mermaid de base

#### Logigramme
```mermaid
flowchart LR
    Start --> Process --> Decision --> End
    Decision -->|Yes| Process
    Decision -->|No| End
```

#### Diagramme de séquence
```mermaid
sequenceDiagram
    participant User
    participant System
    participant Database

    User->>System: Login Request
    System->>Database: Check Credentials
    Database-->>System: Return Result
    System-->>User: Login Response
```

#### Diagramme de classes
```mermaid
classDiagram
    class User {
        +string name
        +string email
        +login()
        +logout()
    }
    class Order {
        +string orderId
        +Date date
        +addItem()
        +removeItem()
    }
    User "1" -- "0..*" Order : places
```

### Documents de données et diagrammes imbriqués (Mermaid 13, bêta)

Deux familles s'ajoutent aux diagrammes classiques :

- **Documents JSON et YAML** — commencez le corps par `json` ou `yaml`, puis collez le document. Les modèles **JSON Diagram** et **YAML Diagram** de la bibliothèque de modèles sont des exemples fonctionnels. L'éditeur visuel est en lecture seule pour ces familles : leur corps contient des chaînes arbitraires que l'analyseur ligne par ligne de l'éditeur visuel ne peut pas réécrire de façon sûre, le canevas affiche donc une bannière **Lecture seule** à la place. L'éditeur de code et l'aperçu fonctionnent normalement.
- **Diagrammes imbriqués** — un logigramme ou un diagramme d'états peut héberger un autre diagramme dans un bloc `mermaid <id> { … }`, comme le montrent les modèles **Flowchart with Embedded Diagram** et **State Diagram with Embedded Chart**. Les diagrammes hôtes sont eux aussi en lecture seule dans l'éditeur visuel, et l'imbrication est limitée à quatre niveaux : un bloc plus profond fait échouer le rendu avec une carte d'erreur indiquant la limite d'imbrication et la ligne.

## Utiliser l'éditeur

### L'interface principale

![MermaidStudio Interface](../images/interface.png)

L'interface se compose de :

1. **Barre d'outils supérieure** : actions et outils principaux
2. **Barre latérale** : navigation dans les fichiers/dossiers et accès rapide
3. **Espace de travail** : panneaux d'éditeur et d'aperçu
4. **Barre d'état** : état actuel et informations

### Fonctionnalités de l'éditeur de code

1. **Coloration syntaxique** : la syntaxe Mermaid est colorée pour une meilleure lisibilité
2. **Aperçu en direct** : mise à jour pendant la saisie avec un délai de 300 ms
3. **Affichage des erreurs** : les erreurs de syntaxe s'affichent en temps réel
4. **Autocomplétion** : propose des suggestions pour les mots-clés Mermaid

#### Utiliser l'éditeur

```typescript
// Start typing your diagram code
const diagramCode = `flowchart TD
    A[Start] --> B{Condition}
    B -->|Yes| C[Action 1]
    B -->|No| D[Action 2]
`;

// The preview updates automatically
renderDiagram(diagramCode, 'my-diagram');
```

### Du clic à la source

Cliquez sur un nœud ou un lien dans l'aperçu : l'éditeur sélectionne la plage de source correspondante et la fait défiler dans la vue. La plage clignote brièvement pendant environ deux secondes, puis le surlignage disparaît et la sélection reste en place pour que vous puissiez modifier immédiatement. Un clic sur un canevas vide efface en revanche la sélection de l'aperçu.

La fonction clic-vers-source s'appuie sur les plages d'AST de Mermaid pour le rendu courant. Lorsque le diagramme comporte une erreur de syntaxe, il n'existe pas de carte d'AST : le clic revient alors à la recherche de nœud ligne par ligne, ou ne fait rien.

### Vue fractionnée

Utilisez la vue fractionnée pour voir à la fois le code et l'aperçu :

- **Faites glisser le séparateur** pour redimensionner les panneaux
- **Cliquez sur l'icône plein écran** pour l'aperçu plein écran
- **Affichez ou masquez le panneau IA** à droite pour l'assistance

### Étiquettes HTML et étiquettes d'image

Le comportement des étiquettes de Mermaid 13 dépend de l'activation du plugin html-labels :

- **Dans le navigateur :** le plugin html-labels affiche le HTML des étiquettes (`<b>`, `<span>`, `<br>`, …) sous forme de HTML assaini à l'intérieur de l'étiquette montée, et Mermaid n'émet aucun avertissement `HTML_NOT_RENDERED`. MermaidStudio exécute de nouveau son propre assainisseur SVG après le montage, avant que le diagramme n'atteigne l'aperçu, l'éditeur visuel ou l'export. Lorsque le plugin n'est pas actif (tests jsdom, ou intégration CDN limitée au cœur), les balises telles que `<span>` ne sont pas rendues en HTML : elles apparaissent comme du texte échappé dans l'étiquette et Mermaid émet un avertissement `HTML_NOT_RENDERED`. Une balise `<br>` scinde l'étiquette en lignes distinctes dans les deux cas.
- **Étiquettes d'image (`imageLabels`) :** les étiquettes d'image sont désactivées par défaut. Les images Markdown telles que `![alt](https://...)` dans une étiquette ne se chargent pas et ne créent aucun élément image ; le texte reste littéral. Les étiquettes HTML `<img>` sont refusées par la politique d'images html-labels, jamais préchargées, et retombent sur du texte SVG échappé au lieu d'une image HTML. Un nœud de forme `img` (`A@{ img: "data:image/png;..." }`) n'est pas concerné et affiche toujours sa propre image à partir de l'URI de données explicite. Seules les URL d'image `https` et les URI raster `data:image/...` sont conservées ; `data:image/svg+xml` et les sources d'image relatives sont supprimées par l'assainisseur.

## Échelle de l'interface

L'échelle de l'interface contrôle la taille de rendu de toute l'application — éditeur,
aperçu, menus et boîtes de dialogue ensemble (ajoutée en v3.2, affinée en v3.3). Ouvrez
**Échelle de l'interface…** depuis la barre supérieure, ou recherchez « scale » dans la palette
de commandes (`Ctrl/Cmd + K`).

- **Auto (par défaut)** : avant que vous ne choisissiez une valeur, l'application choisit une
  échelle adaptée à votre écran — les affichages d'une largeur comprise entre 768 et 1440 px
  reçoivent une échelle ajustée (jusqu'à 67 %) ; tout ce qui est plus large ou plus étroit reste
  à 100 %. Une notification unique annonce l'échelle appliquée, avec une action **Modifier** pour
  l'ajuster.
- **Préréglages** : une grille de 12 préréglages de 10 % à 200 % (10, 25, 50, 67, 75,
  80, 90, 100, 110, 125, 150, 200).
- **Raccourcis** (`Alt` sous Windows/Linux, `Ctrl` sous macOS) : `+` pour agrandir,
  `−` pour réduire, `0` pour revenir à 100 %. Ils restent actifs pendant la saisie dans
  l'éditeur et remplacent les touches de zoom natives du navigateur.
- Votre choix est conservé par navigateur (localStorage) ; il n'est pas synchronisé entre
  les appareils.

## Utiliser l'éditeur visuel

### Accéder au mode visuel

1. Cliquez sur le bouton **« Éditeur visuel »** dans la barre d'outils
2. Passez de la vue code à l'interface glisser-déposer

### Diagrammes en lecture seule

Certains contenus s'ouvrent en lecture seule dans l'éditeur visuel : une bannière sur le canevas en explique la raison, et les nœuds ne peuvent être ni déplacés, ni ajoutés, ni restylés.

- **Diagrammes JSON/YAML** — « Lecture seule — les diagrammes JSON/YAML ne peuvent pas être modifiés visuellement »
- **Diagrammes imbriqués** — « Lecture seule — les diagrammes avec blocs imbriqués ne peuvent pas être modifiés visuellement » ; tout l'hôte est verrouillé, pas seulement le bloc imbriqué. La barre d'outils de l'aperçu affiche aussi une pastille **Lecture seule** pour ces diagrammes.
- **Métadonnées du corps** — contenu utilisant des directives `@{…}` que l'analyseur ligne par ligne ne peut pas traiter entièrement

Passez à l'éditeur de code pour ces diagrammes ; l'aperçu et tous les exports fonctionnent toujours.

### Créer un diagramme visuellement

1. **Faites glisser des formes** depuis la barre d'outils
2. **Reliez les nœuds** en faisant glisser depuis les points de connexion
3. **Modifiez le texte** en double-cliquant sur les formes
4. **Stylez les éléments** à l'aide du panneau des propriétés

### Barre d'outils des formes

Formes disponibles :

- Rectangle (processus)
- Cercle (début/fin)
- Losange (décision)
- Parallélogramme (entrée/sortie)
- Cylindre (base de données)

### Options de style

- **Thèmes** : 23 thèmes intégrés — les 13 variantes officielles de Mermaid 13 (Default, Dark, Redux, Redux Color, Redux Dark, Redux Dark Color, Classic, Classic Dark, Forest, Neutral, Base, Neo, Neo Dark) et 10 palettes personnalisées. **Classic** / **Classic Dark** conservent l'ancien aspect lavande, de sorte que les choix default/dark enregistrés en v12 migrent vers cette paire.
- **Dessin à la main** : active ou désactive le moteur de rendu à main levée (rough) de la v13 ; une **graine** numérique maintient les traits d'esquisse stables d'un rendu à l'autre.
- **Couleurs** : couleurs de remplissage et de contour
- **Polices** : taille, graisse et famille
- **Disposition** : Dagre (par défaut), sept algorithmes ELK, Tidy Tree (cartes mentales) et Grid
- **Options de grille** (affichées tant que Grid est actif) : colonnes (auto ou un nombre), espacement des lignes, espacement des colonnes, espacement des cellules, alignement horizontal (gauche/centre/droite) et alignement vertical (haut/centre/bas)
- **Grille** : aimantation à la grille pour un alignement précis

## Assistance IA

### Générer des diagrammes avec l'IA

1. Cliquez sur le bouton **« Générer avec l'IA »** (icône éclair)
2. Saisissez une description de ce que vous souhaitez
3. Cliquez sur **« Générer »**

#### Exemples d'invites

```
"Create a flowchart for user registration process"
"Design a sequence diagram for e-commerce checkout"
"Generate a class diagram for a blog system"
```

### Réparer des diagrammes avec l'IA

Lorsque vous rencontrez des erreurs :

1. Sélectionnez l'erreur dans l'éditeur
2. Cliquez sur **« Réparer avec IA »**
3. L'IA proposera des corrections
4. Acceptez ou modifiez la suggestion

### Améliorer des diagrammes

Utilisez l'IA pour enrichir des diagrammes existants :

1. Sélectionnez du texte ou le diagramme entier
2. Cliquez sur **« Améliorer avec l'IA »**
3. Ajoutez des instructions telles que :
   - « Rendez-le plus détaillé »
   - « Ajoutez la gestion des erreurs »
   - « Incluez des nœuds supplémentaires »

## Gérer vos diagrammes

### Enregistrer et charger

- **Enregistrement automatique** : les diagrammes s'enregistrent automatiquement pendant la saisie
- **Enregistrement manuel** : appuyez sur `Ctrl+S` (`Cmd+S` sur Mac)
- **Enregistrer sous** : cliquez sur « Enregistrer sous » pour créer une copie

### Dossiers et organisation

1. Utilisez la barre latérale pour créer des dossiers
2. Faites glisser des diagrammes d'un dossier à l'autre
3. Organisez par projet ou par type de diagramme

### Historique des versions

Suivez les modifications de vos diagrammes :

1. Cliquez sur **« Afficher l'historique »**
2. Consultez les versions précédentes
3. Restaurez n'importe quelle version d'un clic

#### Fonctionnalités

- **50 versions conservées** par diagramme
- **Comparer les versions** côte à côte
- **Restaurer d'un clic**
- **Horodatages** pour chaque version

### Étiquettes et recherche

Ajoutez des étiquettes pour organiser vos diagrammes :

```typescript
// Add tags when saving
const diagram = {
  id: 'diagram-123',
  title: 'User Registration',
  tags: ['authentication', 'flowchart', 'web']
};

// Search by tag or content
const results = searchDiagrams('registration');
```

## Modèles et bibliothèques

### Utiliser des modèles

1. Cliquez sur **« Modèles »** dans la barre d'outils
2. Parcourez les catégories :
   - Logigrammes (y compris les hôtes avec diagrammes imbriqués)
   - Diagrammes de séquence
   - Diagrammes de classes
   - Maquettes d'interface
   - Diagrammes d'architecture
   - JSON Diagram / YAML Diagram (bêta)
3. Cliquez sur « Utiliser le modèle » pour commencer

### Modèles personnalisés

Enregistrez vos propres diagrammes comme modèles :

1. Créez un diagramme que vous souhaitez réutiliser
2. Cliquez sur **« Enregistrer comme modèle »**
3. Ajoutez un nom et une description
4. Accédez-y depuis la bibliothèque de modèles

### Catégories de la bibliothèque de modèles

| Catégorie | Description | Exemples |
|----------|-------------|----------|
| Logigrammes | Flux de processus et workflows | Inscription, paiement, validation |
| Séquence | Interactions entre objets | Appels d'API, parcours utilisateur |
| Classes | Conception orientée objet | Modèles d'entités, modèles de domaine |
| UI/UX | Conception d'interfaces | Wireframes, maquettes |
| Architecture | Conception de systèmes | Microservices, infrastructure |
| JSON Diagram | Documents JSON dessinés sous forme de boîtes (bêta, éditeur visuel en lecture seule) | Réponse d'API, arborescence de configuration |
| YAML Diagram | Documents YAML dessinés sous forme de boîtes (bêta, éditeur visuel en lecture seule) | Configuration de service |

## Exporter et partager

### Options d'export

1. Cliquez sur le bouton **« Exporter »**
2. Choisissez une action :
   - **SVG** : graphique vectoriel évolutif
   - **PNG** : idéal pour les documents et les diapositives (les options PNG exposent l'échelle de résolution)
   - **Exporter en ASCII** : télécharge le diagramme en texte brut (`diagram_title.txt`)
   - **Copier en ASCII** : copie le même texte brut pour les terminaux ou la documentation
   - **Copier en Markdown** : un bloc de code Mermaid pour la documentation
   - **Copier le code d'intégration** : HTML prêt à coller avec le script CDN épinglé
   - **Copier le lien de partage** : un lien vers le diagramme encodé en URL
3. Téléchargez ou copiez dans le presse-papiers

**Exporter en ASCII / Copier en ASCII** ne sont proposés que pour les familles de diagrammes que le moteur Mermaid peut rendre sous forme de texte ; pour les autres familles, les deux actions sont masquées. La sortie ASCII est une approximation textuelle — les nœuds et les liens sont dessinés avec des caractères, si bien que les étiquettes sont abrégées et que certains styles sont perdus. Lorsque le moteur signale des omissions, la boîte de dialogue affiche un avertissement ; SVG et PNG conservent tous les détails.

### Partager des liens

1. Ouvrez **Exporter** et choisissez **Copier le lien de partage**
2. Le diagramme est encodé dans une URL — rien n'est envoyé à un serveur, il n'y a donc ni compte, ni autorisation, ni mot de passe
3. Copiez le lien et partagez-le ; toute personne qui l'ouvre voit la même source de diagramme

### Intégrer des diagrammes

Intégrez des diagrammes dans d'autres sites web :

```html
<!-- HTML Embed -->
<div class="mermaid-diagram">
  flowchart TD
    A[Start] --> B[Process] --> C[End]
</div>

<script src="https://cdn.jsdelivr.net/npm/mermaid@13.0.0/dist/mermaid.min.js" integrity="sha384-TxQHtmX41zT7+Usuq2Lc2q3Scx8O5jnvSSzQp9Gc4i6ikEsihcZ8gi3eLehP3b5F" crossorigin="anonymous"></script>
<script>
  mermaid.initialize({ startOnLoad: true });
</script>
```

> **Remarque :** la version CDN est limitée au cœur et n'inclut ni les plugins Mermaid ni les dispositions facultatives (étiquettes HTML, mathématiques, icônes, aspect dessin à la main, interactions, ELK, grid, tidy-tree). Les intégrations collées s'affichent avec des étiquettes texte SVG et les dispositions par défaut.

## Raccourcis clavier

### Raccourcis de l'éditeur

| Raccourci | Action |
|----------|--------|
| `Ctrl/Cmd + S` | Enregistrer le diagramme |
| `Ctrl/Cmd + N` | Nouveau diagramme |
| `Ctrl/Cmd + O` | Ouvrir un diagramme |
| `Ctrl/Cmd + F` | Rechercher dans l'éditeur |
| `Ctrl/Cmd + /` | Commenter/décommenter |
| `Ctrl/Cmd + D` | Dupliquer la ligne |
| `Alt + ↑/↓` | Déplacer la ligne vers le haut/bas |
| `Ctrl/Cmd + Z` | Annuler |
| `Ctrl/Cmd + Y` | Refaire |

### Raccourcis de navigation

| Raccourci | Action |
|----------|--------|
| `Ctrl/Cmd + T` | Nouvel onglet |
| `Ctrl/Cmd + W` | Fermer l'onglet |
| `Ctrl/Cmd + 1-9` | Basculer vers l'onglet |
| `Ctrl/Cmd + Tab` | Onglet suivant |
| `Ctrl/Cmd + Shift + Tab` | Onglet précédent |

### Raccourcis IA

| Raccourci | Action |
|----------|--------|
| `Ctrl/Cmd + Shift + G` | Générer avec l'IA |
| `Ctrl/Cmd + Shift + F` | Réparer avec l'IA |
| `Ctrl/Cmd + Shift + I` | Améliorer avec l'IA |

### Raccourcis de zoom de l'aperçu

| Raccourci | Action |
|----------|--------|
| `Ctrl/Cmd + Scroll` | Zoomer/dézoomer le panneau d'aperçu |
| `Ctrl/Cmd + +` / `Ctrl/Cmd + -` | Zoomer/dézoomer l'aperçu (et l'aperçu plein écran) |
| `Ctrl/Cmd + 0` | Réinitialiser le zoom (réinitialise le panoramique en plein écran) |

Dans l'aperçu plein écran, les touches `+` / `-` / `0` simples fonctionnent aussi, le glisser déplace le
diagramme et la molette zoome sans modificateur.

### Raccourcis de l'échelle de l'interface

| Raccourci | Action |
|----------|--------|
| `Alt + +` / `Alt + −` (Ctrl sous macOS) | Augmenter / réduire l'échelle de l'interface |
| `Alt + 0` (Ctrl sous macOS) | Réinitialiser l'échelle de l'interface (100 %) |

Ces raccourcis restent actifs pendant la saisie dans l'éditeur.

### Raccourcis de l'interface

| Raccourci | Action |
|----------|--------|
| `F11` | Basculer en plein écran |
| `Ctrl/Cmd + B` | Afficher/masquer la barre latérale |
| `Ctrl/Cmd + K` | Palette de commandes |
| `Ctrl/Cmd + ,` | Paramètres |
| `Ctrl/Cmd + H` | Aide |

## Résolution des problèmes

### Problèmes courants

#### Le diagramme ne s'affiche pas

**Problème** : l'aperçu affiche « Erreur d'analyse » ou rien

**Solutions** :
1. Vérifiez les mots-clés manquants (`graph`, `sequenceDiagram`, etc.)
2. Assurez une indentation correcte
3. Fermez toutes les accolades et les guillemets

#### L'IA ne fonctionne pas

**Problème** : les fonctions IA ne répondent pas

**Solutions** :
1. Vérifiez que votre navigateur prend en charge WebGPU (Chrome ou Edge récent)
2. Attendez la fin du téléchargement du modèle à la première utilisation (environ 2,8 Go)
3. Assurez-vous qu'environ 3,4 Go de mémoire GPU et assez de stockage sont libres
4. Rechargez la page et réessayez

#### Performances lentes

**Problème** : l'éditeur est lent

**Solutions** :
1. Fermez les onglets inutilisés
2. Videz le cache du navigateur
5. Désactivez les autres extensions
6. Utilisez le mode navigation privée

### Messages d'erreur

#### « Contenu de diagramme invalide »

- Cause : syntaxe Mermaid mal formée
- Solution : l'éditeur indique la position de l'erreur — corrigez la syntaxe ou l'indentation

#### « Quota de stockage dépassé »

- Cause : stockage du navigateur plein
- Solution : supprimez les anciens diagrammes (exportez d'abord une sauvegarde) pour libérer de l'espace

#### « Échec du chargement du modèle IA »

- Cause : WebGPU est indisponible ou la mémoire GPU libre est insuffisante
- Solution : utilisez une version récente de Chrome ou d'Edge, fermez les autres onglets gourmands en GPU, puis rechargez la page

### Obtenir de l'aide

1. **Menu Aide** : accédez à la documentation d'aide
2. **GitHub** : signalez des problèmes sur GitHub
3. **Notes de version** : consultez les changements de chaque version

### Bonnes pratiques

1. **Commencez simplement** : commencez par des diagrammes de base avant les plus complexes
2. **Utilisez les commentaires** : ajoutez des `%% comments` pour expliquer les parties complexes
3. **Contrôle de version** : enregistrez fréquemment pour éviter toute perte de données
4. **Organisez-vous** : utilisez des dossiers et des étiquettes pour garder vos diagrammes organisés
5. **Sauvegardez** : exportez régulièrement vos diagrammes importants

### Astuces et conseils

1. **Copier-coller** : le code du diagramme est du texte brut, facile à copier
2. **Aperçu d'abord** : utilisez la vue fractionnée pour voir les modifications en direct
3. **Raccourcis clavier** : apprenez les raccourcis pour éditer plus vite
4. **Bibliothèque de modèles** : gagnez du temps grâce aux modèles prêts à l'emploi
5. **Invites IA** : soyez précis avec l'IA pour de meilleurs résultats

## Étapes suivantes

- Explorez les fonctionnalités avancées de Mermaid
- Contribuez au projet sur GitHub
- Consultez les notes de version pour suivre les nouveautés

Bonne création de diagrammes !
