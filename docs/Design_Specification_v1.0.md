# Software Engineering — Design Specification

## Cover Page

| Field | Details |
|---|---|
| **Course** | BLG 411E Software Engineering |
| **Report name** | Design Specification |
| **Project title** | BeeChef |
| **Group name** | Softies |
| **Group members** | Erdem Toruk 150220083, Eren Söylemez 150230045, Ahmet Yasir Göktepe 150220036, Mehmet Akif Ögrenir 150230097, Celal Gündoğdu 150230007 |
| **Instructor** | Tolga Ovatman |
| **Submission date** | 2026-12-20 |
| **Document version** | 1.0 |

---

## Change Log

| Version | Date | Section(s) affected | Change type | Description |
|---|---|---|---|---|
| 1.0 | 2026-11-15 | Low-stock and shopping-list analysis | Updated | Low-stock logic uses the user's recipe and cooking history to identify essential ingredients and flag low stock for personalized inventory alerts. |
| 1.0 | 2026-11-17 | Social feed and household membership analysis | Added / Updated | Added friend management, Global Feed and Friends Feed views, and household invitations limited to accepted friends. |
| 1.0 | 2026-11-28 | Favorite recipes and user-created recipe management | Updated | Moved recipe bookmarking and custom recipe authoring from optional to active implementation scope. |
| 1.0 | 2026-11-30 | Shopping-list design | Updated | Low-stock detection uses the household's approved recipes, so all members share one list. |
| 1.0 | 2026-12-01 | Dietary preferences design | Added | Users can select predefined diets alongside preferences and allergies. |
| 1.0 | 2026-12-01 | Recipe and social feed design | Added | Recipe owners can upload a moderated cover photo; authors can edit or delete their meal posts. |
| 1.0 | 2026-12-05 | Shopping-list design | Added | Completing a shopping trip archives it and adds bought items to inventory; past trips can be reused. |
| 1.0 | 2026-12-12 | Account management design | Added | Users can change their user name and upload a profile photo. |

---

## 1. Introduction

BeeChef is a PWA-enabled web application for shared household inventory and meal planning. It combines ingredient and appliance tracking, receipt-based stock entry, and AI recipe suggestions tailored to available resources and dietary preferences. Users review recipes before cooking; approved meals deduct ingredients from shared stock. Cooking history and current stock guide a saved household shopping list for replenishment. Global and Friends feeds let users share meals and discover what others are cooking, while household membership and permissions support shared kitchen management.

---

## 2. System Architecture

### 2.1 System Architecture Diagram

BeeChef is a three-tier web application made of a React PWA in the browser, a FastAPI REST backend and a PostgreSQL database. Only the backend talks to the external AI services.

- **Internal components:** Frontend App, Service Worker, Caddy, Backend App, PostgreSQL Database, File Storage.
- **External components:** Google Gemini API, Groq API.

```mermaid
flowchart TB
    User["User"]

    subgraph System["BeeChef system boundary"]
        direction TB
        subgraph Client["User device"]
            direction LR
            FE["Frontend App<br/>React PWA"]
            SW["Service Worker"]
        end
        subgraph Server["Server"]
            direction TB
            PROXY["Caddy<br/>static files + reverse proxy"]
            BE["Backend App<br/>FastAPI"]
            DB[("PostgreSQL")]
            FS[/"File Storage"/]
        end
    end

    subgraph External["External AI services"]
        direction LR
        GROQ["Groq API"]
        GEMINI["Google Gemini API"]
    end

    User -->|User actions| FE
    FE <-->|Cached app shell| SW
    SW -->|Precache shell files| PROXY
    FE <-->|HTTPS JSON + JWT| PROXY
    PROXY <-->|"/api/*, /uploads/*"| BE
    BE <-->|SQL| DB
    BE <-->|Images| FS
    BE <-->|Recipe context, JSON| GROQ
    BE <-->|Receipt image, post and cover photos, recipe context, JSON| GEMINI
```

#### Internal Components

| Component | Technology | Responsibility | Communicates with |
|---|---|---|---|
| Frontend App | React 19, Vite, Tailwind CSS, React Router | Renders every screen, stores the JWT in browser storage and calls the backend through one shared `fetch` client. | Caddy, Service Worker |
| Service Worker | Custom `sw.js` built with the app | Precaches the application shell so the installed PWA opens offline. API responses are never cached. | Frontend App, Caddy |
| Caddy | Caddy 2 in the frontend container | Serves the built frontend, terminates TLS, adds security headers, compresses responses and proxies `/api/*`, `/uploads/*` and `/health*` to the backend. | Frontend App, Backend App |
| Backend App | Python, FastAPI, Pydantic, SQLAlchemy, Alembic | Exposes the REST API, verifies JWTs and household roles, applies business rules, rate limits requests, validates images and orchestrates AI calls. Runs migrations and catalog seeding on startup. | Caddy, PostgreSQL, File Storage, Gemini, Groq |
| PostgreSQL Database | PostgreSQL 16 | Single store for users, profile photos, preferences and diets, households, memberships, invitations, friendships, catalog, inventory, recipes and cover photos, favorites, shopping lists and trips, and meal posts. | Backend App |
| File Storage | Docker volumes on the host | `uploads/` keeps public images served at `/uploads/*`; `private_receipts/` keeps receipt photos only during a scan and purges them after a TTL. | Backend App |

#### External Components

| Component | Access | Used for | Related requirement(s) |
|---|---|---|---|
| Google Gemini API | `google-genai` SDK through a shared `gemini_client`, with an API key or Vertex AI on GCP | Reads receipt photos and matches lines to catalog items. Moderates every meal-post and recipe cover photo before storage. Backup recipe provider. | FR-20–FR-23, FR-25–FR-27, FR-37, FR-40 |
| Groq API | Free tier, OpenAI-compatible REST over `httpx` | AI Recipe Generation API, UT-05: primary provider that turns inventory, appliances and member preferences into up to three structured recipes, with a smaller fallback model when rate-limited. | FR-25–FR-27 |

**System architecture notes:**  
- **User → Frontend App** Users work in the browser or the installed PWA. The only data kept on the device are the JWT and the cached application shell.
- **Frontend App → Caddy → Backend App** The frontend sends asynchronous HTTPS requests with JSON or multipart bodies and a Bearer JWT header. Caddy serves static assets and forwards `/api/v1/*`, `/api/recipes/*`, `/uploads/*` and `/health*` to the backend on port 8000, so production needs no CORS exceptions. The Vite dev server proxies the same paths locally.
- **Backend App ↔ PostgreSQL** The database container is reachable only by the backend over the Docker network. Access goes through SQLAlchemy sessions and the schema is versioned with Alembic. Stock changes from cooking, receipt confirmation or completed shopping trips are committed atomically, NFR-04.
- **Backend App ↔ File Storage** Uploads are validated as JPEG, PNG or WebP under 10 MB. Receipt photos are kept outside the public directory only until the scan ends or expires. Meal-post, recipe cover and profile photos are stored in the database instead, so a record and its photos are saved or rolled back together.
- **Backend App → Gemini / Groq** Credentials live only on the backend: API keys, or for Gemini on GCP the host's service account through Vertex AI. Receipt scanning sends the image with the catalog listing and returns candidates for user review. Recipe generation builds a kitchen-context prompt and requests strict JSON that is validated with Pydantic before use. The provider in `RECIPE_PROVIDER` is tried first; the other is the backup.
- **Deployment** All server components run with Docker Compose on one host. GitHub Actions runs CI on every push and deploys `main` over SSH, then checks `/health/db`.

**Architectural decisions and constraints:**  
- **Stateless JWT API** Signed HS256 tokens with configurable expiry; household and friendship checks run as FastAPI dependencies on every protected route. API docs are disabled in production.
- **Edge server in front of the API** Caddy centralises TLS, security headers, compression and long-lived caching of hashed assets, while `index.html`, `sw.js` and the manifest stay uncached so PWA updates arrive immediately.
- **Offline shell only** The PWA precaches the shell but never live data, so users always see current stock.
- **AI isolated behind the backend** Providers sit behind `ReceiptScanner`, `RecipeGenerator` and `ImageModerator` protocols, so they can be swapped or mocked. Provider errors become explicit retryable exceptions, quota and overload responses trigger model fallback, and inventory changes wait for user confirmation.
- **Free-tier services only** Gemini and Groq quotas and overloads are mitigated with a primary/backup pair, bounded completion tokens, backend rate limiting and a prompt guard for free-text wishes.
- **Single-host deployment** Zero cost and simplicity were preferred over horizontal scaling; the database and uploads live in named volumes on the same host. Object storage is a possible future replacement for local files but is outside the current design.
- **Assumptions** Users have a browser with service-worker support, the production host has a public hostname for automatic TLS, and credentials for Gemini and at least one recipe provider are configured.

### 2.2 Component Diagram

The backend is split into one component per feature area. Every component exposes its operations through FastAPI routers under `app/api/routes`, keeps its business rules in `app/services`, and reads and writes data through shared SQLAlchemy models. Cross-cutting concerns live in `app/core`: JWT handling, rate limiting, the prompt guard and configuration.

```mermaid
flowchart TB
    subgraph FE["CMP-01 Frontend App"]
        direction LR
        PAGES["pages"]
        COMP["components"]
        CTX["context + hooks"]
        API["api + services"]
    end

    subgraph Backend["Backend App"]
        direction TB
        ROUTES["API layer<br/>FastAPI routers and dependencies"]
        subgraph Core["core"]
            SEC["security<br/>JWT"]
            RL["rate_limit"]
            PG["prompt_guard"]
        end
        AUTH["CMP-02 Auth Service"]
        HH["CMP-03 Household Service"]
        FR["CMP-04 Friendship Service"]
        INV["CMP-05 Inventory Service"]
        RCP["CMP-06 Receipt Service"]
        PREF["CMP-07 Preference Service"]
        REC["CMP-08 Recipe Service"]
        SHOP["CMP-09 Shopping List Service"]
        SOC["CMP-10 Social Feed Service"]
        MODELS["models<br/>SQLAlchemy"]
    end

    DB[("PostgreSQL")]
    FS[/"File Storage"/]
    GEMINI["Google Gemini API"]
    GROQ["Groq API"]

    PAGES --> COMP
    PAGES & COMP --> CTX
    CTX --> API
    API -->|HTTPS JSON + JWT| ROUTES
    ROUTES --> SEC
    ROUTES --> RL
    ROUTES --> AUTH & HH & FR & INV & RCP & PREF & REC & SHOP & SOC

    HH -.->|invitee must be a friend| FR
    INV -.->|membership check| HH
    RCP -.->|confirm writes stock| INV
    REC -.->|reads and deducts stock| INV
    REC -.->|member preferences| PREF
    REC -.->|household members| HH
    REC -.-> PG
    SHOP -.->|reads stock, adds purchases| INV
    SHOP -.->|cooking history| REC
    SOC -.->|friends feed| FR
    SOC -.->|linked recipe| REC

    AUTH & HH & FR & INV & RCP & PREF & REC & SHOP & SOC --> MODELS
    MODELS --> DB
    RCP -->|temporary receipt photo| FS
    SOC -->|media uploads| FS
    RCP -->|ReceiptScanner| GEMINI
    REC -->|RecipeGenerator| GROQ
    REC -->|RecipeGenerator backup, ImageModerator| GEMINI
    SOC -->|ImageModerator| GEMINI
```

**Component diagram notes:**  
- Solid arrows are runtime calls; dashed arrows are in-process dependencies between services. Every backend component depends on the `core` package and the shared models, so those edges are drawn once.
- The API layer is thin: routers validate input, resolve the current user and household membership, apply rate limits and delegate to one service.

#### Component and Service Responsibilities

