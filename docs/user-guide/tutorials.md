# Tutorials

Welcome to the MermaidStudio tutorials section! This guide walks you through common scenarios with step-by-step instructions.

> **What's new in the shapes palette**: 12 new node shapes were added (v1.5), including `double-circle` — written `((( Node )))` in code or picked from the visual editor. Shapes can also be declared with the `@{ shape: double-circle }` directive syntax.

> **What's new in Mermaid 13**: ASCII export, JSON/YAML diagrams, embedded diagrams, click-to-source, the Grid layout and the v13 theme set. Tutorial 7 walks through each one.

## Tutorial 1: Creating a User Registration Flow

### Goal: Create a complete user registration flowchart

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

### Step-by-Step Instructions

#### 1. Starting the Diagram
1. Click "New Diagram" in the toolbar
2. Select "Flowchart" template
3. Give it a title: "User Registration Flow"

#### 2. Creating the Basic Flow

```mermaid
flowchart TD
    A[Start] --> B[Enter Email]
    B --> C{Valid Email?}
    C --> D[Create Account]
    D --> E[End]
```

- Type the above code into the editor
- The preview will update automatically

#### 3. Adding Error Handling

```mermaid
flowchart TD
    A[Start] --> B[Enter Email]
    B --> C{Valid Email?}
    C -->|No| D[Show Error]
    D --> B
    C -->|Yes| E[Create Account]
    E --> F[End]
```

- Add the conditional logic with branches
- Use `|No|` and `|Yes|` to label branches

#### 4. Adding User Existence Check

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

- Add the existence check decision
- Create feedback loops for errors

#### 5. Final Touches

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

- Add the welcome email step
- Format with consistent spacing

#### 6. Styling the Diagram

Use the visual editor to:
- Change colors for different node types
- Add icons to shapes
- Adjust spacing and layout
- Make it more visually appealing

### Complete Code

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

## Tutorial 2: Building an E-commerce Sequence Diagram

### Goal: Model the checkout process in an e-commerce application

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

### Step-by-Step Implementation

#### 1. Create the Basic Structure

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

- Define all participants first
- Add initial cart interactions

#### 2. Add Checkout Process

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

- Add the checkout initiation
- Connect to order creation

#### 3. Add Payment Flow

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

- Add payment form interaction
- Include payment processing steps

#### 4. Add Inventory Check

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

- Add inventory service participant
- Include stock validation

#### 5. Add Order Processing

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

- Complete the order flow
- Add inventory reservation

### Complete Implementation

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

## Tutorial 3: Designing a Class Diagram for a Blog System

### Goal: Create a domain model for a blog application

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

### Building the Class Diagram

#### 1. Define Core Entities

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

- Start with basic entities
- Add core attributes

#### 2. Add Methods and Relationships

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

- Add methods to each class
- Define relationships

#### 3. Add Supporting Classes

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

- Add enumeration classes
- Complete relationships

### Advanced Features

#### Using Notes and Stereotypes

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

#### Adding Constraints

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

## Tutorial 4: Building an Architecture Diagram

### Goal: Design a microservices architecture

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

### Creating the Architecture Diagram

#### 1. Define Layers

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

- Separate into logical layers
- Add main components

#### 2. Add External Services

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

- Include third-party services
- Show integrations

#### 3. Connect Components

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

- Add data flow connections
- Show service interactions

#### 4. Style the Diagram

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

- Add colors to distinguish components
- Use consistent styling

---

## Tutorial 5: Using AI to Generate Diagrams

### Goal: Use AI to create and improve diagrams

### Generating a Diagram with AI

1. **Open AI Panel**
   - Click the lightning bolt icon
   - No API key needed — the AI runs in-browser on your GPU (WebGPU)
   - Pick a machine size ("low" or "high") in the AI settings if you haven't already

2. **Write a Clear Prompt**
   ```
   "Create a sequence diagram showing the user registration flow with email verification"
   ```

3. **Review and Edit**
   - AI will generate the diagram
   - Review the code
   - Make manual adjustments if needed

### Common AI Prompts

#### For Flowcharts
```
"Create a flowchart for an order processing system with these steps:
- User places order
- Check inventory
- Process payment
- Ship items
- Send confirmation email"
```

#### For Sequence Diagrams
```
"Create a sequence diagram for a REST API authentication flow:
1. Client sends login request
2. Server validates credentials
3. Server generates JWT
4. Client stores JWT
5. Client includes JWT in subsequent requests"
```

#### For Class Diagrams
```
"Design a class diagram for a simple blog system with:
- User class with login/register
- Post class with title/content
- Comment class
- Tag class
- Show relationships between them"
```

### Improving Existing Diagrams

#### Fixing Errors
1. Select the error in the editor
2. Click "Fix with AI"
3. AI will suggest corrections

#### Adding Details
1. Select part of the diagram
2. Click "Improve with AI"
3. Add instructions like:
   - "Add error handling branches"
   - "Include more detailed steps"
   - "Add authentication checks"

