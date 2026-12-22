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
| **Submission date** | 2026-12-22 |
| **Document version** | 1.1 |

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
| 1.1 | 2026-12-22 | Household design | Added | Members can leave a household; Admins can list and cancel open invitations. |
| 1.1 | 2026-12-22 | Social feed design | Added / Updated | Added likes and dislikes, comments, public profiles, and a new-post count built with the Observer pattern; publishing requires an own recipe instead of household membership. |
| 1.1 | 2026-12-22 | Recipe design | Added / Updated | Added recipe history and cooking a past recipe again; personal recipes no longer require household membership. |
| 1.1 | 2026-12-22 | Sequence diagrams | Added / Updated | Added UC-15–UC-19 and moved the related flows out of UC-10 and UC-11. |
| 1.1 | 2026-12-22 | Architecture, class diagrams, and data flow | Updated | Aligned components, operations, and stored data with the implemented application. |

---

## 1. Introduction

BeeChef is a PWA-enabled web application for shared household inventory and meal planning. It combines ingredient and appliance tracking, receipt-based stock entry, and AI recipe suggestions tailored to available resources and dietary preferences. Users review recipes before cooking; approved meals deduct ingredients from shared stock. Cooking history and current stock guide a saved household shopping list, and completed shopping trips can restock the inventory. Global and Friends feeds let users share meals, react, comment, and discover what others are cooking, while household membership and permissions support shared kitchen management.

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
    PROXY <-->|"/api/*, /health*"| BE
    BE <-->|SQL| DB
    BE <-->|Temporary receipt photos| FS
    BE <-->|Recipe context, JSON| GROQ
    BE <-->|Receipt image, post and cover photos, recipe context, JSON| GEMINI