| Component ID | Name | Main modules | Responsibilities | Depends on | Related requirement(s) |
|---|---|---|---|---|---|
| CMP-01 | Frontend App | `pages/`, `components/`, `context/`, `api/`, `sw.js` | Responsive UI, PWA shell, protected routes, JWT storage. | Backend API layer | FR-03–FR-05, NFR-03 |
| CMP-02 | Auth Service | `core/security.py`, `api/deps.py`, `user_pp_service.py` | Registration, login, sign-out, password and user name changes, profile photo, JWT and verification. | — | FR-06–FR-09, NFR-01 |
| CMP-03 | Household Service | `household_service.py`, `invitation_service.py`, `household_deps.py` | Household lifecycle, member list and removal, Admin and Member checks, invitations to friends. | CMP-04 | FR-10–FR-14, FR-41–FR-42 |
| CMP-04 | Friendship Service | `friendship_service.py`, `friend_service.py` | User search, friend requests, accept, decline, cancel, remove; `are_friends` check for other components. | — | FR-43–FR-47 |
| CMP-05 | Inventory Service | `inventory_service.py`, `db/seed.py` | Item catalog and seeding, household stock with quantities and units, appliances. | CMP-03 | FR-15–FR-19 |
| CMP-06 | Receipt Service | `receipt_service.py`, `receipt_scanner.py`, `receipt_storage.py` | Receipt upload, Item extraction, catalog matching, user confirmation, atomic stock write, photo purge. | CMP-05, Gemini | FR-20–FR-23, NFR-04 |
| CMP-07 | Preference Service | `preference_service.py`, `diet_service.py` | Preferred and restricted items, allergy items and labels, diets. | — | FR-24 |
| CMP-08 | Recipe Service | `recipe_service.py`, `recipe_generator.py`, `core/prompt_guard.py` | Kitchen context, AI generation with provider fallback, personal recipes with user-uploaded cover photos checked by moderation, favorites, approve with stock deduction, reject. | CMP-03, CMP-05, CMP-07, Groq, Gemini | FR-19, FR-25–FR-33, FR-39–FR-40, NFR-04 |
| CMP-09 | Shopping List Service | `shopping_list_service.py` | Saved household list, manual entries, low-stock detection from cooking history, regeneration, completing trips into inventory, trip history. | CMP-05, CMP-08 | FR-34–FR-36 |
| CMP-10 | Social Feed Service | `meal_post_service.py`, `image_moderator.py`, `storage.py` | Publish, edit and delete meals with moderated photos, Global Feed, Friends Feed, image delivery. | CMP-04, CMP-08, Gemini, File Storage | FR-37–FR-38, FR-48 |

---

## 3. Low Level Design

### 3.1 Class Diagrams

One diagram per component. Service modules are drawn as classes with the `<<module>>` stereotype because the backend exposes its business logic as module-level functions; every function takes the SQLAlchemy `Session` as its first argument, omitted below for brevity. Persistent entities carry the `<<model>>` stereotype, request and response schemas `<<schema>>`, and pluggable protocols such as external AI providers `<<interface>>`. Common framework classes such as `Session`, `UploadFile` and `HTTPException` are not repeated in each diagram.

#### 3.1.1 CMP-01 Frontend App

The frontend is built from function components and hooks rather than classes, so its React parts are drawn with `<<page>>`, `<<context>>`, `<<hook>>` and `<<module>>` stereotypes; pages read shared state from contexts and hooks, and every backend call goes through the shared `request` function, which adds the JWT and turns error responses into `ApiError`.

```mermaid
classDiagram
    class Pages {
        &lt;&lt;page&gt;&gt;
        LoginPage
        InventoryPage
        RecipeGeneratorPage
        ShoppingPage
        SocialPage
        HouseholdPage
        PreferencesPage
        DietsPage
        ProfilePage
        SettingsPage
    }
    class ProtectedRoute {
        &lt;&lt;component&gt;&gt;
        +render Outlet if signed in
        +redirect to login otherwise
    }
    class HouseholdLayout {
        &lt;&lt;component&gt;&gt;
        +provides HouseholdContext
    }
    class AuthContext {
        &lt;&lt;context&gt;&gt;
        +User user
        +bool loading
        +login(email, password) Promise
        +register(data) Promise
        +changePassword(data) Promise
        +changeUsername(user_name) Promise
        +logout() void
        +retrySession() Promise~bool~
    }
    class HouseholdContext {
        &lt;&lt;context&gt;&gt;
        +list~Household~ households
        +Household activeHousehold
        +useActiveHousehold() value
    }
    class RecipeGenerationContext {
        &lt;&lt;context&gt;&gt;
        +bool running
        +list~Recipe~ result
        +start(payload) Promise
    }
    class useHouseholds {
        &lt;&lt;hook&gt;&gt;
        +list~Household~ households
        +Household activeHousehold
        +reload() Promise
        +selectHousehold(id) void
        +addHousehold(data) Promise
        +updateHousehold(id, data) Promise
        +removeHousehold(id) Promise
    }
    class useGlobalFeed {
        &lt;&lt;hook&gt;&gt;
        +list~MealPost~ posts
        +bool hasMore
        +loadMore() Promise
        +reload() Promise
        +addPublishedPost(post) void
        +updatePost(post) void
        +removePost(id) void
    }
    class usePwaInstall {
        &lt;&lt;hook&gt;&gt;
        +bool canInstall
        +bool isInstalled
        +promptInstall() Promise
        +dismissInstall() void
    }
    class useOnlineStatus {
        &lt;&lt;hook&gt;&gt;
        +bool isOnline
        +checkConnection() Promise
    }
    class api {
        &lt;&lt;module&gt;&gt;
        +getToken() str
        +setToken(token) void
        +request(path, method, body, auth) Promise
        +requestBlob(path) Promise~Blob~
    }
    class ApiError {
        +int status
        +str message
    }
    class FeatureApis {
        &lt;&lt;module&gt;&gt;
        inventory.js
        receipts.js
        recipes.js
        preferences.js
        diet.js
        user_pp.js
    }
    class ServiceWorker {
        &lt;&lt;module&gt;&gt;
        +CACHE_VERSION
        +PRECACHE_URLS
        +install()
        +fetch(request)
    }
    Pages --> ProtectedRoute : wrapped by
    ProtectedRoute --> AuthContext : reads user
    Pages --> HouseholdLayout : household pages
    HouseholdLayout --> useHouseholds : loads
    HouseholdLayout --> HouseholdContext : provides
    Pages --> AuthContext
    Pages --> HouseholdContext
    Pages --> RecipeGenerationContext
    Pages --> useGlobalFeed
    Pages --> usePwaInstall
    Pages --> useOnlineStatus
    Pages --> FeatureApis
    AuthContext --> api : login, me
    useHouseholds --> api
    useGlobalFeed --> api
    RecipeGenerationContext --> FeatureApis : generateRecipe
    FeatureApis --> api : shared token
    api ..> ApiError : throws
    usePwaInstall ..> ServiceWorker : installed app
```

#### 3.1.2 CMP-02 Auth Service

`security` hashes passwords and issues JWTs, `get_current_user` resolves the user of every request, and each user can keep one profile photo as `UserPP`.

```mermaid
classDiagram
    class User {
        &lt;&lt;model&gt;&gt;
        +int id
        +str email
        +str user_name
        +str name
        +str surname
        -str hashed_password
    }
    class UserPP {
        &lt;&lt;model&gt;&gt;
        +int pp_id
        +int user_id
        +bytes photo_data
        +str mime_type
    }
    class UserCreate {
        &lt;&lt;schema&gt;&gt;
        +str email
        +str user_name
        +str name
        +str surname
        +str password
    }
    class UserLogin {
        &lt;&lt;schema&gt;&gt;
        +str email
        +str password
    }
    class UserRead {
        &lt;&lt;schema&gt;&gt;
        +int id
        +str email
        +str user_name
        +str name
        +str surname
    }
    class security {
        &lt;&lt;module&gt;&gt;
        +hash_password(password: str) str
        +verify_password(password: str, hashed: str) bool
        +create_access_token(subject: str) str
        +decode_access_token(token: str) dict
    }
    class deps {
        &lt;&lt;module&gt;&gt;
        +get_current_user(creds: HTTPAuthorizationCredentials) User
    }
    class AuthRouter {
        &lt;&lt;module&gt;&gt;
        +register(payload: UserCreate) UserRead
        +login(payload: UserLogin) Token
        +change_password(payload: PasswordChange, user: User) None
        +change_username(payload: UsernameChange, user: User) UserRead
        +me(user: User) UserRead
    }
    class user_pp_service {
        &lt;&lt;module&gt;&gt;
        +add_photo(user: User, photo: UploadFile) UserPPRead
        +get_photo_or_404(user_id: int) UserPP
        +photo_url(user_id: int) str
    }
    User "1" *-- "0..1" UserPP : profile photo
    AuthRouter --> security : uses
    AuthRouter --> deps : uses
    AuthRouter ..> UserCreate
    AuthRouter ..> UserLogin
    AuthRouter ..> UserRead
    AuthRouter --> User : creates, reads
    user_pp_service --> UserPP : creates or replaces
    deps --> security : decode token
    deps --> User : loads
```

#### 3.1.3 CMP-03 Household Service

A `Household` has one Admin and many Members, `household_deps` enforces membership and the Admin role, and invitations require an accepted friendship checked through `FriendService`.

```mermaid
classDiagram
    class Household {
        &lt;&lt;model&gt;&gt;
        +int id
        +str name
        +datetime created_at
    }
    class HouseholdMember {
        &lt;&lt;model&gt;&gt;
        +int id
        +int user_id
        +int household_id
        +HouseholdRole role
    }
    class HouseholdRole {
        &lt;&lt;enumeration&gt;&gt;
        ADMIN
        MEMBER
    }
    class Invitation {
        &lt;&lt;model&gt;&gt;
        +int id
        +int household_id
        +int invited_by_user_id
        +int invitee_user_id
        +InvitationStatus status
        +datetime created_at
    }
    class InvitationStatus {
        &lt;&lt;enumeration&gt;&gt;
        PENDING
        ACCEPTED
        DECLINED
    }
    class household_service {
        &lt;&lt;module&gt;&gt;
        +create_household(user: User, payload: HouseholdCreate) HouseholdRead
        +list_user_households(user: User) list~HouseholdRead~
        +get_membership_or_404(user: User, household_id: int) HouseholdMember
        +get_household(membership: HouseholdMember) HouseholdRead
        +update_household(membership: HouseholdMember, payload: HouseholdUpdate) HouseholdRead
        +delete_household(membership: HouseholdMember) None
        +list_members(membership: HouseholdMember) list~HouseholdMemberRead~
        +remove_member(membership: HouseholdMember, user_id: int) None
    }
    class invitation_service {
        &lt;&lt;module&gt;&gt;
        +create_invitation(membership: HouseholdMember, payload: InvitationCreate, friends: FriendService) Invitation
        +list_received_invitations(user: User) list~ReceivedInvitationRead~
        +accept_invitation(user: User, invitation_id: int) HouseholdRead
        +decline_invitation(user: User, invitation_id: int) None
    }
    class household_deps {
        &lt;&lt;module&gt;&gt;
        +get_household_membership(household_id: int, user: User) HouseholdMember
        +require_admin(membership: HouseholdMember) HouseholdMember
    }
    class FriendService {
        &lt;&lt;interface&gt;&gt;
        +are_friends(user_id: int, other_user_id: int) bool
    }
    Household "1" *-- "1..*" HouseholdMember : members
    HouseholdMember --> HouseholdRole
    HouseholdMember "0..*" --> "1" User
    Household "1" o-- "0..*" Invitation
    Invitation --> InvitationStatus
    Invitation "0..*" --> "1" User : invitee
    household_deps --> household_service : get_membership_or_404
    household_service --> Household
    household_service --> HouseholdMember
    invitation_service --> Invitation
    invitation_service --> HouseholdMember : creates on accept
    invitation_service ..> FriendService : requires friendship
```

#### 3.1.4 CMP-04 Friendship Service

A friendship is a `FriendRequest` in the `ACCEPTED` state, and `DatabaseFriendService` exposes this check to CMP-03 through the `FriendService` protocol.

```mermaid
classDiagram
    class FriendRequest {
        &lt;&lt;model&gt;&gt;
        +int id
        +int requester_user_id
        +int recipient_user_id
        +FriendRequestStatus status
        +datetime created_at
    }
    class FriendRequestStatus {
        &lt;&lt;enumeration&gt;&gt;
        PENDING
        ACCEPTED
        DECLINED
    }
    class friendship_service {
        &lt;&lt;module&gt;&gt;
        +search_users(current_user: User, username: str, limit: int, offset: int) list~User~
        +create_friend_request(requester: User, friend_user_id: int) FriendRequest
        +list_received_requests(recipient: User) list~FriendRequestReceivedRead~
        +list_sent_requests(requester: User) list~FriendRequestReceivedRead~
        +accept_friend_request(recipient: User, request_id: int) FriendRequest
        +decline_friend_request(recipient: User, request_id: int) None
        +cancel_friend_request(requester: User, request_id: int) None
        +list_friends(user: User) list~User~
        +remove_friend(user: User, friend_user_id: int) None
    }
    class FriendService {
        &lt;&lt;interface&gt;&gt;
        +are_friends(user_id: int, other_user_id: int) bool
    }
    class DatabaseFriendService {
        -Session db
        +are_friends(user_id: int, other_user_id: int) bool
    }
    FriendService <|.. DatabaseFriendService
    FriendRequest --> FriendRequestStatus
    FriendRequest "0..*" --> "1" User : requester
    FriendRequest "0..*" --> "1" User : recipient
    friendship_service --> FriendRequest
    DatabaseFriendService --> FriendRequest : queries ACCEPTED
```

#### 3.1.5 CMP-05 Inventory Service

The shared `Item` catalog describes ingredients and appliances, an `InventoryEntry` records a household's stock of one item, and `resolve_user_household_id` checks membership before every operation.