### Best Practices for AI

1. **Be Specific**: Include all requirements in the prompt
2. **Use Examples**: Show similar diagrams if possible
3. **Iterate**: Generate multiple versions and combine
4. **Review**: Always verify AI output
5. **Edit**: Manual editing is often needed

---

## Tutorial 6: Setting Up and Exporting

### Goal: Learn to set up preferences and export diagrams

### Customizing the Interface

1. **Theme Settings**
   - Toggle between dark/light mode
   - Customize colors in advanced settings

2. **Editor Preferences**
   - Set tab size
   - Configure auto-indent
   - Enable line numbers

3. **AI Settings**
   - Choose machine size ("low" or "high") — the model runs locally via WebGPU, no API keys
   - Load or unload the model from memory

### Exporting Diagrams

#### Exporting Images

1. Click "Export" button (or `Ctrl/Cmd + E`)
2. Select format:
   - PNG for documents
   - SVG for scalability
   - Copy as Markdown, embed code (with pinned mermaid version + SRI), or share link

#### Sharing Diagrams

1. Click "Share" button
2. The diagram is encoded into a URL (nothing is uploaded to a server)
3. Copy the link and share

### Embedding in Documentation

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

> **Note:** The CDN build is core-only and does not include Mermaid plugins or optional layouts (HTML labels, math, icons, hand-drawn look, interactions, ELK, grid, tidy-tree). Pasted embeds render with SVG text labels and default layouts.

### Saving as Templates

1. Create a reusable diagram
2. Click "Save as Template"
3. Add name and description
4. Tags for organization
5. Access from template library

### Batch Operations

#### Copy Between Projects
1. Open source diagram
2. Click "Copy to Clipboard"
3. Paste into target project
4. Adjust as needed

---

## Tutorial 7: Mermaid 13 Capabilities

### Goal: Use the v13 additions — ASCII export, JSON/YAML diagrams, embedded diagrams, click-to-source and the Grid layout

### Export ASCII and copy it

1. Open a flowchart and press **Export**
2. Choose **Export ASCII** — the diagram downloads as `diagram_title.txt`, drawn with text characters
3. Open the file in a terminal or a monospace editor; the ASCII rendering is meant for logs, commit messages and docs
4. Choose **Copy ASCII** instead to put the same text on the clipboard
5. If the engine omitted details, the dialog shows a notice — SVG and PNG keep every detail
6. Switch to a family the engine cannot render as text: both ASCII actions disappear from the dialog

### Draw a JSON or YAML document

1. **New Diagram** → **Templates** → **JSON Diagram** → **API Response**
2. Open the **Visual Editor**: the canvas is read-only and the banner explains why ("JSON/YAML diagrams cannot be edited visually")
3. Stay in the code editor; change one value (for example `"status": "shipped"`) and watch the preview redraw
4. Repeat with **YAML Diagram** → **Service Configuration**; the same read-only rule applies
5. Theme either diagram like any other: the v13 theme picker (Default/Dark, Classic/Classic Dark, …) works on both families

### Embed a diagram inside a diagram

1. Open **Templates** → **Flowchart with Embedded Diagram** (or **State Diagram with Embedded Chart**)
2. The host contains a block such as `mermaid seq["Request Flow"] { sequenceDiagram … }` inside a flowchart
3. The preview draws the embedded diagram as a framed sub-diagram, and the preview toolbar shows a **Read-only** pill because the host cannot be edited visually
4. Add a fifth nesting level to see the failure mode: the preview shows an error card naming the nesting limit and the line
5. Remove the extra level; four levels deep render normally

### Click-to-source

1. Render a flowchart with several nodes
2. Click a node in the preview: the editor selects its source range, scrolls it into view and flashes a highlight for about two seconds
3. Click an edge: the same happens for the edge's source line
4. Click the empty canvas: the preview selection clears

### Lay nodes out on a Grid

1. Open **Advanced Styling** (the Advanced Style toggle in the preview toolbar)
2. Set **Layout Engine** to **Grid** — available for flowcharts, class, state, ER, requirement, usecase, agentflow, architecture, mindmap, JSON and YAML diagrams
3. The Grid options appear: columns (auto or a number), row gap, column gap, cell gap, horizontal alignment and vertical alignment
4. Set 3 columns and a row/column gap, then switch Grid off to compare against Dagre

### Keep a hand-drawn look stable

1. Turn on the **Hand-Drawn** toggle in the visual editor styling options
2. Set a numeric **seed**; the sketch strokes stay identical between renders and exports
3. Clear the seed to let the renderer pick new strokes each time

---

## Conclusion

These tutorials cover the most common use cases for MermaidStudio. Practice with different diagram types and explore the AI features to create professional diagrams quickly. Remember to save your work regularly and use version history for important diagrams.

*Updated: 2026-12-25*