```

#### Internal Components

| Component | Technology | Responsibility | Communicates with |
|---|---|---|---|
| Frontend App | React 19, Vite, Tailwind CSS, React Router | Renders every screen, stores the JWT in browser storage and sends it with every backend request. | Caddy, Service Worker |
| Service Worker | Custom `sw.js` built with the app | Precaches the application shell so the installed PWA opens offline. API responses are never cached. | Frontend App, Caddy |
| Caddy | Caddy 2 in the frontend container | Serves the built frontend, terminates TLS, adds security headers, compresses responses and proxies `/api/*` and `/health*` to the backend. | Frontend App, Backend App |
| Backend App | Python, FastAPI, Pydantic, SQLAlchemy, Alembic | Exposes the REST API, verifies JWTs and household roles, applies business rules, rate limits requests, validates images and orchestrates AI calls. Runs migrations and catalog seeding on startup. | Caddy, PostgreSQL, File Storage, Gemini, Groq |
| PostgreSQL Database | PostgreSQL 16 | Single store for users, profile photos, preferences and diets, households, memberships, invitations, friendships, catalog, inventory, recipes and cover photos, favorites, shopping lists and trips, and meal posts with their photos, reactions, comments and notifications. | Backend App |
| File Storage | Docker volume on the host | `private_receipts/` keeps receipt photos only during a scan and purges them after a TTL. | Backend App |

#### External Components

| Component | Access | Used for | Related requirement(s) |
|---|---|---|---|
| Google Gemini API | `google-genai` SDK through a shared `gemini_client`, with an API key or Vertex AI on GCP | Reads receipt photos and matches lines to catalog items. Moderates every meal-post and recipe cover photo before storage. Backup recipe provider. | FR-20–FR-23, FR-25–FR-27, FR-58 |
| Groq API | Free tier, OpenAI-compatible REST over `httpx` | AI Recipe Generation API, UT-05: primary provider that turns inventory, appliances and member preferences into up to three structured recipes, with a smaller fallback model when rate-limited. | FR-25–FR-27 |

**System architecture notes:**  
- **User → Frontend App** Users work in the browser or the installed PWA. The only data kept on the device are the JWT, the basic details of the signed-in user, the selected household and the cached application shell.
- **Frontend App → Caddy → Backend App** The frontend sends asynchronous HTTPS requests with JSON or multipart bodies and a Bearer JWT header. Caddy serves static assets and forwards `/api/v1/*`, `/api/recipes/*` and `/health*` to the backend on port 8000, so production needs no CORS exceptions. The Vite dev server proxies the same paths locally.
- **Backend App ↔ PostgreSQL** The database container is reachable only by the backend over the Docker network. Access goes through SQLAlchemy sessions and the schema is versioned with Alembic. Stock changes from cooking, receipt confirmation or completed shopping trips are committed atomically, NFR-04.
- **Backend App ↔ File Storage** Uploads are validated as JPEG, PNG or WebP under 10 MB. Receipt photos are kept in a private directory only until the items are confirmed, the scan is cancelled or the photo expires. Meal-post, recipe cover and profile photos are stored in the database instead, so a record and its photos are saved or rolled back together.
- **Backend App → Gemini / Groq** Credentials live only on the backend: API keys, or for Gemini on GCP the host's service account through Vertex AI. Receipt scanning sends the image with the catalog listing and returns candidates for user review. Recipe generation builds a kitchen-context prompt and requests strict JSON that is validated with Pydantic before use. The provider in `RECIPE_PROVIDER` is tried first; the other is the backup.
- **Deployment** All server components run with Docker Compose on one host. GitHub Actions runs CI on every pull request and deploys `main` over SSH, then checks `/health/db`.

**Architectural decisions and constraints:**  
- **Stateless JWT API** Signed HS256 tokens with configurable expiry; authentication runs as a FastAPI dependency on every protected route, and household and friendship checks run in the backend before any data is read or changed. API docs are disabled in production.
- **Edge server in front of the API** Caddy centralises TLS, security headers, compression and long-lived caching of hashed assets, while `index.html`, `sw.js` and the manifest stay uncached so PWA updates arrive immediately.
- **Offline shell only** The PWA precaches the shell but never live data, so users always see current stock.
- **AI isolated behind the backend** Providers sit behind `ReceiptScanner`, `RecipeGenerator` and `ImageModerator` protocols, so they can be swapped or mocked. Provider errors become explicit retryable exceptions, quota and overload responses trigger model fallback, and inventory changes wait for user confirmation.
- **Observers for new posts** Publishing a meal only announces the new post to the attached `PostObserver`s, so a new reaction to a post is added as an observer without changing the publishing code. A failing observer never affects the saved post.
- **Free-tier services only** Gemini and Groq quotas and overloads are mitigated with a primary/backup pair, bounded completion tokens, backend rate limiting and a prompt guard for free-text wishes.
- **Single-host deployment** Zero cost and simplicity were preferred over horizontal scaling; the database and temporary receipt photos live in named volumes on the same host. Object storage is a possible future place for photos but is outside the current design.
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
    SOC -.->|friends feed, friend status| FR
    SOC -.->|linked recipe| REC
    HH & FR & SOC -.->|profile photos| AUTH

    AUTH & HH & FR & INV & RCP & PREF & REC & SHOP & SOC --> MODELS
    MODELS --> DB
    RCP -->|temporary receipt photo| FS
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
| CMP-02 | Auth Service | `core/security.py`, `api/deps.py`, `user_pp_service.py` | Registration, login, sign-out, password and user name changes, profile photo, JWT and verification. | — | FR-06–FR-09, FR-49, NFR-01 |
| CMP-03 | Household Service | `household_service.py`, `invitation_service.py`, `household_deps.py` | Household lifecycle, member list, removal and leaving, Admin and Member checks, sending, answering and cancelling invitations to friends. | CMP-02, CMP-04 | FR-10–FR-14, FR-41–FR-42, FR-50–FR-52 |
| CMP-04 | Friendship Service | `friendship_service.py`, `friend_service.py` | User search, friend requests, accept, decline, cancel, remove; `are_friends` check, friend status and friend IDs for other components. | CMP-02 | FR-43–FR-47 |
| CMP-05 | Inventory Service | `inventory_service.py`, `db/seed.py` | Item catalog, seeding and user-created items, household stock with quantities and units, appliances. | CMP-03 | FR-15–FR-19 |
| CMP-06 | Receipt Service | `receipt_service.py`, `receipt_scanner.py`, `receipt_storage.py` | Receipt upload, Item extraction, catalog matching, user confirmation, atomic stock write, photo purge. | CMP-05, Gemini | FR-20–FR-23, NFR-04 |
| CMP-07 | Preference Service | `preference_service.py`, `diet_service.py` | Preferred and restricted items, allergy items and labels, diets. | — | FR-24 |
| CMP-08 | Recipe Service | `recipe_service.py`, `recipe_generator.py`, `core/prompt_guard.py` | Kitchen context, AI generation with provider fallback, personal recipes with user-uploaded cover photos checked by moderation, favorites, approve with stock deduction, reject, recipe history and cooking again. | CMP-03, CMP-05, CMP-07, Groq, Gemini | FR-19, FR-25–FR-33, FR-39–FR-40, FR-58–FR-59, NFR-04 |
| CMP-09 | Shopping List Service | `shopping_list_service.py` | Saved household list, manual entries, low-stock detection from cooking history, regeneration, completing trips into inventory, trip history. | CMP-05, CMP-08 | FR-34–FR-36, FR-53 |
| CMP-10 | Social Feed Service | `meal_post_service.py`, `comment_service.py`, `user_profile_service.py`, `post_publisher.py`, `post_notification_service.py`, `image_moderator.py` | Publish, edit and delete meals with moderated photos, Global Feed, Friends Feed, likes and dislikes, comments, public profiles, new-post notifications, image delivery. | CMP-02, CMP-04, CMP-08, Gemini | FR-37–FR-38, FR-48, FR-54–FR-58 |

---

## 3. Low Level Design

### 3.1 Class Diagrams

One diagram per component. Service modules are drawn as classes with the `<<module>>` stereotype because the backend exposes its business logic as module-level functions; every function takes the SQLAlchemy `Session` as its first argument, omitted below for brevity. Persistent entities carry the `<<model>>` stereotype, request and response schemas `<<schema>>`, and pluggable protocols such as external AI providers and post observers `<<interface>>`. Common framework classes such as `Session`, `UploadFile` and `HTTPException` are not repeated in each diagram.

#### 3.1.1 CMP-01 Frontend App

The frontend is built from function components and hooks rather than classes, so its React parts are drawn with `<<page>>`, `<<context>>`, `<<hook>>` and `<<module>>` stereotypes; pages read shared state from contexts and hooks, and backend calls go through shared request functions, which add the JWT and turn error responses into errors with a status and message.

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
        MyPostsPage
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
        +object result
        +object lastRequest
        +start(payload) Promise
        +markSeen() void
    }
    class useHouseholds {
        &lt;&lt;hook&gt;&gt;
        +list~Household~ households
        +Household activeHousehold
        +reload() Promise
        +selectHousehold(id) void
        +addHousehold(household) void
        +updateHousehold(household) void
        +removeHousehold(id) void
    }
    class useMealFeed {
        &lt;&lt;hook&gt;&gt;
        +list~MealPost~ posts
        +bool hasMore
        +loadMore() void
        +reload() void
        +addPublishedPost(post) void
        +updatePost(post) void
        +removePost(id) void
        +updateReactions(id, reactions) void
        +changeCommentCount(id, change) void
    }
    class usePostReactions {
        &lt;&lt;hook&gt;&gt;
        +Set pendingIds
        +int failedPostId
        +react(post, clicked) Promise
    }
    class useComments {
        &lt;&lt;hook&gt;&gt;
        +list~Comment~ comments
        +bool hasOlder
        +loadOlder() Promise
        +add(body) Promise~bool~
        +remove(commentId) Promise
    }
    class useUserProfile {
        &lt;&lt;hook&gt;&gt;
        +UserProfile profile
        +addFriend() Promise
        +cancelRequest() Promise
        +acceptRequest() Promise
        +declineRequest() Promise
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
    Pages --> useMealFeed
    Pages --> usePostReactions
    Pages --> useComments
    Pages --> useUserProfile
    Pages --> usePwaInstall
    Pages --> useOnlineStatus
    Pages --> FeatureApis
    AuthContext --> api : login, me
    useHouseholds --> api
    useMealFeed --> api
    usePostReactions --> api
    useComments --> api
    useUserProfile --> api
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
    class PasswordChange {
        &lt;&lt;schema&gt;&gt;
        +str current_password
        +str new_password
    }
    class UsernameChange {
        &lt;&lt;schema&gt;&gt;
        +str new_user_name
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
        +ids_with_photo(user_ids: list~int~) set~int~
    }
    User "1" *-- "0..1" UserPP : profile photo
    AuthRouter --> security : uses
    AuthRouter --> deps : uses
    AuthRouter ..> UserCreate
    AuthRouter ..> UserLogin
    AuthRouter ..> PasswordChange
    AuthRouter ..> UsernameChange
    AuthRouter ..> UserRead
    AuthRouter --> User : creates, reads
    user_pp_service --> UserPP : creates or replaces
    deps --> security : decode token
    deps --> User : loads
```

#### 3.1.3 CMP-03 Household Service

A `Household` has one Admin and many Members, `household_deps` enforces membership and the Admin role, and invitations require an accepted friendship checked through `FriendService`. In the code the Admin role is named `OWNER` and `require_admin` is named `require_owner`.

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
        +leave_household(membership: HouseholdMember) None
    }
    class invitation_service {
        &lt;&lt;module&gt;&gt;
        +create_invitation(membership: HouseholdMember, payload: InvitationCreate, friends: FriendService) Invitation
        +list_sent_invitations(membership: HouseholdMember) list~SentInvitationRead~
        +cancel_invitation(membership: HouseholdMember, invitation_id: int) None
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

A friendship is a `FriendRequest` in the `ACCEPTED` state, and `DatabaseFriendService` exposes this check to CMP-03 through the `FriendService` protocol; `friend_ids` and `get_friend_status` serve the feeds and profiles of CMP-10.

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
    class FriendStatus {
        &lt;&lt;enumeration&gt;&gt;
        SELF
        NONE
        REQUEST_SENT
        REQUEST_RECEIVED
        FRIENDS
    }
    class friendship_service {
        &lt;&lt;module&gt;&gt;
        +search_users(current_user: User, username: str, limit: int, offset: int) list~FriendSearchResult~
        +create_friend_request(requester: User, friend_user_id: int) FriendRequest
        +list_received_requests(recipient: User) list~FriendRequestReceivedRead~
        +list_sent_requests(requester: User) list~FriendRequestReceivedRead~
        +accept_friend_request(recipient: User, request_id: int) FriendRequest
        +decline_friend_request(recipient: User, request_id: int) None
        +cancel_friend_request(requester: User, request_id: int) None
        +list_friends(user: User) list~FriendSearchResult~
        +remove_friend(user: User, friend_user_id: int) None
        +get_friend_status(viewer: User, user_id: int) tuple~FriendStatus, int~
        +friend_ids(user_id: int) Select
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
    friendship_service ..> FriendStatus : returns
    DatabaseFriendService --> FriendRequest : queries ACCEPTED
```

#### 3.1.5 CMP-05 Inventory Service

The shared `Item` catalog describes ingredients and appliances and grows when users create missing items, an `InventoryEntry` records a household's stock of one item, and `resolve_user_household_id` checks membership before every operation.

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
        +bool removed
    }
    class inventory_service {
        &lt;&lt;module&gt;&gt;
        +list_catalog_items(search: str, category: str, subcategory: str, item_type: ItemType, skip: int, limit: int) list~Item~
        +get_catalog_item(item_id: int) Item
        +create_catalog_item(payload: ItemCreate) Item
        +resolve_user_household_id(user: User, household_id: int, allow_none: bool, required_roles: set~HouseholdRole~) int
        +list_inventory_entries(household_id: int, search: str, item_type: ItemType, category: str, location: str, is_available: bool) list~InventoryEntryRead~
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

`upload_receipt` keeps the photo in time-limited private storage, `scan_receipt` turns it into catalog candidates through the `ReceiptScanner`, and `confirm_receipt_items` writes only approved candidates to inventory, creating catalog items for new names.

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
        +bool is_food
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
        +normalize_amount(item: Item, quantity: float, unit: str, raw_text: str) tuple~float, str~
        +confirm_receipt_items(storage: ReceiptStorage, household_id: int, receipt_id: UUID, items: list~ReceiptConfirmItem~) ReceiptConfirmResponse
        +discard_receipt(storage: ReceiptStorage, household_id: int, receipt_id: UUID) None
    }
    class ReceiptScanResponse {
        &lt;&lt;schema&gt;&gt;
        +list~ReceiptCandidate~ candidates
    }
    class ReceiptCandidate {
        &lt;&lt;schema&gt;&gt;
        +int candidate_id
        +str raw_text
        +str extracted_name
        +bool is_food
        +Optional~float~ quantity
        +Optional~str~ unit
        +Optional~int~ matched_item_id
        +Optional~str~ matched_item_name
    }
    class ReceiptConfirmItem {
        &lt;&lt;schema&gt;&gt;
        +Optional~int~ item_id
        +Optional~ReceiptNewItem~ new_item
        +Optional~float~ quantity
        +Optional~str~ unit
        +Optional~str~ location
    }
    ReceiptScanner <|.. GeminiReceiptScanner
    GeminiReceiptScanner ..> ExtractedLine : produces
    receipt_service --> ReceiptStorage
    receipt_service --> ReceiptScanner
    receipt_service --> CatalogIndex : builds from Item
    receipt_service ..> ReceiptScanResponse : returns
    ReceiptScanResponse *-- "0..*" ReceiptCandidate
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
        +list~ItemOut~ preferred
        +list~ItemOut~ restricted
        +list~ItemOut~ allergy_items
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

`generate_and_save_recipes` asks a `RecipeGenerator` with provider fallback for up to three `SUGGESTED` recipes, approval deducts stock once and logs `RecipeConsumption`s, `fork_recipe` copies a cooked recipe as a new suggestion, and recipe owners can attach a moderated `RecipeImage` cover photo.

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
        -tuple~str~ models
        +generate(prompt: str, preferences: dict) list~StructuredRecipe~
    }
    class GeminiRecipeGenerator {
        -tuple~str~ models
        +generate(prompt: str, preferences: dict) list~StructuredRecipe~
    }
    class ChainedRecipeGenerator {
        -tuple~RecipeGenerator~ generators
        +generate(prompt: str, preferences: dict) list~StructuredRecipe~
    }
    class prompt_guard {
        &lt;&lt;module&gt;&gt;
        +sanitize_user_prompt(raw: str) str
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
    class RecipeDecisionResponse {
        &lt;&lt;schema&gt;&gt;
        +RecipeRead recipe
        +bool already_processed
        +list~DeductionLine~ deductions
        +list~UUID~ not_chosen_ids
    }
    class recipe_service {
        &lt;&lt;module&gt;&gt;
        +generate_and_save_recipes(user: User, payload: RecipeGenerateRequest, generator: RecipeGenerator) list~RecipeRead~
        +list_recipes(user: User, tags: list~str~, match_all: bool, only_mine: bool, statuses: list~RecipeStatus~, exclude_personal: bool) list~RecipeRead~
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
    recipe_service ..> RecipeDecisionResponse : returns on approve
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
    class ShoppingListCompleteRequest {
        &lt;&lt;schema&gt;&gt;
        +bool sync_to_inventory
        +bool keep_unbought
        +list~ShoppingListCompleteItem~ items
    }
    class shopping_list_service {
        &lt;&lt;module&gt;&gt;
        +resolve_household_id(user: User, household_id: int, allow_none: bool) int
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
    shopping_list_service ..> ShoppingListCompleteRequest : consumes
    shopping_list_service --> InventoryEntry : reads stock, adds purchases
    shopping_list_service --> Recipe : APPROVED history
    shopping_list_service --> inventory_service : household access
```

#### 3.1.10 CMP-10 Social Feed Service

A `MealPost` carries up to four moderated `MealImage`s, one reaction per user and any number of `MealPostComment`s. `list_global_feed` returns other users' posts and `list_friends_feed` only those of accepted friends, FR-48. `PostPublisher` is the subject of an Observer pattern: `publish_meal` notifies it, and `FriendNotificationObserver` leaves a `PostNotification` for each friend of the author.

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
    class MealPostReaction {
        &lt;&lt;model&gt;&gt;
        +int post_id
        +int user_id
        +ReactionType reaction
        +datetime created_at
    }
    class ReactionType {
        &lt;&lt;enumeration&gt;&gt;
        LIKE
        DISLIKE
    }
    class MealPostComment {
        &lt;&lt;model&gt;&gt;
        +int id
        +int post_id
        +int user_id
        +str body
        +datetime created_at
    }
    class PostNotification {
        &lt;&lt;model&gt;&gt;
        +int user_id
        +int post_id
        +datetime created_at
    }
    class MealPostRead {
        &lt;&lt;schema&gt;&gt;
        +int id
        +MealPostAuthor author
        +PostRecipe recipe
        +Optional~str~ description
        +list~str~ image_urls
        +PostReactions reactions
        +int comment_count
        +datetime created_at
    }
    class MealFeedPage {
        &lt;&lt;schema&gt;&gt;
        +list~MealPostRead~ items
        +Optional~int~ next_before_id
    }
    class PostReactions {
        &lt;&lt;schema&gt;&gt;
        +int like_count
        +int dislike_count
        +Optional~ReactionType~ my_reaction
    }
    class CommentPage {
        &lt;&lt;schema&gt;&gt;
        +list~CommentRead~ items
        +Optional~int~ next_before_id
    }
    class UserProfileRead {
        &lt;&lt;schema&gt;&gt;
        +int id
        +str user_name
        +str name
        +str surname
        +bool has_photo
        +int post_count
        +FriendStatus friend_status
        +Optional~int~ friend_request_id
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
        +list_global_feed(viewer: User, limit: int, before_id: int) MealFeedPage
        +list_friends_feed(user: User, limit: int, before_id: int) MealFeedPage
        +list_my_posts(user: User, limit: int, before_id: int) MealFeedPage
        +list_posts_by(viewer: User, author: User, limit: int, before_id: int) MealFeedPage
        +count_posts(user: User) MealPostCount
        +set_reaction(user: User, post_id: int, reaction: ReactionType) PostReactions
        +remove_reaction(user: User, post_id: int) PostReactions
        +get_recipe_photo_or_404(post_id: int) RecipeImage
        +get_image_or_404(post_id: int, image_id: int) MealImage
        +image_url(post_id: int, image_id: int) str
    }
    class comment_service {
        &lt;&lt;module&gt;&gt;
        +list_comments(viewer: User, post_id: int, limit: int, before_id: int) CommentPage
        +add_comment(user: User, post_id: int, body: str) CommentRead
        +delete_comment(user: User, post_id: int, comment_id: int) None
        +counts_by_post(post_ids: list~int~) dict~int, int~
    }
    class user_profile_service {
        &lt;&lt;module&gt;&gt;
        +get_profile(viewer: User, user_id: int) UserProfileRead
        +list_posts(viewer: User, user_id: int, limit: int, before_id: int) MealFeedPage
    }
    class PostPublisher {
        -list~PostObserver~ observers
        +attach(observer: PostObserver) None
        +detach(observer: PostObserver) None
        +notify(post: MealPost) None
    }
    class PostObserver {
        &lt;&lt;interface&gt;&gt;
        +on_post_published(post: MealPost) None
    }
    class FriendNotificationObserver {
        +on_post_published(post: MealPost) None
    }
    class post_notification_service {
        &lt;&lt;module&gt;&gt;
        +count_unseen(user: User) MealPostCount
        +mark_all_seen(user: User) None
    }
    ImageModerator <|.. GeminiImageModerator
    MealPost "1" *-- "0..4" MealImage : ordered by position
    MealPost "0..*" --> "1" User : author
    MealPost "0..*" --> "1" Recipe
    MealPost "1" *-- "0..*" MealPostReaction : one per user
    MealPostReaction --> ReactionType
    MealPost "1" *-- "0..*" MealPostComment
    MealPost "1" *-- "0..*" PostNotification
    PostNotification "0..*" --> "1" User : recipient
    PostObserver <|.. FriendNotificationObserver
    PostPublisher o-- "0..*" PostObserver : observers
    FriendNotificationObserver --> PostNotification : creates
    FriendNotificationObserver ..> friendship_service : friend_ids
    post_notification_service --> PostNotification : counts, deletes
    meal_post_service --> ImageModerator : before persisting
    meal_post_service --> MealPost
    meal_post_service --> MealImage
    meal_post_service ..> MealPostRead : returns
    meal_post_service ..> MealFeedPage : returns
    meal_post_service --> MealPostReaction
    meal_post_service --> PostPublisher : notify after commit
    meal_post_service --> comment_service : comment counts
    meal_post_service ..> friendship_service : friend_ids filter
    MealPostRead *-- PostReactions
    comment_service --> MealPostComment
    comment_service ..> CommentPage : returns
    user_profile_service --> meal_post_service : posts and count
    user_profile_service --> friendship_service : get_friend_status
    user_profile_service ..> UserProfileRead : returns
```

### 3.2 Sequence or Collaboration Diagrams

Each use case is realised with a sequence diagram whose messages are the operations of Section 3.1 and the routes of the API layer. `get_current_user` runs on every request after sign-in and is shown only in UC-02. Only flows that change the message sequence are drawn; the rest are in the notes.

Rules shared by all use cases are not repeated: non-members get 404, Members get 403 on Admin-only operations, invalid input returns 400, and a failed write is rolled back.

#### 3.2.1 Use Case Design Coverage Matrix

| Use case ID | Use case name | Related functional requirement ID(s) | Participating component ID(s) | Diagram reference |
|---|---|---|---|---|
| UC-01 | Install BeeChef PWA | FR-03–FR-05 | CMP-01 | Section 3.2.2 |
| UC-02 | Manage Account Access | FR-06–FR-09 | CMP-01, CMP-02 | Section 3.2.3 |
| UC-03 | Manage a Household | FR-10–FR-14, FR-41–FR-42, FR-50–FR-52 | CMP-01, CMP-03, CMP-04 | Section 3.2.4 |
| UC-04 | Manage Inventory | FR-14–FR-16 | CMP-01, CMP-03, CMP-05 | Section 3.2.5 |
| UC-05 | Manage Appliances | FR-14, FR-17–FR-19 | CMP-01, CMP-03, CMP-05 | Section 3.2.6 |
| UC-06 | Add Receipt Items | FR-14, FR-20–FR-23 | CMP-01, CMP-05, CMP-06 | Section 3.2.7 |
| UC-07 | Set Dietary Preferences | FR-24 | CMP-01, CMP-07 | Section 3.2.8 |
| UC-08 | Get Recipe Suggestions | FR-19, FR-24–FR-27 | CMP-01, CMP-03, CMP-05, CMP-07, CMP-08 | Section 3.2.9 |
| UC-09 | Review Recipe | FR-28–FR-33 | CMP-01, CMP-05, CMP-08 | Section 3.2.10 |
| UC-10 | Manage Shopping List | FR-34–FR-36 | CMP-01, CMP-05, CMP-08, CMP-09 | Section 3.2.11 |
| UC-11 | Publish and Browse Meal Feeds | FR-37–FR-38, FR-48, FR-57–FR-58 | CMP-01, CMP-04, CMP-08, CMP-10 | Section 3.2.12 |
| UC-12 | Manage Favorites | FR-39 | CMP-01, CMP-08 | Section 3.2.13 |
| UC-13 | Manage Personal Recipes | FR-40, FR-58 | CMP-01, CMP-03, CMP-05, CMP-08 | Section 3.2.14 |
| UC-14 | Manage Friendships | FR-43–FR-47 | CMP-01, CMP-04 | Section 3.2.15 |
| UC-15 | Manage Profile and Account | FR-49 | CMP-01, CMP-02 | Section 3.2.16 |
| UC-16 | Interact with Posts | FR-54–FR-56 | CMP-01, CMP-04, CMP-10 | Section 3.2.17 |
| UC-17 | Manage Own Posts | FR-55, FR-58 | CMP-01, CMP-10 | Section 3.2.18 |
| UC-18 | Complete Shopping Trip | FR-53 | CMP-01, CMP-05, CMP-09 | Section 3.2.19 |
| UC-19 | View Recipe History and Cook Again | FR-59 | CMP-01, CMP-05, CMP-08 | Section 3.2.20 |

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
- The Service Worker never caches `/api/*`, so inventory, recipes and feeds are always fetched live; offline use is limited to the shell.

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
        FE-->>U: Open Recipe Generation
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
| **Related functional requirement(s)** | FR-10–FR-14, FR-41–FR-42, FR-50–FR-52 |
| **Actor(s)** | UT-02 — Authenticated User; UT-03 — Household Member; UT-04 — Household Admin |
| **Participating components** | CMP-01 — Frontend App; CMP-03 — Household Service; CMP-04 — Friendship Service |
| **Pre-condition(s)** | The creator and invitee are signed in; updates, invitations, member removal and deletion require Admin permission; sending an invitation requires an accepted friendship with the invitee. |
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

    opt A4 Cancel an invitation
        A->>FE: Cancel a pending invitation
        FE->>API: DELETE /api/v1/households/{id}/invitations/{invitation_id}
        API->>DEP: require_admin(membership)
        API->>IS: cancel_invitation(membership, invitation_id)
        IS->>DB: Lock and DELETE Invitation
        API-->>FE: 204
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

    alt A5 Leave the household
        I->>FE: Confirm leaving
        FE->>API: DELETE /api/v1/households/{id}/members/me
        API->>HS: leave_household(membership)
        HS->>DB: DELETE own HouseholdMember
        API-->>FE: 204
    else A6 Delete the household
        A->>FE: Confirm deletion
        FE->>API: DELETE /api/v1/households/{id}
        API->>DEP: require_admin(membership)
        API->>HS: delete_household(membership)
        HS->>DB: DELETE Household with its dependent rows
        API-->>FE: 204
    end
```

**Main success flow:**  
The creator becomes the household's Admin. Every household request resolves the caller's membership through `get_household_membership`, and Admin-only operations add `require_admin`. `create_invitation` accepts only invitees who are accepted friends and not already members or invited, and `accept_invitation` adds the invitee as a Member in one locked transaction. Every member can list the members, and the Admin can remove one with `remove_member`, which ends that user's access immediately.

**Alternative / exception flows:**  
- **A1 — Existing household.** The Admin opens the household settings and starts at the update request.
- **A2 — Decline invitation.** `decline_invitation` sets the status to `DECLINED`; no membership is created.
- **A3 — Manage existing membership.** The Admin opens an existing household and starts at the member list.
- **A4 — Cancel invitation.** The Admin sees the open invitations through `list_sent_invitations`. `cancel_invitation` locks and deletes a pending one, so it can no longer be accepted.
- **A5 — Leave household.** `leave_household` ends only the caller's membership; the household keeps its data.
- **A6 — Delete household.** `delete_household` removes the household, and database cascades remove its memberships, invitations, inventory and shopping data. Recipes stay with their authors.
- **E1 — Invitation cannot be accepted.** An invitation that was already answered, or an invitee who is already a member, returns 409 without changes; a cancelled invitation returns 404.
- **E2 — Invitee cannot be invited.** Unknown users and non-friends get the same 404, so user IDs cannot be probed. An existing member or an open invitation returns 409.
- **E3 — Admin tries to leave.** `leave_household` returns 409, because a household always keeps its Admin.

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
        M->>FE: Change quantity, unit, availability or location
        FE->>API: PATCH /api/v1/inventory/{entry_id} InventoryEntryUpdate
        API->>INV: resolve_user_household_id(user, household_id)
        API->>INV: update_inventory_entry(entry_id, household_id, payload)
        INV->>DB: UPDATE quantity, unit, is_available, location
        Note over INV,DB: Quantity 0 or less removes the entry
    else A2 Add an ingredient
        M->>FE: Pick or name an item, enter quantity and unit
        opt Item is not in the catalog
            FE->>API: POST /api/v1/items ItemCreate
            API->>INV: create_catalog_item(payload)
        end
        FE->>API: POST /api/v1/inventory InventoryEntryCreate
        API->>INV: resolve_user_household_id(user, household_id)
        API->>INV: create_inventory_entry(household_id, payload)
        INV->>DB: Check duplicate item, INSERT InventoryEntry
    else A3 Remove an ingredient
        M->>FE: Remove an item
        FE->>API: DELETE /api/v1/inventory/{entry_id}
        API->>INV: resolve_user_household_id(user, household_id)
        API->>INV: delete_inventory_entry(entry_id, household_id)
        INV->>DB: DELETE InventoryEntry
    end
    API-->>FE: Result
    FE-->>M: Updated inventory
```

**Main success flow:**  
`resolve_user_household_id` checks membership before every operation. `update_inventory_entry` saves the new quantity, unit and storage location; an item without a quantity is tracked only as available or not; a quantity of zero removes the ingredient.

**Alternative / exception flows:**  
- **A1 — Inventory is empty.** The list is empty and the page shows the empty state.
- **A2 — Manual addition.** The member chooses an item from the shared catalog through `GET /api/v1/items`, or names a new one, which `create_catalog_item` adds to the catalog first. `create_inventory_entry` rejects an item that is already in the inventory with 409, and a zero quantity with 400. If no unit is given, the item's default unit is used.
- **A3 — Remove an item.** `delete_inventory_entry` removes the entry; setting its quantity to zero has the same effect.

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
        M->>FE: Pick or name an appliance
        FE->>API: POST /api/v1/inventory InventoryEntryCreate
        API->>INV: create_inventory_entry(household_id, payload)
        INV->>DB: INSERT InventoryEntry without quantity
    else A3 Remove an appliance
        M->>FE: Remove an appliance
        FE->>API: DELETE /api/v1/inventory/{entry_id}
        API->>INV: delete_inventory_entry(entry_id, household_id)
        INV->>DB: DELETE InventoryEntry
    end
    API-->>FE: Result
    FE-->>M: Updated appliance list

    Note over RS,DB: Later recipe requests read available APPLIANCE entries, FR-19
    RS->>DB: Load available appliances for kitchen context
```

**Main success flow:**  
Appliances are `APPLIANCE` catalog items in the same inventory table, so this use case reuses the inventory routes with an `item_type` filter and never stores quantities. Recipe generation reads the current entries on every request, so saved changes take effect immediately, FR-19.

**Alternative / exception flows:**  
- **A1 — No appliances are listed.** The page shows the empty state.
- **A2 — Manual addition.** The member picks an appliance from the catalog or creates a missing one through `POST /api/v1/items`; duplicates return 409.
- **A3 — Remove an appliance.** `delete_inventory_entry` removes the entry, and later recipe requests no longer include it.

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
| **Post-condition(s)** | Only confirmed candidates are added to inventory, and the temporary receipt photo is deleted. |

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
        RS->>DB: Create new catalog items, create or update InventoryEntry, one COMMIT
        RS->>ST: delete(household_id, receipt_id)
        API-->>FE: ReceiptConfirmResponse
    end
    FE-->>M: Result and updated inventory
```

**Main success flow:**  
Upload, scan and confirm are separate requests, and the photo waits in private storage between them. Scanning writes nothing; confirming adds only the selected items, including new catalog items the member named, merged into existing stock with unit conversion, in one transaction, and then deletes the photo.

**Alternative / exception flows:**  
- **A1 — Discard candidates.** Unselected candidates are simply not sent in the confirm request. Cancelling the whole flow calls `DELETE /api/v1/receipts/{receipt_id}`, which deletes the photo.
- **A2 — No candidates confirmed.** An empty confirm deletes the photo and leaves inventory unchanged.
- **E1 — Invalid image.** Wrong type or a file over 10 MB is rejected at upload. A photo that is not a receipt is rejected at scan and deleted.
- **E2 — Scanning fails.** Gemini errors and quota limits return 502. The photo is kept so the member can retry the scan without uploading again.
- A failed confirmation keeps the photo so the member can fix the problem and confirm again. An item whose unit cannot be converted returns 409 and nothing is added. Abandoned photos expire after 60 minutes and are purged by `purge_expired`.

#### 3.2.8 UC-07 — Set Dietary Preferences

| Field | Description |
|---|---|
| **Use case ID** | UC-07 |
| **Use case name** | Set Dietary Preferences |
| **Related Project Plan task(s)** | T-10 / WBS-10.1, WBS-10.3 |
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

    M->>FE: Optionally choose members, filters and a written wish
    FE->>API: POST /api/recipes/generate RecipeGenerateRequest
    Note over API: Rate limit, prompt_guard sanitizes the wish
    API->>RS: generate_and_save_recipes(user, payload, generator)
    RS->>DB: Preferences, allergies and diets of selected members
    RS->>INV: resolve_user_household_id(user, household_id)
    RS->>DB: Ingredients, appliances, recent titles
    RS->>GEN: generate(prompt, preferences=context)
    GEN->>GROQ: Kitchen context, strict JSON schema
    alt Groq answers
        GROQ-->>GEN: Suggestions JSON
    else A2 Groq fails or quota exceeded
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
The request carries the selected members, diet and meal-type filters, servings, a time limit and an optional free-text wish, which `prompt_guard` cleans before it reaches the AI. The kitchen context combines the members' preferences, allergies and diets, household ingredients and appliances, and recently suggested titles. `ChainedRecipeGenerator` tries Groq first and falls back to Gemini. The answer is validated against the `StructuredRecipe` schema and screened again for allergies, restrictions, missing items and repeats, with one top-up request if fewer than three suggestions survive. Results replace the user's earlier undecided batch.

**Alternative / exception flows:**  
- **A1 — No suggestions.** If nothing passes the rules, the service returns 422 with a hint such as using fewer filters. Inventory is unchanged.
- **A2 — Primary service is unavailable.** `ChainedRecipeGenerator` sends the same request to the backup provider.
- **A3 — Regenerate.** A new request replaces the user's undecided suggestions in the household and tells the AI to avoid recently suggested titles.
- **A4 — Leave the page.** `RecipeGenerationContext` keeps the request running while the user opens other pages and shows a notice when it finishes.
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

    M->>FE: Open suggestions in progress
    FE->>API: GET /api/recipes?only_mine&status=suggested
    API->>RS: list_recipes(user, only_mine, statuses)
    RS->>DB: SELECT undecided Recipe rows
    API-->>FE: list RecipeRead
    M->>FE: Open a suggestion
    FE-->>M: Ingredients, steps, missing items

    opt A1 Edit the suggestion
        M->>FE: Change or remove ingredients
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
                RS-->>API: 409 or 500 nothing deducted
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
`approve_recipe` locks the recipe row so parallel approvals cannot both deduct, converts each ingredient into the stock unit, deducts up to the available stock, removes used-up items, records each deduction as a `RecipeConsumption`, marks the recipe `APPROVED` and deletes the rest of the batch, all in one transaction. The response lists the applied deductions, and approved recipes form the cooking history used by UC-10 and UC-19.

**Alternative / exception flows:**  
- **A1 — Edit the suggestion.** `update_recipe` lets the user who requested the suggestion change its ingredients while the recipe is still `SUGGESTED`; afterwards it returns 409.
- **A2 — Reject.** `reject_recipe` records `REJECTED` and never touches inventory. A recipe that is already approved cannot be rejected, and a rejected one cannot be approved later.
- **A3 — Repeated approval.** A second approval finds the recipe already `APPROVED` and returns the recorded deductions with `already_processed`, so nothing is deducted twice, FR-32.
- **E1 — Deduction fails.** Units that cannot be converted return 409 with the ingredient to correct, and a database error returns 500. Any error rolls back the whole transaction, so no partial deduction persists, FR-33.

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

    alt Mark bought
        FE->>API: PATCH /api/v1/shopping-list/entries/{entry_id}
        API->>SH: update_shopping_list_entry(household_id, entry_id, payload)
    else A3 Add an item
        opt Item is not in the catalog
            FE->>API: POST /api/v1/items ItemCreate
        end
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
```

**Main success flow:**  
Each household has at most one active list, which stays saved across sessions. Every change runs under a household lock and is committed at once, so concurrent edits by members do not corrupt the list.

**Alternative / exception flows:**  
- **A1 — Remove an entry.** The entry is deleted. If it was the last one, the list is deleted in the same transaction, FR-36.
- **A2 — Generate or regenerate.** `generate_shopping_list` collects the ingredients of the household's approved recipes and the ingredients currently in stock, and keeps those that meet the low-stock condition: missing or unavailable, below 300 g or 500 ml, or at most one piece or pack. The household's history is used instead of one member's, so all members share the same list. It merges them into the saved list: entries added by hand, marked `is_manual`, and bought entries stay, generated entries that are no longer low are removed and new low-stock items are added. This runs in one transaction, FR-34 and FR-35.
- **A3 — Add or mark bought.** A new entry is added for a catalog item, which is created first if it is missing, or `is_bought` is toggled.
- **A4 — Clear the list.** After confirmation, the list and all its entries are deleted.
- Managing the list never changes stock; bought items reach the inventory only when the trip is completed, UC-18.

#### 3.2.12 UC-11 — Publish and Browse Meal Feeds

| Field | Description |
|---|---|
| **Use case ID** | UC-11 |
| **Use case name** | Publish and Browse Meal Feeds |
| **Related Project Plan task(s)** | T-16 / WBS-16.1, WBS-16.2, WBS-16.3 |
| **Related functional requirement(s)** | FR-37–FR-38, FR-48, FR-57–FR-58 |
| **Actor(s)** | UT-02 — Authenticated User; UT-07 — Photo Moderation API |
| **Participating components** | CMP-01 — Frontend App; CMP-04 — Friendship Service; CMP-08 — Recipe Service; CMP-10 — Social Feed Service |
| **Pre-condition(s)** | The actors are signed in; publishing requires a recipe the author owns. |
| **Post-condition(s)** | The meal is globally published; the selected feed displays only qualifying meals. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor A as Author
    actor U as Authenticated User
    participant FE as Frontend App
    participant API as PostRouter
    participant MP as meal_post_service
    participant PUB as PostPublisher
    participant OBS as FriendNotificationObserver
    participant MOD as ImageModerator
    participant GEM as Gemini API
    participant DB as PostgreSQL

    A->>FE: Pick own recipe, caption and up to 4 photos
    FE->>API: POST /api/v1/posts multipart
    API->>MP: publish_meal(author, recipe_id, description, photos, moderator)
    MP->>DB: Load Recipe, verify ownership
    MP->>MP: Check photo count, type and size
    loop Each photo, checked in parallel
        MP->>MOD: is_safe(image_bytes, mime_type)
        MOD->>GEM: Photo with strict safety settings
        GEM-->>MOD: Verdict
    end
    alt E1 Unsafe photo or check failed
        API-->>FE: Error, nothing saved
    else All photos safe
        MP->>DB: INSERT MealPost and MealImage, one COMMIT
        MP->>PUB: notify(post)
        PUB->>OBS: on_post_published(post)
        OBS->>DB: INSERT PostNotification for each accepted friend
        API-->>FE: 201 MealPostRead
        FE-->>A: Published to Global Feed
    end

    U->>FE: Open Social
    FE->>API: GET /api/v1/posts/friends/unseen-count
    API->>DB: count_unseen(user)
    API-->>FE: New-post count
    U->>FE: Select Global or Friends Feed
    alt Global Feed
        FE->>API: GET /api/v1/posts?limit&before_id
        API->>MP: list_global_feed(viewer, limit, before_id)
        MP->>DB: Other users' posts newest first
    else A3 Friends Feed
        FE->>API: GET /api/v1/posts/friends?limit&before_id
        API->>MP: list_friends_feed(user, limit, before_id)
        MP->>DB: Posts whose author is an accepted friend
        FE->>API: POST /api/v1/posts/friends/seen
        API->>DB: mark_all_seen(user)
    end
    API-->>FE: MealFeedPage
    FE->>API: GET /api/v1/posts/{post_id}/images/{image_id}
    API-->>FE: Image bytes
    FE-->>U: Feed, or empty-feed state
```

**Main success flow:**  
Publishing requires a recipe the author owns, FR-37; household membership is not needed. The author can crop, zoom and rotate the photos before uploading. Up to four photos are checked for type and size, and each must pass the `ImageModerator`, which asks Gemini with strict safety settings, before the post and its photos are saved in one transaction. `PostPublisher` then tells its observers about the saved post, and `FriendNotificationObserver` stores one notification per accepted friend; opening the Friends Feed deletes them and clears the count, FR-57. Both feeds return other users' posts newest first with keyset paging, and photos are served by a separate authenticated route because an image tag cannot send the JWT.

**Alternative / exception flows:**  
- **A1 — Browse without publishing.** The user opens the feed directly.
- **A2 — No meals.** An empty page is shown as the empty-feed state.
- **A3 — Switch feed.** `list_friends_feed` applies the same paging but only includes authors who have an accepted friendship with the user. The filter runs in the backend, so removed or pending friends never appear, FR-48.
- **E1 — Photo is unsuitable or cannot be checked.** An unsuitable photo is rejected with 422, and if moderation cannot run the post is refused with 503. In both cases nothing is stored.
- A failing observer is logged and rolled back on its own, so the post stays published.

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
- Recipes the user cannot access return 404. Deleting a recipe also removes its favorites.

#### 3.2.14 UC-13 — Manage Personal Recipes

| Field | Description |
|---|---|
| **Use case ID** | UC-13 |
| **Use case name** | Manage Personal Recipes |
| **Related Project Plan task(s)** | T-18 / WBS-18.1, WBS-18.2 |
| **Related functional requirement(s)** | FR-40, FR-58 |
| **Actor(s)** | UT-02 — Authenticated User; UT-07 — Photo Moderation API |
| **Participating components** | CMP-01 — Frontend App; CMP-03 — Household Service; CMP-05 — Inventory Service; CMP-08 — Recipe Service |
| **Pre-condition(s)** | The actor is signed in; editing and removal require ownership, and sharing requires membership in the selected household. |
| **Post-condition(s)** | Personal recipes reflect successful changes. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor U as Authenticated User
    participant FE as Frontend App
    participant API as RecipeRouter
    participant RS as recipe_service
    participant INV as inventory_service
    participant MOD as ImageModerator
    participant DB as PostgreSQL

    U->>FE: Open My recipes
    FE->>API: GET /api/recipes/personal?household_id
    API->>RS: list_personal_recipes(user, household_id)
    RS->>INV: resolve_user_household_id(user, household_id)
    RS->>DB: Own recipes and recipes shared with the household
    API-->>FE: list RecipeRead
    FE-->>U: Saved recipes and Create option

    alt Create
        U->>FE: Fill in and submit recipe form
        FE->>API: POST /api/recipes/personal RecipeCreate
        API->>RS: create_personal_recipe(user, payload)
        opt Shared with a household
            RS->>INV: resolve_user_household_id(user, household_id)
        end
        RS->>DB: Validate ingredient items in catalog
        RS->>DB: INSERT Recipe is_personal
        API-->>FE: 201 RecipeRead
    else A1 View
        U->>FE: Open a recipe
        FE-->>U: Details from the loaded list
    else A2 Edit
        FE->>API: PATCH /api/recipes/{recipe_id} RecipeUpdate
        API->>RS: update_recipe(recipe_id, user, payload)
        RS->>DB: Owner check, UPDATE Recipe
        API-->>FE: RecipeRead
    else A3 Remove
        FE->>API: DELETE /api/recipes/{recipe_id}
        API->>RS: delete_recipe(recipe_id, user)
        RS->>DB: Owner check, DELETE Recipe with its favorites and posts
        API-->>FE: 204
    else A4 Set cover photo
        FE->>API: PUT /api/recipes/{recipe_id}/photo multipart
        API->>RS: set_recipe_photo(recipe_id, user, photo, moderator)
        RS->>DB: Owner check
        RS->>MOD: is_safe(image_bytes, mime_type)
        RS->>DB: INSERT or UPDATE RecipeImage
        API-->>FE: RecipeRead
    end
    FE-->>U: Updated recipe list
```

**Main success flow:**  
Personal recipes are `Recipe` rows marked `is_personal`. They belong to the user and need no household; sharing one with a household is optional and requires membership. Every linked ingredient must be a catalog item, and the list shows the user's own recipes plus those shared with the active household.

**Alternative / exception flows:**  
- **A1 — View.** The list already contains the full recipes, so opening one sends no further request.
- **A2 — Edit.** `update_recipe` allows changes only by the owner; other users get 403.
- **A3 — Remove.** `delete_recipe` removes the recipe after the same owner check; its favorites and shared posts are deleted with it.
- **A4 — Cover photo.** The owner can upload one cover photo. `set_recipe_photo` validates it, checks it with the `ImageModerator` and stores or replaces the `RecipeImage`; `delete_recipe_photo` removes it. Anyone who can view the recipe can load the photo. An unsuitable photo returns 422 and a failed check 503, and the previous photo stays.

#### 3.2.15 UC-14 — Manage Friendships

| Field | Description |
|---|---|
| **Use case ID** | UC-14 |
| **Use case name** | Manage Friendships |
| **Related Project Plan task(s)** | T-28 / WBS-23.1, WBS-23.2 |
| **Related functional requirement(s)** | FR-43–FR-47 |
| **Actor(s)** | UT-02 — Authenticated User, acting as sender or recipient |
| **Participating components** | CMP-01 — Frontend App; CMP-04 — Friendship Service |
| **Pre-condition(s)** | Both users are registered and signed in; only the recipient may respond to a pending request and only its sender may cancel it; only friendship participants may remove it. |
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
- **E2 — Unauthorized action.** Responses by anyone other than the recipient, cancellations by anyone other than the sender, or removals by users outside the friendship, return 404 without changing data.
- **E3 — Request no longer pending.** Accepting or rejecting a closed request returns 409 and no duplicate friendship is created.

#### 3.2.16 UC-15 — Manage Profile and Account

| Field | Description |
|---|---|
| **Use case ID** | UC-15 |
| **Use case name** | Manage Profile and Account |
| **Related Project Plan task(s)** | T-04 / WBS-4.3 |
| **Related functional requirement(s)** | FR-49 |
| **Actor(s)** | UT-02 — Authenticated User |
| **Participating components** | CMP-01 — Frontend App; CMP-02 — Auth Service |
| **Pre-condition(s)** | The actor is signed in. |
| **Post-condition(s)** | Successful profile and account changes are saved. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor U as Authenticated User
    participant FE as Frontend App
    participant API as UserPPRouter
    participant AUTH as AuthRouter
    participant PP as user_pp_service
    participant SEC as security
    participant DB as PostgreSQL

    U->>FE: Open profile
    FE->>API: GET /api/v1/user-pp
    API->>PP: get_photo_or_404(user_id)
    API-->>FE: Image bytes, or 404 without a photo
    Note over FE: Loads friend, share and household counts in parallel
    FE-->>U: Profile photo and counts

    U->>FE: Choose a profile photo
    FE->>API: POST /api/v1/user-pp multipart
    API->>PP: add_photo(user, photo)
    alt E1 Unsupported or oversized photo
        PP-->>API: 400 or 413
        API-->>FE: Error, previous photo kept
    else Valid photo
        PP->>DB: INSERT or UPDATE UserPP
        API-->>FE: 201 UserPPRead
        FE-->>U: Updated profile
    end

    alt A1 Change the username
        U->>FE: Submit a new username
        FE->>AUTH: POST /api/v1/auth/change-username UsernameChange
        AUTH->>DB: Check user_name, UPDATE User
        AUTH-->>FE: UserRead
    else A2 Change the password
        U->>FE: Submit current and new password
        FE->>AUTH: POST /api/v1/auth/change-password PasswordChange
        AUTH->>SEC: verify_password(current_password, hashed)
        AUTH->>SEC: hash_password(new_password)
        AUTH->>DB: UPDATE User
        AUTH-->>FE: 204
    end
    FE-->>U: Confirmation
```

**Main success flow:**  
The profile page loads the photo and the counts with separate requests, so one failure does not hide the rest. `add_photo` checks the type and size and creates or replaces the single `UserPP` row of the user. Other pages load a photo through `GET /api/v1/user-pp/{user_id}`.

**Alternative / exception flows:**  
- **A1 — Change the username.** `change_username` saves the new name after checking that nobody else uses it.
- **A2 — Change the password.** `change_password` verifies the current password before storing the new hash.
- **E1 — Unsupported or oversized photo.** Only JPEG, PNG and WebP under 10 MB are accepted; the previous photo is kept.
- **E2 — Username is invalid or already in use.** The request returns 400 and the previous username is kept. The unique index also rejects two users who choose the same name at the same moment.
- **E3 — Current password is incorrect or unchanged.** The request returns 400 and the previous password is kept.
- Repeated username and password changes are throttled by `user_rate_limit` and return 429.

#### 3.2.17 UC-16 — Interact with Posts

| Field | Description |
|---|---|
| **Use case ID** | UC-16 |
| **Use case name** | Interact with Posts |
| **Related Project Plan task(s)** | T-16 / WBS-16.3 |
| **Related functional requirement(s)** | FR-54–FR-56 |
| **Actor(s)** | UT-02 — Authenticated User |
| **Participating components** | CMP-01 — Frontend App; CMP-04 — Friendship Service; CMP-10 — Social Feed Service |
| **Pre-condition(s)** | The actor is signed in and a feed, profile, or post list displays at least one post. |
| **Post-condition(s)** | The post displays the current reactions and comments; each user has at most one reaction per post. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor U as Authenticated User
    participant FE as Frontend App
    participant API as PostRouter
    participant UR as UserRouter
    participant MP as meal_post_service
    participant CS as comment_service
    participant UP as user_profile_service
    participant FSV as friendship_service
    participant DB as PostgreSQL

    U->>FE: Like or dislike a post
    FE-->>U: Show the new counts at once
    alt New or changed reaction
        FE->>API: PUT /api/v1/posts/{post_id}/reaction ReactionUpdate
        API->>MP: set_reaction(user, post_id, reaction)
        MP->>DB: INSERT MealPostReaction ON CONFLICT DO UPDATE
    else A1 Same reaction selected again
        FE->>API: DELETE /api/v1/posts/{post_id}/reaction
        API->>MP: remove_reaction(user, post_id)
        MP->>DB: DELETE MealPostReaction
    end
    API-->>FE: PostReactions

    U->>FE: Open comments
    FE->>API: GET /api/v1/posts/{post_id}/comments?limit&before_id
    API->>CS: list_comments(viewer, post_id, limit, before_id)
    CS->>DB: Comments newest first
    API-->>FE: CommentPage
    U->>FE: Write and send a comment
    FE->>API: POST /api/v1/posts/{post_id}/comments CommentCreate
    API->>CS: add_comment(user, post_id, body)
    CS->>DB: INSERT MealPostComment
    API-->>FE: 201 CommentRead
    FE-->>U: Comment and updated count

    opt A2 Delete a comment
        FE->>API: DELETE /api/v1/posts/{post_id}/comments/{comment_id}
        API->>CS: delete_comment(user, post_id, comment_id)
        CS->>DB: Check comment or post author, DELETE MealPostComment
        API-->>FE: 204
    end

    opt A3 View a profile
        U->>FE: Open an author
        FE->>UR: GET /api/v1/users/{user_id}
        UR->>UP: get_profile(viewer, user_id)
        UP->>FSV: get_friend_status(viewer, user_id)
        UR-->>FE: UserProfileRead
        FE->>UR: GET /api/v1/users/{user_id}/posts
        UR->>UP: list_posts(viewer, user_id, limit, before_id)
        UR-->>FE: MealFeedPage
        FE-->>U: Name, posts and friendship actions
    end
```

**Main success flow:**  
The frontend shows a reaction immediately and then replaces the counts with the server's answer; if saving fails, the old counts return. `set_reaction` is a single upsert on the composite key of post and user, so double clicks or two open tabs never leave two reactions. Comments are 1–300 characters long and paged like the feeds.

**Alternative / exception flows:**  
- **A1 — Remove a reaction.** Selecting the current reaction again calls `remove_reaction`; doing it twice is harmless.
- **A2 — Delete a comment.** A comment can be deleted by its author or by the author of the post. `CommentRead` carries `can_delete`, so the option is shown only where it is allowed.
- **A3 — View a profile.** `UserProfileRead` contains only the name, photo flag, post count and friendship status, never the email, diets, allergies or households. The friendship actions use the operations of UC-14.
- **A4 — No comments exist.** The comment sheet shows its empty state.
- **E1 — Post no longer exists.** Reactions and comments return 404 and nothing is saved, also when the post is deleted at the same moment.
- **E2 — Unauthorized deletion.** Deleting another user's comment under another user's post returns 403.

#### 3.2.18 UC-17 — Manage Own Posts

| Field | Description |
|---|---|
| **Use case ID** | UC-17 |
| **Use case name** | Manage Own Posts |
| **Related Project Plan task(s)** | T-16 / WBS-16.3 |
| **Related functional requirement(s)** | FR-55, FR-58 |
| **Actor(s)** | UT-02 — Authenticated User; UT-07 — Photo Moderation API |
| **Participating components** | CMP-01 — Frontend App; CMP-10 — Social Feed Service |
| **Pre-condition(s)** | The actor is signed in; editing and deletion require ownership of the post. |
| **Post-condition(s)** | The post reflects the saved changes or is removed from all feeds. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor U as Author
    participant FE as Frontend App
    participant API as PostRouter
    participant MP as meal_post_service
    participant MOD as ImageModerator
    participant DB as PostgreSQL

    U->>FE: Open Shares on the profile
    FE->>API: GET /api/v1/posts/mine?limit&before_id
    API->>MP: list_my_posts(user, limit, before_id)
    MP->>DB: Own posts newest first
    API-->>FE: MealFeedPage
    FE-->>U: Own posts, or empty state

    alt Edit a post
        U->>FE: Change caption, remove or add photos
        FE->>API: PATCH /api/v1/posts/{post_id} multipart
        API->>MP: update_meal_post(user, post_id, description, remove_image_ids, new_photos, moderator)
        MP->>DB: Load MealPost, check author and photo count
        loop Each new photo
            MP->>MOD: is_safe(image_bytes, mime_type)
        end
        alt E1 Unsafe photo or check failed
            API-->>FE: 422 or 503, post unchanged
        else All new photos safe
            MP->>DB: UPDATE MealPost, DELETE and INSERT MealImage, one COMMIT
            API-->>FE: MealPostRead
        end
    else A1 Delete a post
        U->>FE: Confirm deletion
        FE->>API: DELETE /api/v1/posts/{post_id}
        API->>MP: delete_meal_post(user, post_id)
        MP->>DB: Check author, DELETE MealPost with its dependent rows
        API-->>FE: 204
    end
    FE-->>U: Updated list
```

**Main success flow:**  
The author's own posts are left out of both feeds and are listed only by `list_my_posts`. `update_meal_post` checks ownership, the photo IDs and the total photo count before moderation, then changes the caption and photos in one transaction. Only new photos are moderated.

**Alternative / exception flows:**  
- **A1 — Delete a post.** Database cascades remove the photos, reactions, comments and notifications of the post; the shared recipe is unchanged.
- **A2 — No posts exist.** The page shows the empty state with the option to share a meal.
- **E1 — Photo is unsuitable or cannot be checked.** The update returns 422 or 503 and the previous post is kept.
- **E2 — Photo limit is exceeded.** More than four photos in total return 400 and the previous post is kept.
- **E3 — Unauthorized action.** Users other than the author get 403.

#### 3.2.19 UC-18 — Complete Shopping Trip

| Field | Description |
|---|---|
| **Use case ID** | UC-18 |
| **Use case name** | Complete Shopping Trip |
| **Related Project Plan task(s)** | T-15 / WBS-15.1 |
| **Related functional requirement(s)** | FR-53 |
| **Actor(s)** | UT-03 — Household Member |
| **Participating components** | CMP-01 — Frontend App; CMP-05 — Inventory Service; CMP-09 — Shopping List Service |
| **Pre-condition(s)** | The signed-in actor belongs to the household, and its shopping list has at least one entry marked as bought. |
| **Post-condition(s)** | The trip is stored in the household history, and inventory and the list are updated together. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as ShoppingRouter
    participant SH as shopping_list_service
    participant DB as PostgreSQL

    M->>FE: Finish shopping
    FE-->>M: Bought items with quantity, unit and location
    M->>FE: Select items, correct details, confirm
    FE->>API: POST /api/v1/shopping-list/complete ShoppingListCompleteRequest
    API->>SH: resolve_household_id(user, household_id)
    API->>SH: complete_shopping_list(household_id, user, payload)
    SH->>DB: Lock household, load bought entries
    SH->>DB: INSERT ShoppingTrip
    loop Each bought entry
        opt Added to inventory
            SH->>DB: Create or update InventoryEntry
        end
        SH->>DB: INSERT ShoppingTripItem
    end
    alt E1 Unit missing or incompatible
        SH->>DB: ROLLBACK
        API-->>FE: 400 or 409, nothing changed
    else Success
        SH->>DB: Delete bought entries or the whole list, COMMIT
        API-->>FE: ShoppingListCompleteResponse
        FE-->>M: Trip saved, remaining list
    end

    opt Shopping history
        FE->>API: GET /api/v1/shopping-list/history
        API->>SH: list_shopping_history(household_id, limit)
        API-->>FE: list ShoppingTripRead
        alt A3 Reuse a past trip
            FE->>API: POST /api/v1/shopping-list/history/{trip_id}/readd
            API->>SH: readd_shopping_trip(household_id, trip_id)
            API-->>FE: ShoppingListRead
        else A4 Delete a past trip
            FE->>API: DELETE /api/v1/shopping-list/history/{trip_id}
            API->>SH: delete_shopping_trip(household_id, trip_id)
            API-->>FE: 204
        end
    end
```

**Main success flow:**  
`complete_shopping_list` archives the bought entries as a `ShoppingTrip`, adds the selected ones to inventory with unit conversion, and deletes the bought entries, all in one transaction under the household lock, NFR-04. Items without a quantity are marked as available. The trip keeps the item names, so the history stays readable even if a catalog item is removed.

**Alternative / exception flows:**  
- **A1 — Do not update inventory.** With `sync_to_inventory` turned off, the trip is recorded and stock stays unchanged; single items can also be left out.
- **A2 — Do not keep unbought items.** With `keep_unbought` turned off, the whole list is deleted. It is also deleted when nothing unbought remains.
- **A3 — Reuse a past trip.** `readd_shopping_trip` adds the items of the trip to the active list, creates the list if there is none, and skips items already on it.
- **A4 — Delete a past trip.** `delete_shopping_trip` removes the trip from the history and leaves inventory unchanged.
- **E1 — Units are missing or incompatible.** The request returns 400 or 409 with the item to correct, and the trip, inventory and list are rolled back.
- A list without bought entries cannot be completed and returns 400.

#### 3.2.20 UC-19 — View Recipe History and Cook Again

| Field | Description |
|---|---|
| **Use case ID** | UC-19 |
| **Use case name** | View Recipe History and Cook Again |
| **Related Project Plan task(s)** | T-12 / WBS-12.1 |
| **Related functional requirement(s)** | FR-59 |
| **Actor(s)** | UT-03 — Household Member |
| **Participating components** | CMP-01 — Frontend App; CMP-05 — Inventory Service; CMP-08 — Recipe Service |
| **Pre-condition(s)** | The actor is signed in; cooking again requires a household and a previously approved recipe. |
| **Post-condition(s)** | The history is displayed; a recipe cooked again is available as a new suggestion. |

**Sequence diagram:**

```mermaid
sequenceDiagram
    actor M as Household Member
    participant FE as Frontend App
    participant API as RecipeRouter
    participant RS as recipe_service
    participant INV as inventory_service
    participant DB as PostgreSQL

    M->>FE: Open Recipe history
    FE->>API: GET /api/recipes?only_mine&status=approved&tags
    API->>RS: list_recipes(user, tags, match_all, only_mine, statuses)
    RS->>DB: APPROVED recipes, most recently cooked first
    API-->>FE: list RecipeRead
    FE-->>M: Recipe history, or empty state

    alt Cook again
        M->>FE: Choose Cook again
        FE->>API: POST /api/recipes/{recipe_id}/fork
        API->>RS: fork_recipe(recipe_id, user)
        RS->>INV: resolve_user_household_id(user)
        RS->>DB: INSERT copied Recipe SUGGESTED
        API-->>FE: 201 RecipeRead
        FE-->>M: Copy is waiting in In progress
        Note over M,RS: Review and approval continue in UC-09
    else A2 Remove a history entry
        M->>FE: Remove a recipe
        FE->>API: DELETE /api/recipes/{recipe_id}
        API->>RS: delete_recipe(recipe_id, user)
        RS->>DB: Owner check, DELETE Recipe with its dependent rows
        API-->>FE: 204
    end
```

**Main success flow:**  
The history is the list of the user's `APPROVED` recipes, ordered by decision time. `fork_recipe` copies the ingredients, steps, tags and appliances into a new `SUGGESTED` recipe linked to the user's first household. The original stays in the history, and stock changes only when the copy is approved.

**Alternative / exception flows:**  
- **A1 — Filter the history.** The selected tags are sent with the list request; `match_all` decides whether a recipe needs all of them or any of them.
- **A2 — Remove a history entry.** `delete_recipe` removes the recipe with its favorites and shared posts and leaves inventory unchanged.
- **A3 — History is empty.** The page shows the empty state.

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
| 1.0 | Manage Accounts | Account and preference data; account and preference records | Account results and errors; account and preference updates | D1 | FR-06–FR-09, FR-24, FR-49 / UC-02, UC-07, UC-15 |
| 2.0 | Manage Households and Stock | Household and stock changes; memberships and invitations; catalog and stock; accepted friendships | Household results, inventory and errors; access updates; stock updates | D2, D3, D5 | FR-10–FR-18, FR-41–FR-42, FR-50–FR-52 / UC-03–UC-05 |
| 3.0 | Process Receipt | Receipt image and confirmation; memberships; catalog and stock; extracted items and service errors | Receipt candidates, stock result and errors; receipt image and catalog listing; confirmed stock updates | D2, D3 | FR-20–FR-23 / UC-06 |
| 4.0 | Manage Recipes | Recipe request, decision and favorites; memberships; dietary preferences; ingredients and appliances; recipes, history and favorites; recipe suggestions, moderation verdicts and service errors | Recipes, history and errors; recipe context and uploaded cover photos for moderation; approved stock deductions; saved recipes, decisions and favorites | D1, D2, D3, D4 | FR-19, FR-25–FR-33, FR-39–FR-40, FR-58–FR-59 / UC-08, UC-09, UC-12, UC-13, UC-19 |
| 5.0 | Manage Social Features | Posts, images, reactions, comments and friendship requests; user profiles; shared recipes; social records; moderation verdicts and errors | Feeds, profiles, new-post counts, friend lists and action results; meal photos; social updates | D1, D4, D5 | FR-37–FR-38, FR-43–FR-48, FR-54–FR-58 / UC-11, UC-14, UC-16, UC-17 |
| 6.0 | Manage Shopping List | Shopping-list request, changes and completed trips; memberships; current ingredient stock; cooking history; saved household list, entries and trips | Shopping list, trips and errors; purchased stock updates; list and trip creation, updates and deletions | D2, D3, D4, D6 | FR-34–FR-36, FR-53 / UC-10, UC-18 |

**Diagram notes:**  
- **Data stores.** D1 holds users, profile photos, dietary preferences and diets, D2 households, memberships and invitations, D3 the item catalog and household inventory including appliances, D4 recipes, cover photos, cooking history and favorites, D5 friend requests, meal posts and their images, reactions, comments and notifications, and D6 the saved household shopping lists and completed shopping trips. All six are tables in the PostgreSQL database of Section 2.1. Store and entity symbols that appear more than once denote the same store or entity.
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
| Level 0, Level 1 process 5.0 | Added meal photo flow to the AI Service and moderation verdict flow back | Every post photo is checked by Gemini before it is stored | FR-37, FR-58 / UC-11, UC-17 / CMP-10 |
| Level 1 process 5.0 | Added reads of user profiles from D1 and shared recipes from D4 | User search and feed authors come from user records; every post is linked to a recipe | FR-37–FR-38, FR-43 / UC-11, UC-14 / CMP-04, CMP-10 |
| Level 0, Level 1 process 3.0, Level 2 process 3.2 | Receipt flow to the AI Service now carries the catalog listing; 3.2 reads the catalog from D3 | The AI links receipt lines directly to catalog IDs | FR-21 / UC-06 / CMP-06 |
| Level 2 process 3.0 | Added local store T1 Temporary Receipt Images with flows from 3.1, to 3.2 and from 3.4 | Upload, scan and confirm are separate requests, so the photo is kept privately between them and deleted when the flow ends | FR-20–FR-23 / UC-06 / CMP-06 |
| Level 0, Level 1 process 4.0 | Added flow of user-uploaded cover photos to the AI Service for moderation and verdicts back | Cover photos uploaded by recipe owners are checked by Gemini before they are stored | FR-40, FR-58 / UC-13 / CMP-08 |
| Level 1 process 6.0 | Added purchased stock updates to D3; D6 renamed Shopping Lists and Trips and now also holds completed trips | Completing a shopping trip archives it and adds the bought items to inventory | FR-53 / UC-18 / CMP-09 |
| Level 1 process 5.0 | The drawn flow of current memberships from D2 is no longer used | Publishing requires an own recipe, not household membership | FR-37 / UC-11 / CMP-10 |
| Level 1 process 5.0 | Posts and social records now also carry reactions, comments and new-post notifications in D5 | Users interact with posts and see how many new posts their friends published | FR-54–FR-57 / UC-11, UC-16 / CMP-10 |