```mermaid
classDiagram
    class Item {
        &lt;&lt;model&gt;&gt;
        +int id
        +str name
        +ItemType item_type
        +str category
        +str subcategory
        +Optional~str~ default_unit
    }
    class ItemType {
        &lt;&lt;enumeration&gt;&gt;
        INGREDIENT
        APPLIANCE
    }
    class InventoryEntry {
        &lt;&lt;model&gt;&gt;
        +int id
        +int household_id
        +int item_id
        +bool is_available
        +Optional~float~ quantity
        +Optional~str~ unit
        +Optional~str~ location
        +datetime updated_at
    }
    class InventoryEntryRead {
        &lt;&lt;schema&gt;&gt;
        +int id
        +ItemRead item
        +bool is_available
        +Optional~float~ quantity
        +Optional~str~ unit
        +Optional~str~ location
    }
    class inventory_service {
        &lt;&lt;module&gt;&gt;
        +list_catalog_items(search: str, category: str, item_type: ItemType, skip: int, limit: int) list~Item~
        +get_catalog_item(item_id: int) Item
        +create_catalog_item(payload: ItemCreate) Item
        +update_catalog_item(item_id: int, payload: ItemUpdate) Item
        +delete_catalog_item(item_id: int, user: User) None
        +resolve_user_household_id(user: User, household_id: int, required_roles: set~HouseholdRole~) int
        +list_inventory_entries(household_id: int, search: str, item_type: ItemType, is_available: bool) list~InventoryEntryRead~
        +get_inventory_entry(entry_id: int, household_id: int) InventoryEntryRead
        +create_inventory_entry(household_id: int, payload: InventoryEntryCreate) InventoryEntryRead
        +update_inventory_entry(entry_id: int, household_id: int, payload: InventoryEntryUpdate) InventoryEntryRead
        +delete_inventory_entry(entry_id: int, household_id: int) None
    }
    Item --> ItemType
    InventoryEntry "0..*" --> "1" Item
    Household "1" o-- "0..*" InventoryEntry
    inventory_service --> Item
    inventory_service --> InventoryEntry
    inventory_service ..> InventoryEntryRead : returns
    inventory_service --> household_service : get_membership_or_404
```

#### 3.1.6 CMP-06 Receipt Service

`upload_receipt` keeps the photo in time-limited private storage, `scan_receipt` turns it into catalog candidates through the `ReceiptScanner`, and `confirm_receipt_items` writes only approved candidates to inventory.

```mermaid
classDiagram
    class ReceiptStorage {
        -Path base_dir
        -int ttl_minutes
        +save(household_id: int, data: bytes, media_type: str) UUID
        +load(household_id: int, receipt_id: UUID) tuple~bytes, str~
        +delete(household_id: int, receipt_id: UUID) None
        +purge_expired() int
    }
    class ReceiptScanner {
        &lt;&lt;interface&gt;&gt;
        +extract(image_bytes: bytes, media_type: str, catalog_listing: str) list~ExtractedLine~
    }
    class GeminiReceiptScanner {
        -str model
        +extract(image_bytes: bytes, media_type: str, catalog_listing: str) list~ExtractedLine~
    }
    class ExtractedLine {
        &lt;&lt;schema&gt;&gt;
        +str raw_text
        +str name
        +Optional~int~ catalog_item_id
        +Optional~float~ quantity
        +Optional~str~ unit
    }
    class CatalogIndex {
        -dict by_id
        -dict by_name
        +canonical(item: Item) Item
        +find_by_name(name: str, fuzzy: bool) Optional~Item~
        +listing() str
    }
    class receipt_service {
        &lt;&lt;module&gt;&gt;
        +read_and_validate_image(file: UploadFile) tuple~bytes, str~
        +upload_receipt(storage: ReceiptStorage, household_id: int, file: UploadFile) ReceiptUploadResponse
        +scan_receipt(scanner: ReceiptScanner, storage: ReceiptStorage, household_id: int, receipt_id: UUID) ReceiptScanResponse
        +normalize_amount(item: Item, quantity: float, unit: str) tuple~float, str~
        +confirm_receipt_items(storage: ReceiptStorage, household_id: int, receipt_id: UUID, items: list~ReceiptConfirmItem~) ReceiptConfirmResponse
        +discard_receipt(storage: ReceiptStorage, household_id: int, receipt_id: UUID) None
    }
    class ReceiptScanResponse {
        &lt;&lt;schema&gt;&gt;
        +UUID receipt_id
        +list~ReceiptCandidate~ candidates
    }
    class ReceiptConfirmItem {
        &lt;&lt;schema&gt;&gt;
        +int item_id
        +Optional~float~ quantity
        +Optional~str~ unit
    }
    ReceiptScanner <|.. GeminiReceiptScanner
    GeminiReceiptScanner ..> ExtractedLine : produces
    receipt_service --> ReceiptStorage
    receipt_service --> ReceiptScanner
    receipt_service --> CatalogIndex : builds from Item
    receipt_service ..> ReceiptScanResponse : returns
    receipt_service ..> ReceiptConfirmItem : consumes
    receipt_service --> InventoryEntry : creates or updates on confirm
```

#### 3.1.7 CMP-07 Preference Service

Preferred and restricted items, allergy items, free-text allergy labels and `DietType` diets are stored per user in small association tables.

```mermaid
classDiagram
    class UserItemPreference {
        &lt;&lt;model&gt;&gt;
        +int user_id
        +int item_id
        +PrefLevel pref
    }
    class PrefLevel {
        &lt;&lt;enumeration&gt;&gt;
        PREFERRED
        RESTRICTED
    }
    class UserAllergyItem {
        &lt;&lt;model&gt;&gt;
        +int user_id
        +int item_id
    }
    class UserAllergyLabel {
        &lt;&lt;model&gt;&gt;
        +int user_id
        +str label
    }
    class UserDiet {
        &lt;&lt;model&gt;&gt;
        +int id
        +int user_id
        +DietType diet_type
    }
    class DietType {
        &lt;&lt;enumeration&gt;&gt;
        VEGAN
        VEGETARIAN
        KETOGENIC
        GLUTEN_FREE
        DAIRY_FREE
        ...
    }
    class UserPreferencesOut {
        &lt;&lt;schema&gt;&gt;
        +list~ItemRead~ preferred_items
        +list~ItemRead~ restricted_items
        +list~ItemRead~ allergy_items
        +list~str~ allergy_labels
    }
    class preference_service {
        &lt;&lt;module&gt;&gt;
        +get_preferences(user_id: int) UserPreferencesOut
        +add_item_preferences(user_id: int, body: ItemPreferenceAdd) UserPreferencesOut
        +delete_item_preferences(user_id: int, body: ItemPreferenceDelete) UserPreferencesOut
        +add_allergy_items(user_id: int, body: AllergyItemAdd) UserPreferencesOut
        +delete_allergy_items(user_id: int, body: AllergyItemDelete) UserPreferencesOut
        +add_allergy_labels(user_id: int, body: AllergyLabelAdd) UserPreferencesOut
        +delete_allergy_labels(user_id: int, body: AllergyLabelDelete) UserPreferencesOut
    }
    class diet_service {
        &lt;&lt;module&gt;&gt;
        +get_diets_by_user(user_id: int) list~UserDiet~
        +add_diet(user_id: int, payload: DietCreate) UserDiet
        +delete_diet(user_id: int, diet_id: int) None
    }
    UserItemPreference --> PrefLevel
    UserDiet --> DietType
    User "1" o-- "0..*" UserItemPreference
    User "1" o-- "0..*" UserAllergyItem
    User "1" o-- "0..*" UserAllergyLabel
    User "1" *-- "0..*" UserDiet
    UserItemPreference "0..*" --> "1" Item
    UserAllergyItem "0..*" --> "1" Item
    preference_service --> UserItemPreference
    preference_service --> UserAllergyItem
    preference_service --> UserAllergyLabel
    preference_service ..> UserPreferencesOut : returns
    diet_service --> UserDiet
```

#### 3.1.8 CMP-08 Recipe Service

`generate_and_save_recipes` asks a `RecipeGenerator` with provider fallback for up to three `SUGGESTED` recipes, approval deducts stock once and logs `RecipeConsumption`s, and owners can attach a moderated `RecipeImage` cover photo.

```mermaid
classDiagram
    class Recipe {
        &lt;&lt;model&gt;&gt;
        +UUID meal_id
        +int user_id
        +Optional~int~ household_id
        +str title
        +Optional~int~ total_prep_minutes
        +Optional~int~ servings
        +list~str~ tags
        +list~dict~ ingredients
        +list~dict~ blocks
        +list~str~ required_appliances
        +list~str~ missing_appliances
        +RecipeStatus status
        +bool is_personal
        +bool is_household_shared
        +bool is_public
        +Optional~UUID~ suggestion_group_id
        +Optional~int~ decided_by_user_id
        +Optional~datetime~ decided_at
    }
    class RecipeStatus {
        &lt;&lt;enumeration&gt;&gt;
        SUGGESTED
        APPROVED
        REJECTED
    }
    class FavoriteMeal {
        &lt;&lt;model&gt;&gt;
        +int user_id
        +UUID meal_id
    }
    class RecipeGeneration {
        &lt;&lt;model&gt;&gt;
        +int id
        +int user_id
        +Optional~int~ household_id
        +list~str~ titles
        +datetime created_at
    }
    class RecipeConsumption {
        &lt;&lt;model&gt;&gt;
        +int id
        +UUID meal_id
        +int household_id
        +int item_id
        +float quantity
        +Optional~str~ unit
    }
    class StructuredRecipe {
        &lt;&lt;schema&gt;&gt;
        +str title
        +int total_prep_minutes
        +list~RecipeTag~ tags
        +list~RecipeIngredient~ ingredients
        +list~str~ required_appliances
        +list~RecipeBlock~ blocks
    }
    class RecipeIngredient {
        &lt;&lt;schema&gt;&gt;
        +Optional~int~ item_id
        +str name
        +Optional~float~ quantity
        +Optional~IngredientUnit~ unit
        +bool missing
    }
    class RecipeBlock {
        &lt;&lt;schema&gt;&gt;
        +str block_id
        +str title
        +bool is_assembly
        +list~RecipeStep~ steps
    }
    class RecipeStep {
        &lt;&lt;schema&gt;&gt;
        +int step_order
        +ActionType action
        +list~str~ target_ingredients
        +StepParameter parameters
        +str instruction_text
    }
    class RecipeGenerator {
        &lt;&lt;interface&gt;&gt;
        +generate(prompt: str, preferences: dict) list~StructuredRecipe~
    }
    class GroqRecipeGenerator {
        -str model
        -str fallback_model
        +generate(prompt: str, preferences: dict) list~StructuredRecipe~
    }
    class GeminiRecipeGenerator {
        -str model
        -str fallback_model
        +generate(prompt: str, preferences: dict) list~StructuredRecipe~
    }
    class ChainedRecipeGenerator {
        -list~RecipeGenerator~ generators
        +generate(prompt: str, preferences: dict) list~StructuredRecipe~
    }
    class prompt_guard {
        &lt;&lt;module&gt;&gt;
        +sanitize_user_prompt(text: str) str
    }
    class RecipeImage {
        &lt;&lt;model&gt;&gt;
        +UUID recipe_id
        +bytes image_data
        +str mime_type
        +datetime updated_at
    }
    class ImageModerator {
        &lt;&lt;interface&gt;&gt;
        +is_safe(image_bytes: bytes, mime_type: str) bool
    }
    class recipe_service {
        &lt;&lt;module&gt;&gt;
        +generate_and_save_recipes(user: User, payload: RecipeGenerateRequest, generator: RecipeGenerator) list~RecipeRead~
        +list_recipes(user: User, tags: list~str~, statuses: list~RecipeStatus~, only_mine: bool) list~RecipeRead~
        +get_recipe(recipe_id: UUID, user: User) RecipeRead
        +approve_recipe(recipe_id: UUID, user: User) RecipeDecisionResponse
        +reject_recipe(recipe_id: UUID, user: User) RecipeRead
        +create_personal_recipe(user: User, payload: RecipeCreate) RecipeRead
        +list_personal_recipes(user: User, household_id: int) list~RecipeRead~
        +update_recipe(recipe_id: UUID, user: User, payload: RecipeUpdate) RecipeRead
        +delete_recipe(recipe_id: UUID, user: User) None
        +fork_recipe(recipe_id: UUID, user: User) RecipeRead
        +set_recipe_photo(recipe_id: UUID, user: User, photo: UploadFile, moderator: ImageModerator) RecipeRead
        +delete_recipe_photo(recipe_id: UUID, user: User) RecipeRead
        +get_recipe_photo(recipe_id: UUID, user: User) RecipeImage
        +list_favorite_meals(user: User) list~RecipeRead~
        +add_favorite_meal(meal_id: UUID, user: User) FavoriteMealResponse
        +remove_favorite_meal(meal_id: UUID, user: User) None
    }
    RecipeGenerator <|.. GroqRecipeGenerator
    RecipeGenerator <|.. GeminiRecipeGenerator
    RecipeGenerator <|.. ChainedRecipeGenerator
    ChainedRecipeGenerator o-- "1..2" RecipeGenerator : primary, backup
    RecipeGenerator ..> StructuredRecipe : produces
    StructuredRecipe *-- "0..*" RecipeIngredient
    StructuredRecipe *-- "1..*" RecipeBlock
    RecipeBlock *-- "1..*" RecipeStep
    Recipe --> RecipeStatus
    Recipe "0..*" --> "1" User : author
    Recipe "0..*" --> "0..1" Household
    Recipe "1" o-- "0..*" RecipeConsumption : deductions on approve
    Recipe "1" *-- "0..1" RecipeImage : cover photo
    FavoriteMeal "0..*" --> "1" Recipe
    FavoriteMeal "0..*" --> "1" User
    recipe_service --> RecipeGenerator : generate
    recipe_service --> ImageModerator : cover photo check
    recipe_service ..> prompt_guard : sanitize wish
    recipe_service --> Recipe
    recipe_service --> RecipeImage
    recipe_service --> RecipeGeneration : logs each run
    recipe_service --> RecipeConsumption
    recipe_service --> FavoriteMeal
    recipe_service --> inventory_service : stock for context and deduction
    recipe_service --> UserItemPreference : member preferences
```

#### 3.1.9 CMP-09 Shopping List Service

Each household has one active `ShoppingList` that merges low-stock items with manual entries and is deleted when its last entry is removed, and `complete_shopping_list` archives bought items as a `ShoppingTrip` and adds them to inventory.

```mermaid
classDiagram
    class ShoppingList {
        &lt;&lt;model&gt;&gt;
        +int id
        +int household_id
        +datetime created_at
        +datetime updated_at
    }
    class ShoppingListEntry {
        &lt;&lt;model&gt;&gt;
        +int id
        +int shopping_list_id
        +int item_id
        +Optional~float~ quantity
        +Optional~str~ unit
        +bool is_bought
        +bool is_manual
    }
    class ShoppingTrip {
        &lt;&lt;model&gt;&gt;
        +int id
        +int household_id
        +Optional~int~ completed_by_user_id
        +bool synced_to_inventory
        +datetime completed_at
    }
    class ShoppingTripItem {
        &lt;&lt;model&gt;&gt;
        +int id
        +int trip_id
        +Optional~int~ item_id
        +str item_name
        +Optional~str~ category
        +Optional~float~ quantity
        +Optional~str~ unit
        +bool added_to_inventory
    }
    class ShoppingListRead {
        &lt;&lt;schema&gt;&gt;
        +int id
        +int household_id
        +list~ShoppingListEntryRead~ entries
    }
    class shopping_list_service {
        &lt;&lt;module&gt;&gt;
        +resolve_household_id(user: User, household_id: int) int
        +get_shopping_list(household_id: int) Optional~ShoppingListRead~
        +generate_shopping_list(household_id: int) Optional~ShoppingListRead~
        +add_shopping_list_entry(household_id: int, payload: ShoppingListEntryCreate) ShoppingListRead
        +update_shopping_list_entry(household_id: int, entry_id: int, payload: ShoppingListEntryUpdate) ShoppingListRead
        +remove_shopping_list_entry(household_id: int, entry_id: int) None
        +clear_shopping_list(household_id: int) None
        +complete_shopping_list(household_id: int, user: User, payload: ShoppingListCompleteRequest) ShoppingListCompleteResponse
        +list_shopping_history(household_id: int, limit: int) list~ShoppingTripRead~
        +readd_shopping_trip(household_id: int, trip_id: int) Optional~ShoppingListRead~
        +delete_shopping_trip(household_id: int, trip_id: int) None
    }
    Household "1" o-- "0..1" ShoppingList
    ShoppingList "1" *-- "1..*" ShoppingListEntry
    ShoppingListEntry "0..*" --> "1" Item
    Household "1" o-- "0..*" ShoppingTrip
    ShoppingTrip "1" *-- "1..*" ShoppingTripItem
    ShoppingTripItem "0..*" --> "0..1" Item
    shopping_list_service --> ShoppingList
    shopping_list_service --> ShoppingListEntry
    shopping_list_service --> ShoppingTrip : archives on complete
    shopping_list_service ..> ShoppingListRead : returns
    shopping_list_service --> InventoryEntry : reads stock, adds purchases
    shopping_list_service --> Recipe : APPROVED history
    shopping_list_service --> inventory_service : household access
```

#### 3.1.10 CMP-10 Social Feed Service

A `MealPost` carries up to four moderated `MealImage`s that the author can edit or delete, and `list_friends_feed` is `list_global_feed` restricted to authors with an `ACCEPTED` `FriendRequest`, FR-48.

```mermaid
classDiagram
    class MealPost {
        &lt;&lt;model&gt;&gt;
        +int id
        +int author_user_id
        +UUID recipe_id
        +Optional~str~ description
        +datetime created_at
    }
    class MealImage {
        &lt;&lt;model&gt;&gt;
        +int id
        +int post_id
        +int position
        +bytes image_data
        +str mime_type
    }
    class MealPostRead {
        &lt;&lt;schema&gt;&gt;
        +int id
        +MealPostAuthor author
        +PostRecipe recipe
        +Optional~str~ description
        +list~str~ image_urls
        +datetime created_at
    }
    class MealFeedPage {
        &lt;&lt;schema&gt;&gt;
        +list~MealPostRead~ items
        +Optional~int~ next_before_id
    }
    class ImageModerator {
        &lt;&lt;interface&gt;&gt;
        +is_safe(image_bytes: bytes, mime_type: str) bool
    }
    class GeminiImageModerator {
        -str model
        +is_safe(image_bytes: bytes, mime_type: str) bool
    }
    class meal_post_service {
        &lt;&lt;module&gt;&gt;
        +publish_meal(author: User, recipe_id: UUID, description: str, photos: list~UploadFile~, moderator: ImageModerator) MealPostRead
        +update_meal_post(user: User, post_id: int, description: str, remove_image_ids: list~int~, new_photos: list~UploadFile~, moderator: ImageModerator) MealPostRead
        +delete_meal_post(user: User, post_id: int) None
        +list_global_feed(limit: int, before_id: int) MealFeedPage
        +list_friends_feed(user: User, limit: int, before_id: int) MealFeedPage
        +get_image_or_404(post_id: int, image_id: int) MealImage
        +image_url(post_id: int, image_id: int) str
    }
    ImageModerator <|.. GeminiImageModerator
    MealPost "1" *-- "0..4" MealImage : ordered by position
    MealPost "0..*" --> "1" User : author
    MealPost "0..*" --> "1" Recipe
    meal_post_service --> ImageModerator : before persisting
    meal_post_service --> MealPost
    meal_post_service --> MealImage
    meal_post_service ..> MealPostRead : returns
    meal_post_service ..> MealFeedPage : returns
    meal_post_service ..> FriendRequest : ACCEPTED friends filter
    meal_post_service --> household_service : membership check before publishing
```

### 3.2 Sequence or Collaboration Diagrams

Each use case is realised with a sequence diagram whose messages are the operations of Section 3.1 and the routes of the API layer. `get_current_user` runs on every request after sign-in and is shown only in UC-02. Only flows that change the message sequence are drawn; the rest are in the notes.

Rules shared by all use cases are not repeated: non-members get 404, Members get 403 on Admin-only operations, invalid input returns 400, and a failed write is rolled back.

#### 3.2.1 Use Case Design Coverage Matrix

| Use case ID | Use case name | Related functional requirement ID(s) | Participating component ID(s) | Diagram reference |
|---|---|---|---|---|
| UC-01 | Install BeeChef PWA | FR-03–FR-05 | CMP-01 | Section 3.2.2 |
| UC-02 | Manage Account Access | FR-06–FR-09 | CMP-01, CMP-02 | Section 3.2.3 |
| UC-03 | Manage a Household | FR-10–FR-14, FR-41–FR-42 | CMP-01, CMP-03, CMP-04 | Section 3.2.4 |
| UC-04 | Manage Inventory | FR-14–FR-16 | CMP-01, CMP-03, CMP-05 | Section 3.2.5 |
| UC-05 | Manage Appliances | FR-14, FR-17–FR-19 | CMP-01, CMP-03, CMP-05 | Section 3.2.6 |
| UC-06 | Add Receipt Items | FR-14, FR-20–FR-23 | CMP-01, CMP-05, CMP-06 | Section 3.2.7 |
| UC-07 | Set Dietary Preferences | FR-24 | CMP-01, CMP-07 | Section 3.2.8 |
| UC-08 | Get Recipe Suggestions | FR-19, FR-24–FR-27 | CMP-01, CMP-03, CMP-05, CMP-07, CMP-08 | Section 3.2.9 |
| UC-09 | Review Recipe | FR-28–FR-33 | CMP-01, CMP-05, CMP-08 | Section 3.2.10 |
| UC-10 | Manage Shopping List | FR-34–FR-36 | CMP-01, CMP-05, CMP-08, CMP-09 | Section 3.2.11 |
| UC-11 | Publish and Browse Meal Feeds | FR-37–FR-38, FR-48 | CMP-01, CMP-03, CMP-04, CMP-08, CMP-10 | Section 3.2.12 |
| UC-12 | Manage Favorites | FR-39 | CMP-01, CMP-08 | Section 3.2.13 |
| UC-13 | Manage Personal Recipes | FR-40 | CMP-01, CMP-03, CMP-08 | Section 3.2.14 |
| UC-14 | Manage Friendships | FR-43–FR-47 | CMP-01, CMP-04 | Section 3.2.15 |

CMP-02 Auth Service participates in every use case after UC-01 through `get_current_user` and is therefore not repeated in the table.

#### 3.2.2 UC-01 — Install BeeChef PWA

| Field | Description |
|---|---|
| **Use case ID** | UC-01 |
| **Use case name** | Install BeeChef PWA |
| **Related Project Plan task(s)** | T-03 / WBS-3.1, WBS-3.2 |
| **Related functional requirement(s)** | FR-03–FR-05 |
| **Actor(s)** | UT-01 — Unauthenticated User |
| **Participating components** | CMP-01 — Frontend App |
| **Pre-condition(s)** | BeeChef is online; the user has a supported mobile browser. |
| **Post-condition(s)** | The installed app loads its cached shell offline; BeeChef remains available in the responsive browser while online. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor U as Unauthenticated User
    participant B as Browser
    participant FE as Frontend App
    participant SW as Service Worker
    participant C as Caddy

    U->>B: Open BeeChef URL
    B->>C: GET /
    C-->>B: index.html, assets, manifest
    B->>FE: Render responsive layout
    FE->>B: registerServiceWorker("/sw.js")
    B->>SW: install
    SW->>C: GET PRECACHE_URLS
    C-->>SW: shell files
    SW->>SW: cache.put(shell)
    B-->>FE: beforeinstallprompt
    FE-->>U: Show InstallPromptBanner
    alt User installs
        U->>FE: Tap Install
        FE->>B: deferredPrompt.prompt()
        B-->>U: Native install dialog
        U->>B: Accept
        B-->>FE: appinstalled
        FE-->>U: Standalone app available
        U->>B: Go offline, open installed app
        B->>SW: fetch(navigate /)
        SW->>SW: cache.match("/index.html")
        SW-->>B: cached shell
        B->>FE: Render shell offline
        FE-->>U: Show OfflineBanner
    else A1 User continues in browser
        U->>FE: Dismiss banner
        FE->>FE: sessionStorage dismissed
        FE-->>U: Responsive layout, online only
    end
```

**Main success flow:**  
On first load the Service Worker precaches the application shell. When the browser signals that the site is installable, the app shows `InstallPromptBanner`; accepting the native dialog installs BeeChef as a standalone app. Offline, navigation requests are answered from the cached `index.html` and `OfflineBanner` tells the user that live data is unavailable.

**Alternative / exception flows:**  
- **A1 — Continue in the browser.** The user dismisses the banner; the choice is remembered for the session. The responsive layout remains available online; the shell is still cached, but there is no installed app to launch offline.
- The Service Worker never caches `/api/*` or `/uploads/*`, so inventory, recipes and feeds are always fetched live; offline use is limited to the shell.

#### 3.2.3 UC-02 — Manage Account Access

| Field | Description |
|---|---|
| **Use case ID** | UC-02 |
| **Use case name** | Manage Account Access |
| **Related Project Plan task(s)** | T-04 / WBS-4.1, WBS-4.2 |
| **Related functional requirement(s)** | FR-06–FR-09 |
| **Actor(s)** | UT-01 — Unauthenticated User; UT-02 — Authenticated User |
| **Participating components** | CMP-01 — Frontend App; CMP-02 — Auth Service |
| **Pre-condition(s)** | The actor can access BeeChef; signing out requires an active session. |
| **Post-condition(s)** | The account exists and the session is ended. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor U as User
    participant FE as Frontend App
    participant API as AuthRouter
    participant SEC as security
    participant DEP as deps
    participant DB as PostgreSQL

    alt Register
        U->>FE: Submit registration form
        FE->>API: POST /api/v1/auth/register UserCreate
        API->>DB: Check email and user_name
        alt A2 Invalid or duplicate input
            API-->>FE: 400 error detail
            FE-->>U: Show error, no account created
        else Valid input
            API->>SEC: hash_password(password)
            SEC-->>API: hashed_password
            API->>DB: INSERT User
            API-->>FE: 201 UserRead
            Note over FE: Continues with sign-in automatically
        end
    else A1 Existing account
        U->>FE: Submit email and password
    end

    FE->>API: POST /api/v1/auth/login UserLogin
    API->>DB: Load User by email
    API->>SEC: verify_password(password, hashed)
    alt A3 Invalid credentials
        API-->>FE: 401 Incorrect email or password
        FE-->>U: Show error, no session
    else Valid credentials
        API->>SEC: create_access_token(user.id)
        SEC-->>API: JWT
        API-->>FE: Token
        FE->>FE: setToken(JWT)
        FE->>API: GET /api/v1/auth/me Bearer JWT
        API->>DEP: get_current_user(token)
        DEP->>SEC: decode_access_token(token)
        DEP->>DB: Load User by id
        DEP-->>API: User
        API-->>FE: UserRead
        FE-->>U: Open protected pages
    end

    U->>FE: Sign out
    FE->>FE: setToken(null), clear cached user
    FE-->>U: Redirect to login
    Note over FE,DEP: Later protected requests have no token, get_current_user returns 401
```

**Main success flow:**  
Registration stores the user with a hashed password, after which the app signs in automatically. `login` returns a JWT that the app stores and sends with every request, where `get_current_user` validates it. Sign-out is client-side: the token is discarded, so protected routes reject further requests.

**Alternative / exception flows:**  
- **A1 — Existing account.** The user signs in directly and the flow continues at the login request.
- **A2 — Invalid registration input.** Schema errors or an email or user name that is already taken return 400 and no account is created. The user can correct the form and resubmit.
- **A3 — Invalid credentials.** `login` returns 401 with the same message whether the email or the password is wrong. A dummy hash check keeps the response time identical, so the reply does not reveal which accounts exist.
- **E1 — Account access fails.** A database error during registration rolls back the insert. Repeated attempts are throttled by `rate_limit` and return 429. An expired or invalid token makes `get_current_user` return 401; the app then clears the session and shows the login page.

#### 3.2.4 UC-03 — Manage a Household

| Field | Description |
|---|---|
| **Use case ID** | UC-03 |
| **Use case name** | Manage a Household |
| **Related Project Plan task(s)** | T-05, T-06 / WBS-5.1–WBS-5.3, WBS-6.1, WBS-6.2 |
| **Related functional requirement(s)** | FR-10–FR-14, FR-41–FR-42 |
| **Actor(s)** | UT-02 — Authenticated User; UT-04 — Household Admin |
| **Participating components** | CMP-01 — Frontend App; CMP-03 — Household Service; CMP-04 — Friendship Service |
| **Pre-condition(s)** | The creator and invitee are signed in; updates and invitations require Admin permission; sending an invitation requires an accepted friendship with the invitee. |
| **Post-condition(s)** | The household, updates, invitation and membership changes are saved. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor A as Household Admin
    actor I as Invitee
    participant FE as Frontend App
    participant API as HouseholdRouter
    participant DEP as household_deps
    participant HS as household_service
    participant IS as invitation_service
    participant FS as FriendService
    participant DB as PostgreSQL

    A->>FE: Submit household name
    FE->>API: POST /api/v1/households HouseholdCreate
    API->>HS: create_household(user, payload)
    HS->>DB: INSERT Household and HouseholdMember ADMIN
    API-->>FE: 201 HouseholdRead

    A->>FE: Edit household details
    FE->>API: PATCH /api/v1/households/{id} HouseholdUpdate
    API->>DEP: require_admin(membership)
    DEP->>HS: get_membership_or_404(user, id)
    API->>HS: update_household(membership, payload)
    HS->>DB: UPDATE Household
    API-->>FE: HouseholdRead

    A->>FE: Invite an accepted friend
    FE->>API: POST /api/v1/households/{id}/invitations InvitationCreate
    API->>DEP: require_admin(membership)
    API->>IS: create_invitation(membership, payload, friends)
    IS->>FS: are_friends(admin_id, invitee_id)
    alt E2 Not an accepted friend
        IS-->>API: 404 Friend not found
        API-->>FE: Error, no invitation created
    else Accepted friend
        IS->>DB: Check existing member and pending invitation
        IS->>DB: INSERT Invitation PENDING
        API-->>FE: 201 InvitationRead
    end

    I->>FE: Open received invitations
    FE->>API: GET /api/v1/invitations
    API->>IS: list_received_invitations(user)
    API-->>FE: Pending invitations
    alt Accept
        I->>FE: Accept invitation
        FE->>API: POST /api/v1/invitations/{id}/accept
        API->>IS: accept_invitation(user, id)
        IS->>DB: Lock Invitation, INSERT HouseholdMember MEMBER, status ACCEPTED
        API-->>FE: HouseholdRead
    else A2 Decline
        I->>FE: Decline invitation
        FE->>API: POST /api/v1/invitations/{id}/decline
        API->>IS: decline_invitation(user, id)
        IS->>DB: status DECLINED
        API-->>FE: 204
    end

    A->>FE: Open member list
    FE->>API: GET /api/v1/households/{id}/members
    API->>HS: list_members(membership)
    API-->>FE: list HouseholdMemberRead
    A->>FE: Remove a member
    FE->>API: DELETE /api/v1/households/{id}/members/{user_id}
    API->>DEP: require_admin(membership)
    API->>HS: remove_member(membership, user_id)
    HS->>DB: DELETE HouseholdMember
    API-->>FE: 204
```

**Main success flow:**  
The creator becomes the household's Admin. Every household request resolves the caller's membership through `get_household_membership`, and Admin-only operations add `require_admin`. `create_invitation` accepts only invitees who are accepted friends and not already members or invited, and `accept_invitation` adds the invitee as a Member in one locked transaction. The Admin can then list members and remove one with `remove_member`, which ends that user's access immediately.

**Alternative / exception flows:**  
- **A1 — Existing household.** The Admin opens the household settings and starts at the update request.
- **A2 — Decline invitation.** `decline_invitation` sets the status to `DECLINED`; no membership is created.
- **A3 — Manage existing membership.** The Admin opens an existing household and starts at the member list.
- **E1 — Invitation cannot be accepted.** An invitation that is no longer pending, or an invitee who is already a member, returns 409 without changes.
- **E2 — Invitee is not an accepted friend.** Unknown users and non-friends get the same 404, so user IDs cannot be probed.

#### 3.2.5 UC-04 — Manage Inventory

| Field | Description |
|---|---|
| **Use case ID** | UC-04 |
| **Use case name** | Manage Inventory |
| **Related Project Plan task(s)** | T-06, T-07 / WBS-6.2, WBS-7.1, WBS-7.2 |
| **Related functional requirement(s)** | FR-14–FR-16 |
| **Actor(s)** | UT-03 — Household Member |
| **Participating components** | CMP-01 — Frontend App; CMP-03 — Household Service; CMP-05 — Inventory Service |
| **Pre-condition(s)** | The signed-in actor belongs to the household and has inventory access. |
| **Post-condition(s)** | The current inventory is displayed and any successful update is saved. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as InventoryRouter
    participant INV as inventory_service
    participant HS as household_service
    participant DB as PostgreSQL

    M->>FE: Open inventory
    FE->>API: GET /api/v1/inventory?household_id&item_type=ingredient
    API->>INV: resolve_user_household_id(user, household_id)
    INV->>HS: get_membership_or_404(user, household_id)
    API->>INV: list_inventory_entries(household_id, item_type)
    INV->>DB: SELECT InventoryEntry JOIN Item
    API-->>FE: list InventoryEntryRead
    FE-->>M: Ingredients with quantities and units, or empty state

    alt Edit an ingredient
        M->>FE: Change quantity or unit
        FE->>API: PATCH /api/v1/inventory/{entry_id} InventoryEntryUpdate
        API->>INV: resolve_user_household_id(user, household_id)
        API->>INV: update_inventory_entry(entry_id, household_id, payload)
        INV->>DB: UPDATE quantity, unit, is_available
        Note over INV,DB: Quantity 0 or less removes the entry
    else A2 Add an ingredient
        M->>FE: Pick a catalog item, enter quantity and unit
        FE->>API: POST /api/v1/inventory InventoryEntryCreate
        API->>INV: resolve_user_household_id(user, household_id)
        API->>INV: create_inventory_entry(household_id, payload)
        INV->>DB: Check duplicate item, INSERT InventoryEntry
    end
    API-->>FE: InventoryEntryRead
    FE-->>M: Updated inventory
```

**Main success flow:**  
`resolve_user_household_id` checks membership before every operation. `update_inventory_entry` saves the new quantity and unit and derives availability from the quantity; a quantity of zero removes the ingredient.

**Alternative / exception flows:**  
- **A1 — Inventory is empty.** The list is empty and the page shows the empty state.
- **A2 — Manual addition.** The member chooses an item from the shared catalog through `GET /api/v1/items`. `create_inventory_entry` rejects an item that is already in the inventory with 409, and a zero quantity with 400. If no unit is given, the item's default unit is used.

#### 3.2.6 UC-05 — Manage Appliances

| Field | Description |
|---|---|
| **Use case ID** | UC-05 |
| **Use case name** | Manage Appliances |
| **Related Project Plan task(s)** | T-06, T-08 / WBS-6.2, WBS-8.1, WBS-8.2 |
| **Related functional requirement(s)** | FR-14, FR-17–FR-19 |
| **Actor(s)** | UT-03 — Household Member |
| **Participating components** | CMP-01 — Frontend App; CMP-03 — Household Service; CMP-05 — Inventory Service |
| **Pre-condition(s)** | The signed-in actor belongs to the household and has appliance access. |
| **Post-condition(s)** | The current appliance list is displayed and available to recipe-generation workflows. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as InventoryRouter
    participant INV as inventory_service
    participant DB as PostgreSQL
    participant RS as recipe_service

    M->>FE: Open appliances
    FE->>API: GET /api/v1/inventory?household_id&item_type=appliance
    API->>INV: resolve_user_household_id(user, household_id)
    API->>INV: list_inventory_entries(household_id, item_type)
    INV->>DB: SELECT InventoryEntry JOIN Item APPLIANCE
    API-->>FE: list InventoryEntryRead
    FE-->>M: Appliances, or empty state

    alt Edit an appliance
        M->>FE: Toggle availability or change location
        FE->>API: PATCH /api/v1/inventory/{entry_id} InventoryEntryUpdate
        API->>INV: update_inventory_entry(entry_id, household_id, payload)
        INV->>DB: UPDATE is_available, location
    else A2 Add an appliance
        M->>FE: Pick an appliance from the catalog
        FE->>API: POST /api/v1/inventory InventoryEntryCreate
        API->>INV: create_inventory_entry(household_id, payload)
        INV->>DB: INSERT InventoryEntry without quantity
    end
    API-->>FE: InventoryEntryRead
    FE-->>M: Updated appliance list

    Note over RS,DB: Later recipe requests read available APPLIANCE entries, FR-19
    RS->>DB: Load available appliances for kitchen context
```

**Main success flow:**  
Appliances are `APPLIANCE` catalog items in the same inventory table, so this use case reuses the inventory routes with an `item_type` filter and never stores quantities. Recipe generation reads the current entries on every request, so saved changes take effect immediately, FR-19.

**Alternative / exception flows:**  
- **A1 — No appliances are listed.** The page shows the empty state.
- **A2 — Manual addition.** The member picks an appliance from the catalog; duplicates return 409.

#### 3.2.7 UC-06 — Add Receipt Items

| Field | Description |
|---|---|
| **Use case ID** | UC-06 |
| **Use case name** | Add Receipt Items |
| **Related Project Plan task(s)** | T-06, T-09 / WBS-6.2, WBS-9.1–WBS-9.3 |
| **Related functional requirement(s)** | FR-14, FR-20–FR-23 |
| **Actor(s)** | UT-03 — Household Member; UT-06 — Receipt API |
| **Participating components** | CMP-01 — Frontend App; CMP-05 — Inventory Service; CMP-06 — Receipt Service |
| **Pre-condition(s)** | The signed-in actor belongs to the household and can add inventory items. |
| **Post-condition(s)** | Only confirmed candidates are added to inventory. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as ReceiptRouter
    participant RS as receipt_service
    participant ST as ReceiptStorage
    participant SC as ReceiptScanner
    participant GEM as Gemini API
    participant DB as PostgreSQL

    M->>FE: Choose receipt photo
    FE->>API: POST /api/v1/receipts multipart file
    API->>RS: upload_receipt(storage, household_id, file)
    RS->>RS: read_and_validate_image(file)
    alt E1 Invalid image
        RS-->>API: 400 or 413
        API-->>FE: Image cannot be processed
    else Valid image
        RS->>ST: save(household_id, data, media_type)
        ST-->>RS: receipt_id
        API-->>FE: 201 receipt_id
    end

    FE->>API: POST /api/v1/receipts/{receipt_id}/scan
    API->>RS: scan_receipt(scanner, storage, household_id, receipt_id)
    RS->>ST: load(household_id, receipt_id)
    RS->>DB: Load catalog into CatalogIndex
    RS->>SC: extract(image_bytes, media_type, catalog.listing())
    SC->>GEM: Receipt image and catalog listing
    GEM-->>SC: Structured JSON
    alt E2 Scanning fails
        SC-->>RS: ReceiptScanError
        API-->>FE: 502, photo kept for retry
    else E1 Not a receipt
        SC-->>RS: NotAReceiptError
        RS->>ST: delete(household_id, receipt_id)
        API-->>FE: 400 unreadable receipt
    else Candidates found
        SC-->>RS: list ExtractedLine
        RS->>RS: Match to catalog, normalize_amount
        API-->>FE: ReceiptScanResponse
        FE-->>M: Candidates for review
    end

    M->>FE: Correct, select and confirm
    FE->>API: POST /api/v1/receipts/{receipt_id}/confirm ReceiptConfirmRequest
    API->>RS: confirm_receipt_items(storage, household_id, receipt_id, items)
    alt A2 No candidate confirmed
        RS->>ST: delete(household_id, receipt_id)
        API-->>FE: added_count 0
    else Items confirmed
        RS->>DB: Create or update InventoryEntry, one COMMIT
        RS->>ST: delete(household_id, receipt_id)
        API-->>FE: ReceiptConfirmResponse
    end
    FE-->>M: Result and updated inventory
```

**Main success flow:**  
Upload, scan and confirm are separate requests, and the photo waits in private storage between them. Scanning writes nothing; confirming adds only the selected items, merged into existing stock with unit conversion, in one transaction, and then deletes the photo.

**Alternative / exception flows:**  
- **A1 — Discard candidates.** Unselected candidates are simply not sent in the confirm request. Cancelling the whole flow calls `DELETE /api/v1/receipts/{receipt_id}`, which deletes the photo.
- **A2 — No candidates confirmed.** An empty confirm deletes the photo and leaves inventory unchanged.
- **E1 — Invalid image.** Wrong type or a file over 10 MB is rejected at upload. A photo that is not a receipt is rejected at scan and deleted.
- **E2 — Scanning fails.** Gemini errors and quota limits return 502. The photo is kept so the member can retry the scan without uploading again.
- A failed confirmation keeps the photo so the member can fix the problem and confirm again. Abandoned photos are purged by `purge_expired`.

#### 3.2.8 UC-07 — Set Dietary Preferences

| Field | Description |
|---|---|
| **Use case ID** | UC-07 |
| **Use case name** | Set Dietary Preferences |
| **Related Project Plan task(s)** | T-10 / WBS-10.1 |
| **Related functional requirement(s)** | FR-24 |
| **Actor(s)** | UT-02 — Authenticated User |
| **Participating components** | CMP-01 — Frontend App; CMP-07 — Preference Service |
| **Pre-condition(s)** | The actor is signed in and can access personal preferences. |
| **Post-condition(s)** | Preferences are saved for recipe requests. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor U as Authenticated User
    participant FE as Frontend App
    participant API as PreferenceRouter
    participant PS as preference_service
    participant DS as diet_service
    participant DB as PostgreSQL

    U->>FE: Open dietary preferences
    FE->>API: GET /api/v1/preferences
    API->>PS: get_preferences(user_id)
    PS->>DB: SELECT preferences, allergy items and labels
    API-->>FE: UserPreferencesOut
    FE->>API: GET /api/v1/diet
    API->>DS: get_diets_by_user(user_id)
    API-->>FE: list DietResponse
    FE-->>U: Saved values, or empty sections

    U->>FE: Add or remove preferred items, restrictions, allergies and diets
    loop Each changed list
        alt Preferred or restricted items
            FE->>API: POST /api/v1/preferences/items ItemPreferenceAdd
            API->>PS: add_item_preferences(user_id, body)
        else Allergy items
            FE->>API: POST /api/v1/preferences/allergies/items AllergyItemAdd
            API->>PS: add_allergy_items(user_id, body)
        else Allergy labels
            FE->>API: POST /api/v1/preferences/allergies/labels AllergyLabelAdd
            API->>PS: add_allergy_labels(user_id, body)
        else Diets
            FE->>API: POST /api/v1/diet DietCreate
            API->>DS: add_diet(user_id, payload)
        end
        PS->>DB: INSERT or DELETE rows
        API-->>FE: Updated values
    end
    FE-->>U: Saved preferences
```

**Main success flow:**  
Preferences belong to the user, so no membership check is needed. Removals use the `/delete` variant of each preference route or `DELETE /api/v1/diet/{diet_id}`, and recipe generation reads these values for every selected member, UC-08.

**Alternative / exception flows:**  
- **Cancellation.** Leaving the page without saving sends no request.
- Adding a diet that is already selected returns 409.

#### 3.2.9 UC-08 — Get Recipe Suggestions

| Field | Description |
|---|---|
| **Use case ID** | UC-08 |
| **Use case name** | Get Recipe Suggestions |
| **Related Project Plan task(s)** | T-08, T-10, T-11 / WBS-8.2, WBS-10.2, WBS-11.1, WBS-11.2 |
| **Related functional requirement(s)** | FR-19, FR-24–FR-27 |
| **Actor(s)** | UT-03 — Household Member; UT-05 — AI Recipe Generation API |
| **Participating components** | CMP-01 — Frontend App; CMP-03 — Household Service; CMP-05 — Inventory Service; CMP-07 — Preference Service; CMP-08 — Recipe Service |
| **Pre-condition(s)** | The signed-in actor belongs to a household and can request recipes using household and personal data. |
| **Post-condition(s)** | Returned suggestions are displayed; inventory is unchanged. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as RecipeRouter
    participant RS as recipe_service
    participant INV as inventory_service
    participant DB as PostgreSQL
    participant GEN as ChainedRecipeGenerator
    participant GROQ as Groq API
    participant GEM as Gemini API

    M->>FE: Choose members, filters and optional wish
    FE->>API: POST /api/recipes/generate RecipeGenerateRequest
    Note over API: Rate limit, prompt_guard sanitizes the wish
    API->>RS: generate_and_save_recipes(user, payload, generator)
    RS->>DB: Preferences and allergies of selected members
    RS->>INV: resolve_user_household_id(user, household_id)
    RS->>DB: Ingredients, appliances, recent titles
    RS->>GEN: generate(prompt, preferences=context)
    GEN->>GROQ: Kitchen context, strict JSON schema
    alt Groq answers
        GROQ-->>GEN: Suggestions JSON
    else Groq fails or quota exceeded
        GEN->>GEM: Same request
        GEM-->>GEN: Suggestions JSON
    end
    GEN-->>RS: list StructuredRecipe
    RS->>RS: Screen suggestions, ask again if fewer than 3

    alt A1 No usable suggestion
        RS-->>API: 422 no suggestions
        API-->>FE: Message, inventory unchanged
    else E1 All providers fail
        RS-->>API: 502 generation failed
        API-->>FE: Message, inventory unchanged
    else Suggestions ready
        RS->>DB: Replace earlier SUGGESTED batch, INSERT Recipe and RecipeGeneration
        API-->>FE: 201 list RecipeRead
        FE-->>M: Up to three suggestion cards
    end
```

**Main success flow:**  
The request carries the selected members, diet and meal-type filters, servings, a time limit and an optional free-text wish, which `prompt_guard` cleans before it reaches the AI. The kitchen context combines the members' preferences and allergies, household ingredients and appliances, and recently suggested titles. `ChainedRecipeGenerator` tries Groq first and falls back to Gemini. The answer is validated against the `StructuredRecipe` schema and screened again for allergies, restrictions, missing items and repeats, with one top-up request if fewer than three suggestions survive. Results replace the user's earlier undecided batch.

**Alternative / exception flows:**  
- **A1 — No suggestions.** If nothing passes the rules, the service returns 422 with a hint such as using fewer filters. Inventory is unchanged.
- **E1 — Service fails or is unavailable.** If every provider fails, the service returns 502. A server with no recipe provider configured returns 503 and too many requests return 429. Generation never writes to inventory, so stock stays unchanged in every case.

#### 3.2.10 UC-09 — Review Recipe

| Field | Description |
|---|---|
| **Use case ID** | UC-09 |
| **Use case name** | Review Recipe |
| **Related Project Plan task(s)** | T-12, T-13 / WBS-12.1, WBS-12.2, WBS-13.1, WBS-13.2 |
| **Related functional requirement(s)** | FR-28–FR-33 |
| **Actor(s)** | UT-03 — Household Member |
| **Participating components** | CMP-01 — Frontend App; CMP-05 — Inventory Service; CMP-08 — Recipe Service |
| **Pre-condition(s)** | The signed-in actor belongs to the household and has a suggestion to review. |
| **Post-condition(s)** | Approval is recorded and the final recipe's ingredient quantities are deducted once. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as RecipeRouter
    participant RS as recipe_service
    participant DB as PostgreSQL

    M->>FE: Open a suggestion
    FE->>API: GET /api/recipes/{recipe_id}
    API->>RS: get_recipe(recipe_id, user)
    RS->>DB: SELECT Recipe
    API-->>FE: RecipeRead
    FE-->>M: Ingredients, steps, missing items

    opt A1 Edit the suggestion
        M->>FE: Edit ingredients or quantities
        FE->>API: PATCH /api/recipes/{recipe_id} RecipeUpdate
        API->>RS: update_recipe(recipe_id, user, payload)
        RS->>DB: UPDATE Recipe while SUGGESTED
        API-->>FE: RecipeRead
    end

    alt Approve
        M->>FE: Approve
        FE->>API: POST /api/recipes/{recipe_id}/approve
        API->>RS: approve_recipe(recipe_id, user)
        RS->>DB: SELECT Recipe FOR UPDATE
        alt A3 Already approved
            RS-->>API: already_processed, recorded deductions
        else Suggested
            RS->>DB: Deduct InventoryEntry quantities, INSERT RecipeConsumption
            RS->>DB: status APPROVED, delete rest of the batch
            alt E1 Deduction fails
                RS->>DB: ROLLBACK
                RS-->>API: 500 nothing deducted
            else Success
                RS->>DB: COMMIT
                RS-->>API: RecipeDecisionResponse
            end
        end
        API-->>FE: Result
    else A2 Reject
        M->>FE: Reject
        FE->>API: POST /api/recipes/{recipe_id}/reject
        API->>RS: reject_recipe(recipe_id, user)
        RS->>DB: status REJECTED
        API-->>FE: RecipeRead, inventory unchanged
    end
    FE-->>M: Decision and deductions
```

**Main success flow:**  
`approve_recipe` locks the recipe row so parallel approvals cannot both deduct, converts each ingredient into the stock unit, records each deduction as a `RecipeConsumption`, marks the recipe `APPROVED` and deletes the rest of the batch, all in one transaction. The response lists the applied deductions, and approved recipes form the cooking history used by UC-10.

**Alternative / exception flows:**  
- **A1 — Edit the suggestion.** `update_recipe` lets the owner change ingredients and steps while the recipe is still `SUGGESTED`; afterwards it returns 409.
- **A2 — Reject.** `reject_recipe` records `REJECTED` and never touches inventory. A recipe that is already approved cannot be rejected.
- **A3 — Repeated approval.** A second approval finds the recipe already `APPROVED` and returns the recorded deductions with `already_processed`, so nothing is deducted twice, FR-32.
- **E1 — Deduction fails.** Any error rolls back the whole transaction, so no partial deduction persists, FR-33.

#### 3.2.11 UC-10 — Manage Shopping List

| Field | Description |
|---|---|
| **Use case ID** | UC-10 |
| **Use case name** | Manage Shopping List |
| **Related Project Plan task(s)** | T-14, T-15 / WBS-14.1, WBS-14.2, WBS-15.1, WBS-15.2 |
| **Related functional requirement(s)** | FR-34–FR-36 |
| **Actor(s)** | UT-03 — Household Member |
| **Participating components** | CMP-01 — Frontend App; CMP-05 — Inventory Service; CMP-08 — Recipe Service; CMP-09 — Shopping List Service |
| **Pre-condition(s)** | The signed-in actor belongs to the household and can access its inventory and shopping list. |
| **Post-condition(s)** | Saved changes remain available across app sessions. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as ShoppingRouter
    participant SH as shopping_list_service
    participant DB as PostgreSQL

    M->>FE: Open shopping list
    FE->>API: GET /api/v1/shopping-list?household_id
    API->>SH: resolve_household_id(user, household_id)
    API->>SH: get_shopping_list(household_id)
    SH->>DB: SELECT ShoppingList and entries
    API-->>FE: ShoppingListRead or empty
    FE-->>M: Saved list, or empty state with Generate list

    opt A2 Generate or regenerate
        M->>FE: Generate list
        FE->>API: POST /api/v1/shopping-list/generate
        API->>SH: generate_shopping_list(household_id)
        SH->>DB: Lock household
        SH->>DB: Ingredients of APPROVED recipes
        SH->>DB: Current ingredient stock
        SH->>SH: Keep items meeting the low-stock condition
        SH->>DB: Merge into list, keep manual and bought entries, one COMMIT
        API-->>FE: ShoppingListRead
    end

    alt Update or mark bought
        FE->>API: PATCH /api/v1/shopping-list/entries/{entry_id}
        API->>SH: update_shopping_list_entry(household_id, entry_id, payload)
    else A3 Add an item
        FE->>API: POST /api/v1/shopping-list/entries
        API->>SH: add_shopping_list_entry(household_id, payload)
    else A1 Remove an entry
        FE->>API: DELETE /api/v1/shopping-list/entries/{entry_id}
        API->>SH: remove_shopping_list_entry(household_id, entry_id)
        Note over SH,DB: Removing the last entry deletes the list
    else A4 Clear the list
        FE->>API: DELETE /api/v1/shopping-list
        API->>SH: clear_shopping_list(household_id)
    end
    SH->>DB: COMMIT
    API-->>FE: Updated list
    FE-->>M: Saved shopping list

    opt A5 Complete the shopping trip
        M->>FE: Finish shopping, review bought items
        FE->>API: POST /api/v1/shopping-list/complete ShoppingListCompleteRequest
        API->>SH: complete_shopping_list(household_id, user, payload)
        SH->>DB: Lock household, load bought entries
        SH->>DB: INSERT ShoppingTrip and ShoppingTripItem
        SH->>DB: Add purchases to InventoryEntry
        SH->>DB: Delete bought entries or the whole list, one COMMIT
        API-->>FE: ShoppingListCompleteResponse
    end

    opt A6 Use trip history
        FE->>API: GET /api/v1/shopping-list/history
        API->>SH: list_shopping_history(household_id, limit)
        API-->>FE: list ShoppingTripRead
        FE->>API: POST /api/v1/shopping-list/history/{trip_id}/readd
        API->>SH: readd_shopping_trip(household_id, trip_id)
        API-->>FE: ShoppingListRead
    end
```

**Main success flow:**  
Each household has at most one active list, which stays saved across sessions. Every change runs under a household lock and is committed at once, so concurrent edits by members do not corrupt the list.

**Alternative / exception flows:**  
- **A1 — Remove an entry.** The entry is deleted. If it was the last one, the list is deleted in the same transaction, FR-36.
- **A2 — Generate or regenerate.** `generate_shopping_list` collects the ingredients of the household's approved recipes and the ingredients currently in stock, and keeps those that meet the low-stock condition. The household's history is used instead of one member's, so all members share the same list. It merges them into the saved list: entries added by hand, marked `is_manual`, and bought entries stay, generated entries that are no longer low are removed and new low-stock items are added. This runs in one transaction, FR-34 and FR-35.
- **A3 — Add or mark bought.** A new entry is added for a catalog item, or `is_bought` is toggled.
- **A4 — Clear the list.** After confirmation, the list and all its entries are deleted.
- **A5 — Complete the shopping trip.** `complete_shopping_list` needs at least one bought entry. It archives the bought entries as a `ShoppingTrip`, adds them to inventory unless the member turns this off for the trip or for single items, and deletes the bought entries, or the whole list when nothing else remains. All of this is one transaction.
- **A6 — Trip history.** Past trips are listed newest first; a trip can be added back to the active list or deleted.
- Only completing a trip changes stock.

#### 3.2.12 UC-11 — Publish and Browse Meal Feeds

| Field | Description |
|---|---|
| **Use case ID** | UC-11 |
| **Use case name** | Publish and Browse Meal Feeds |
| **Related Project Plan task(s)** | T-16 / WBS-16.1, WBS-16.2 |
| **Related functional requirement(s)** | FR-37–FR-38, FR-48 |
| **Actor(s)** | UT-03 — Household Member; UT-02 — Authenticated User |
| **Participating components** | CMP-01 — Frontend App; CMP-03 — Household Service; CMP-04 — Friendship Service; CMP-08 — Recipe Service; CMP-10 — Social Feed Service |
| **Pre-condition(s)** | The actors are signed in; publishing requires current household membership, browsing does not. |
| **Post-condition(s)** | The meal is globally published; the selected feed displays only qualifying meals. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor HM as Household Member
    actor U as Authenticated User
    participant FE as Frontend App
    participant API as PostRouter
    participant MP as meal_post_service
    participant HS as household_service
    participant MOD as ImageModerator
    participant GEM as Gemini API
    participant DB as PostgreSQL

    HM->>FE: Pick recipe, caption and up to 4 photos
    FE->>API: POST /api/v1/posts multipart
    API->>MP: publish_meal(author, recipe_id, description, photos, moderator)
    MP->>HS: Verify current household membership
    MP->>DB: Load shareable Recipe
    MP->>MP: Check photo count, type and size
    loop Each photo
        MP->>MOD: is_safe(image_bytes, mime_type)
        MOD->>GEM: Photo with strict safety settings
        GEM-->>MOD: Verdict
    end
    alt Unsafe photo or check failed
        API-->>FE: Error, nothing saved
    else All photos safe
        MP->>DB: INSERT MealPost and MealImage, one COMMIT
        API-->>FE: 201 MealPostRead
        FE-->>HM: Published to Global Feed
    end

    U->>FE: Select Global or Friends Feed
    alt Global Feed
        FE->>API: GET /api/v1/posts?limit&before_id
        API->>MP: list_global_feed(limit, before_id)
        MP->>DB: Posts newest first
    else A3 Friends Feed
        FE->>API: GET /api/v1/posts/friends?limit&before_id
        API->>MP: list_friends_feed(user, limit, before_id)
        MP->>DB: Posts whose author is an accepted friend
    end
    API-->>FE: MealFeedPage
    FE->>API: GET /api/v1/posts/{post_id}/images/{image_id}
    API-->>FE: Image bytes
    FE-->>U: Feed, or empty-feed state

    opt A4 Edit or delete own post
        alt Edit
            HM->>FE: Change caption, remove or add photos
            FE->>API: PATCH /api/v1/posts/{post_id} multipart
            API->>MP: update_meal_post(user, post_id, description, remove_image_ids, new_photos, moderator)
            MP->>MOD: is_safe for each new photo
            MP->>DB: UPDATE MealPost, DELETE and INSERT MealImage
            API-->>FE: MealPostRead
        else Delete
            HM->>FE: Delete post
            FE->>API: DELETE /api/v1/posts/{post_id}
            API->>MP: delete_meal_post(user, post_id)
            MP->>DB: DELETE MealPost and its MealImage rows
            API-->>FE: 204
        end
    end
```

**Main success flow:**  
Publishing requires current household membership, FR-37, and a recipe that is the author's own or public. Up to four photos are checked for type and size, and each must pass the `ImageModerator`, which asks Gemini with strict safety settings, before the post and its photos are saved in one transaction. Browsing needs no household; both feeds return posts newest first with keyset paging, and photos are served by a separate authenticated route because an image tag cannot send the JWT.

**Alternative / exception flows:**  
- **A1 — Browse without publishing.** The user opens the feed directly.
- **A2 — No meals.** An empty page is shown as the empty-feed state.
- **A3 — Switch feed.** `list_friends_feed` applies the same paging but only includes authors who have an accepted friendship with the user. The filter runs in the backend, so removed or pending friends never appear, FR-48.
- **A4 — Edit or delete own post.** Only the author can change a post. `update_meal_post` changes the caption, removes the selected photos and adds new ones after moderation, keeping the limit of four photos. `delete_meal_post` removes the post and its photos. Other users get 403.
- **Exceptions.** An unsuitable photo is rejected with 422, and if moderation cannot run the post is refused.

#### 3.2.13 UC-12 — Manage Favorites

| Field | Description |
|---|---|
| **Use case ID** | UC-12 |
| **Use case name** | Manage Favorites |
| **Related Project Plan task(s)** | T-17 / WBS-17.1, WBS-17.2 |
| **Related functional requirement(s)** | FR-39 |
| **Actor(s)** | UT-02 — Authenticated User |
| **Participating components** | CMP-01 — Frontend App; CMP-08 — Recipe Service |
| **Pre-condition(s)** | The actor is signed in and can access favorites. |
| **Post-condition(s)** | The list reflects saved or removed recipes; the original recipe is unchanged. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor U as Authenticated User
    participant FE as Frontend App
    participant API as RecipeRouter
    participant RS as recipe_service
    participant DB as PostgreSQL

    U->>FE: Open favorites
    FE->>API: GET /api/recipes/favorites
    API->>RS: list_favorite_meals(user)
    RS->>DB: FavoriteMeal JOIN accessible Recipe
    API-->>FE: list RecipeRead
    FE-->>U: Saved recipes, or empty state

    alt Save a favorite
        U->>FE: Open a recipe and tap favorite
        FE->>API: POST /api/recipes/{meal_id}/favorite
        API->>RS: add_favorite_meal(meal_id, user)
        RS->>DB: Check recipe access
        RS->>DB: INSERT FavoriteMeal ON CONFLICT DO NOTHING
        API-->>FE: 201 FavoriteMealResponse
    else A1 Remove a favorite
        U->>FE: Tap favorite again
        FE->>API: DELETE /api/recipes/{meal_id}/favorite
        API->>RS: remove_favorite_meal(meal_id, user)
        RS->>DB: DELETE FavoriteMeal
        API-->>FE: 204
    end
    FE-->>U: Updated favorites
```

**Main success flow:**  
A favorite only links the user to a recipe, so the recipe never changes. The list shows only recipes the user can still see, and saving the same recipe twice has no effect.

**Alternative / exception flows:**  
- **A1 — Remove a favorite.** `remove_favorite_meal` deletes the link and the list is refreshed.
- **A2 — No favorites.** The page shows the empty state.
- Recipes the user cannot access return 404.

#### 3.2.14 UC-13 — Manage Personal Recipes

| Field | Description |
|---|---|
| **Use case ID** | UC-13 |
| **Use case name** | Manage Personal Recipes |
| **Related Project Plan task(s)** | T-18 / WBS-18.1, WBS-18.2 |
| **Related functional requirement(s)** | FR-40 |
| **Actor(s)** | UT-03 — Household Member |
| **Participating components** | CMP-01 — Frontend App; CMP-03 — Household Service; CMP-08 — Recipe Service |
| **Pre-condition(s)** | The actor is signed in and belongs to the selected household; existing recipes must belong to the actor and that household. |
| **Post-condition(s)** | Personal recipes reflect successful changes. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as RecipeRouter
    participant RS as recipe_service
    participant INV as inventory_service
    participant MOD as ImageModerator
    participant DB as PostgreSQL

    M->>FE: Open personal recipes
    FE->>API: GET /api/recipes/personal?household_id
    API->>RS: list_personal_recipes(user, household_id)
    RS->>INV: resolve_user_household_id(user, household_id)
    RS->>DB: Own recipes and recipes shared with the household
    API-->>FE: list RecipeRead
    FE-->>M: Saved recipes and Create option

    alt Create
        M->>FE: Fill in and submit recipe form
        FE->>API: POST /api/recipes/personal RecipeCreate
        API->>RS: create_personal_recipe(user, payload)
        RS->>INV: resolve_user_household_id(user, household_id)
        RS->>DB: Validate ingredient items in catalog
        RS->>DB: INSERT Recipe is_personal
        API-->>FE: 201 RecipeRead
    else A1 View
        FE->>API: GET /api/recipes/{recipe_id}
        API->>RS: get_recipe(recipe_id, user)
        API-->>FE: RecipeRead
    else A2 Edit
        FE->>API: PATCH /api/recipes/{recipe_id} RecipeUpdate
        API->>RS: update_recipe(recipe_id, user, payload)
        RS->>DB: Owner check, UPDATE Recipe
        API-->>FE: RecipeRead
    else A3 Remove
        FE->>API: DELETE /api/recipes/{recipe_id}
        API->>RS: delete_recipe(recipe_id, user)
        RS->>DB: Owner check, DELETE Recipe
        API-->>FE: 204
    else A4 Set cover photo
        FE->>API: PUT /api/recipes/{recipe_id}/photo multipart
        API->>RS: set_recipe_photo(recipe_id, user, photo, moderator)
        RS->>MOD: is_safe(image_bytes, mime_type)
        RS->>DB: Owner check, INSERT or UPDATE RecipeImage
        API-->>FE: RecipeRead
    end
    FE-->>M: Updated recipe list
```

**Main success flow:**  
Personal recipes are `Recipe` rows marked `is_personal`. Sharing with a household requires membership, every ingredient must be a catalog item, and the list shows the member's own recipes plus those shared with the selected household.

**Alternative / exception flows:**  
- **A1 — View.** `get_recipe` returns the details of an accessible recipe.
- **A2 — Edit.** `update_recipe` allows changes only by the owner; other users get 403.
- **A3 — Remove.** `delete_recipe` removes the recipe after the same owner check.
- **A4 — Cover photo.** The owner can upload one cover photo. `set_recipe_photo` validates it, checks it with the `ImageModerator` and stores or replaces the `RecipeImage`; `delete_recipe_photo` removes it. Anyone who can view the recipe can load the photo.

#### 3.2.15 UC-14 — Manage Friendships

| Field | Description |
|---|---|
| **Use case ID** | UC-14 |
| **Use case name** | Manage Friendships |
| **Related Project Plan task(s)** | T-28 / WBS-23.1, WBS-23.2 |
| **Related functional requirement(s)** | FR-43–FR-47 |
| **Actor(s)** | UT-02 — Authenticated User, acting as sender or recipient |
| **Participating components** | CMP-01 — Frontend App; CMP-04 — Friendship Service |
| **Pre-condition(s)** | Both users are registered and signed in; only the recipient may respond to a pending request; only friendship participants may remove it. |
| **Post-condition(s)** | Acceptance establishes a mutual friendship; rejection does not. Removal updates both friend lists, new-invitation eligibility and Friends Feed filtering. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor S as Sender
    actor R as Recipient
    participant FE as Frontend App
    participant API as FriendsRouter
    participant FSV as friendship_service
    participant DB as PostgreSQL

    S->>FE: Search by user name
    FE->>API: GET /api/v1/friends/search?username
    API->>FSV: search_users(user, username)
    API-->>FE: Matching users
    S->>FE: Send friend request
    FE->>API: POST /api/v1/friends/requests friend_user_id
    API->>FSV: create_friend_request(requester, friend_user_id)
    alt E1 Self, unknown or duplicate request
        FSV-->>API: 400, 404 or 409
        API-->>FE: Error, no request created
    else Valid
        FSV->>DB: INSERT FriendRequest PENDING
        API-->>FE: 201 request
    end

    R->>FE: Open received requests
    FE->>API: GET /api/v1/friends/requests
    API->>FSV: list_received_requests(recipient)
    API-->>FE: Pending requests
    alt Accept
        R->>FE: Accept
        FE->>API: POST /api/v1/friends/requests/{id}/accept
        API->>FSV: accept_friend_request(recipient, id)
        FSV->>DB: Check recipient and PENDING, status ACCEPTED
        API-->>FE: Accepted request
    else A2 Reject
        R->>FE: Reject
        FE->>API: POST /api/v1/friends/requests/{id}/decline
        API->>FSV: decline_friend_request(recipient, id)
        FSV->>DB: status DECLINED
        API-->>FE: 204
    end

    S->>FE: Open friends and remove one
    FE->>API: GET /api/v1/friends
    API->>FSV: list_friends(user)
    FE->>API: DELETE /api/v1/friends/{friend_user_id}
    API->>FSV: remove_friend(user, friend_user_id)
    FSV->>DB: DELETE ACCEPTED FriendRequest
    API-->>FE: 204
    Note over FSV,DB: Invitations and Friends Feed read accepted requests live
```

**Main success flow:**  
`create_friend_request` blocks self-requests and existing pending or accepted relationships in either direction, and only the recipient can accept a pending request. Because invitations, UC-03, and the Friends Feed, UC-11, check accepted requests at request time, removing a friendship ends both immediately.

**Alternative / exception flows:**  
- **A1 — View sent requests.** `GET /api/v1/friends/requests/sent` lists the sender's pending requests; a sender can also cancel one with `DELETE /api/v1/friends/requests/{id}`.
- **A2 — Reject.** `decline_friend_request` records `DECLINED` and no friendship is created.
- **A3 — View friends without removing.** The user opens the list and leaves without changes.
- **A4 — Empty list.** Empty requests or friends lists show the empty state.
- **E1 — Invalid or duplicate request.** Self-requests return 400, unknown users 404 and duplicate relationships 409.
- **E2 — Unauthorized action.** Responses by anyone other than the recipient, or removals by users outside the friendship, return 404 without changing data.
- **E3 — Request no longer pending.** Accepting or rejecting a closed request returns 409 and no duplicate friendship is created.

### 3.3 Data Flow Diagram

#### 3.3.1 Level 0 — Context Diagram

![DFD Level 0](images/level_0.png)

**Diagram notes:**  
- **User.** Every person using BeeChef, whatever their household role. The user sends account, household, inventory, receipt, recipe, shopping, friend and social inputs, and receives results or errors for each group.
- **AI Service.** The external AI providers, Groq and Gemini, shown as one entity because the system reaches them only through the `RecipeGenerator`, `ReceiptScanner` and `ImageModerator` interfaces. BeeChef sends receipt images with the catalog listing, recipe context, and user-uploaded meal and recipe photos for moderation, and receives extracted items, recipe suggestions, moderation verdicts or errors. The AI never creates photos.
- **System boundary.** The frontend, backend, database and file storage of Section 2.1 are all inside process 0.

#### 3.3.2 Level 1 — Main System Processes

![DFD Level 1](images/level_1.png)

| Process ID | Process name | Input data flows | Output data flows | Related data store(s) | Related FR / UC ID(s) |
|---|---|---|---|---|---|
| 1.0 | Manage Accounts | Account and preference data; account and preference records | Account results and errors; account and preference updates | D1 | FR-06–FR-09, FR-24 / UC-02, UC-07 |
| 2.0 | Manage Households and Stock | Household and stock changes; memberships and invitations; catalog and stock; accepted friendships | Household results, inventory and errors; access updates; stock updates | D2, D3, D5 | FR-10–FR-18, FR-41–FR-42 / UC-03–UC-05 |
| 3.0 | Process Receipt | Receipt image and confirmation; memberships; catalog and stock; extracted items and service errors | Receipt candidates, stock result and errors; receipt image and catalog listing; confirmed stock updates | D2, D3 | FR-20–FR-23 / UC-06 |
| 4.0 | Manage Recipes | Recipe request, decision and favorites; memberships; dietary preferences; ingredients and appliances; recipes, history and favorites; recipe suggestions, moderation verdicts and service errors | Recipes, history and errors; recipe context and uploaded cover photos for moderation; approved stock deductions; saved recipes, decisions and favorites | D1, D2, D3, D4 | FR-19, FR-25–FR-33, FR-39–FR-40 / UC-08, UC-09, UC-12, UC-13 |
| 5.0 | Manage Social Features | Posts, images and friendship requests; current memberships for publishing; user profiles; shared recipes; social records; moderation verdicts and errors | Feeds, friend lists and action results; meal photos; social updates | D1, D2, D4, D5 | FR-37–FR-38, FR-43–FR-48 / UC-11, UC-14 |
| 6.0 | Manage Shopping List | Shopping-list request, changes and completed trips; memberships; current ingredient stock; cooking history; saved household list, entries and trips | Shopping list, trips and errors; purchased stock updates; list and trip creation, updates and deletions | D2, D3, D4, D6 | FR-34–FR-36 / UC-10 |

**Diagram notes:**  
- **Data stores.** D1 holds users, profile photos, dietary preferences and diets, D2 households, memberships and invitations, D3 the item catalog and household inventory including appliances, D4 recipes, cover photos, cooking history and favorites, D5 friend requests, meal posts and their images, and D6 the saved household shopping lists and completed shopping trips. All six are tables in the PostgreSQL database of Section 2.1. Store and entity symbols that appear more than once denote the same store or entity.
- **Process to component mapping.** 1.0 is realised by CMP-02 and CMP-07, 2.0 by CMP-03 and CMP-05, 3.0 by CMP-06, 4.0 by CMP-08, 5.0 by CMP-04 and CMP-10, and 6.0 by CMP-09.
- **Access control.** Every process that works on household data reads memberships from D2 first, so users only see and change data of households they belong to, FR-14.
- **Consistency of stock.** Besides 2.0, processes 3.0, 4.0 and 6.0 write D3: confirmed receipt items, approved recipe deductions and items bought on a completed shopping trip. Each writes only after the user confirms, and each write is a single transaction, NFR-04.
- **Balance with Level 0.** The eight user flow groups of Level 0 are split across the six processes, and the AI Service flows map to 3.0 for receipts, 4.0 for recipe generation and cover photo moderation and 5.0 for meal photo moderation. No external flow exists that is not in Level 0.

#### 3.3.3 Level 2 — Process Receipt

| Field | Description |
|---|---|
| **Parent process ID and name** | 3.0 — Process Receipt |
| **Related Project Plan subtask** | T-09 / WBS-9.1–WBS-9.3 |
| **Related use case(s)** | UC-06 |
| **Related functional requirement(s)** | FR-20–FR-23 |
| **Reason for decomposition** | Receipt processing spans three separate requests, calls an external AI service, keeps a photo between requests and must change stock only for confirmed items. These steps need more detail than a single process shows. |

![DFD Level 2](images/level_2.png)

| Subprocess ID | Subprocess name | Input data | Output data | Purpose |
|---|---|---|---|---|
| 3.1 | Validate Upload | Receipt image; memberships | Validated receipt image; receipt ID and household; upload or access errors | Checks household membership, file type and size, then stores the photo privately under a new receipt ID. |
| 3.2 | Extract Items | Receipt ID and household; memberships; stored receipt image; catalog listing; extracted items and service errors | Receipt image and catalog listing; extracted items and household; extraction errors | Sends the stored photo with the catalog listing to the AI Service and turns its answer into extracted lines. |
| 3.3 | Match Candidates | Extracted items and household; catalog | Candidates and warnings; candidate context | Links each line to a catalog item and converts quantities and units to the ones the household uses. |
| 3.4 | Confirm and Save | Corrected and confirmed items; candidate context; memberships; catalog and stock | Confirmed stock updates; image deletion; stock result and validation errors | Adds only the confirmed items to inventory in one transaction, then deletes the photo. |

**Diagram notes:**  
- **Code mapping.** 3.1 is `upload_receipt` in CMP-06, 3.2 and 3.3 together form `scan_receipt` and write nothing, and 3.4 is `confirm_receipt_items`. A scan failure keeps the photo in T1 for a retry; a photo that is not a receipt is rejected and deleted.
- **Flow between subprocesses.** Only the receipt ID moves from 3.1 to 3.2; the photo itself stays in T1. 3.2 passes raw extracted lines to 3.3, which turns them into catalog candidates for the user. 3.4 receives the user's corrected selection together with the candidate context and is the only subprocess that writes D3.
- **T1 Temporary Receipt Images** is a store local to process 3.0, so it does not appear in Level 1. It is the private file storage of Section 2.1, and photos left behind by abandoned flows are purged after a time limit.
- **Balance with Level 1.** The flows crossing the boundary are exactly the flows of process 3.0 in Level 1.

#### DFD Updates from Requirements Analysis

| Diagram / process affected | Change from Requirements Specification | Reason for change | Related requirement or design component |
|---|---|---|---|
| Level 0, Level 1 process 5.0 | Added meal photo flow to the AI Service and moderation verdict flow back | Every post photo is checked by Gemini before it is stored | FR-37 / UC-11 / CMP-10 |
| Level 1 process 5.0 | Added reads of user profiles from D1 and shared recipes from D4 | User search and feed authors come from user records; every post is linked to a recipe | FR-37–FR-38, FR-43 / UC-11, UC-14 / CMP-04, CMP-10 |
| Level 0, Level 1 process 3.0, Level 2 process 3.2 | Receipt flow to the AI Service now carries the catalog listing; 3.2 reads the catalog from D3 | The AI links receipt lines directly to catalog IDs | FR-21 / UC-06 / CMP-06 |
| Level 2 process 3.0 | Added local store T1 Temporary Receipt Images with flows from 3.1, to 3.2 and from 3.4 | Upload, scan and confirm are separate requests, so the photo is kept privately between them and deleted when the flow ends | FR-20–FR-23 / UC-06 / CMP-06 |
| Level 0, Level 1 process 4.0 | Added flow of user-uploaded cover photos to the AI Service for moderation and verdicts back | Cover photos uploaded by recipe owners are checked by Gemini before they are stored | FR-40 / UC-13 / CMP-08 |
| Level 1 process 6.0 | Added purchased stock updates to D3; D6 renamed Shopping Lists and Trips and now also holds completed trips | Completing a shopping trip archives it and adds the bought items to inventory | FR-35–FR-36 / UC-10 / CMP-09 |