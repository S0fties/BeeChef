# Software Engineering — Project Plan

## Cover Page

| Field | Details |
|---|---|
| **Course** | BLG 411E Software Engineering |
| **Report name** | Project Plan |
| **Project title** | BeeChef |
| **Group name / number** | Softies |
| **Group members** | Erdem Toruk 150220083, Eren Söylemez 150230045, Ahmet Yasir Göktepe 150220036, Mehmet Akif Ögrenir 150230097, Celal Gündoğdu 150230007 |
| **Instructor** | Tolga Ovatman |
| **Submission date** | 2026-12-22 |
| **Document version** | 1.4 |

---

## 1. Introduction

### 1.1 Scope

**Project overview:**  
Families and shared student apartments often struggle to keep track of food inventory, decide what to cook, and avoid food waste. BeeChef will provide a shared, responsive web application with PWA capabilities to manage household inventory and preferences, generate AI-driven recipes, and support meal planning and shopping.

**In scope:**
- A responsive web application with installable PWA capabilities.
- User authentication, user profiles, household creation, member invitations, and role-based access management.
- Manual management of household ingredients and appliances.
- Receipt-image scanning to extract inventory items.
- Personal dietary preferences, predefined diets, and restrictions.
- AI-generated recipe review and approval or rejection, with automatic stock deduction for approved meals.
- Automatic identification of low-stock items and an interactive shopping list.
- Friend requests, accepted friendships, and friend-only household invitations.
- Meal sharing with Global Feed and Friends Feed views, reactions, comments, and new-post notifications.

**Optional scope (accepted and implemented):**
- Saving recipes as favorites.
- Manually entering user-created recipes.

**Out of scope:**
- Direct grocery purchasing or delivery-service checkout.
- Smart-fridge or other IoT integration.
- Medical diet planning, nutrient tracking, or health-data integration.
- Paid subscriptions or premium tiers.
- Ingredient expiration-date tracking or spoilage alerts.

**Assumptions and constraints:**  
- Built on our selected stack (React, FastAPI, PostgreSQL, Docker, Google Gemini API, Groq API).
- Constrained by fixed BLG 411E deadlines, including the 24 December 2026 codebase delivery.
- Developed by full-time students; weekly capacity will fluctuate with academic exam schedules.
- All external services and infrastructure must remain free. 

### 1.2 Deliverables

| Deliverable ID | Deliverable name | Description / contents | Acceptance criterion |
|---|---|---|---|
| D-01 | Responsive web application and PWA | User-facing application built with responsive layouts, installable PWA capabilities, and the supported offline application shell. | Verify installation, cached application-shell behavior when offline, and usability of the in-scope workflows on representative desktop and mobile layouts. |
| D-02 | User accounts and authentication | Account registration, sign-in, sign-out, authenticated access to the application, and profile and account settings. | Verify that a user can register, sign in, and update their profile photo, username, and password, invalid credentials are rejected, and protected functionality is unavailable to unauthenticated users. |
| D-03 | Household creation, membership, and invitations | Create, leave, or delete a household, invite accepted friends, and manage household membership. | Verify Admins can invite accepted friends, non-friend invitations are rejected, and acceptance joins the correct household. |
| D-04 | Household roles and permissions | Admin and Member roles with permissions enforced for household operations. | Verify permitted and forbidden operations for each role, including attempts made through both the user interface and backend endpoints. |
| D-05 | Ingredient inventory viewing and updating | View household inventory and add, update, or remove ingredients with their quantities and units. | Verify that authorized household members can view inventory and update an item's details, quantity, and unit, and that changes persist. |
| D-06 | Appliance viewing and updating | View, add, update, and remove the appliances available to a household. | Verify that authorized household members can view and update appliances, and that the current appliance list is available to recipe generation. |
| D-07 | Receipt-image scanning and inventory review | Submit a receipt image for item extraction, review extracted items, and choose which items to add to inventory. | Verify that extracted items are presented for review, users can correct or discard results, and only confirmed items are added to inventory. |
| D-08 | Personal dietary preferences and restrictions | Save and update user-specific dietary preferences, predefined diets, restrictions, and allergies. | Verify that users can save and edit their preferences and that the saved values are available to relevant recipe-generation workflows. |
| D-09 | AI recipe generation | Generate recipe suggestions using available household ingredients, appliances, and relevant user preferences. | Verify that recipe requests use the applicable inventory, appliances, and preferences and that an API failure is shown clearly without changing inventory. |
| D-10 | Recipe review and decision | Present generated recipes for review, allow a user to approve or reject a suggestion, and keep a history of cooked recipes. | Verify that a user can inspect a generated recipe and explicitly approve or reject it; rejection does not trigger stock deduction. |
| D-11 | Inventory deduction for approved meals | Deduct the ingredients used by a meal from household inventory after approval. | Verify that approving a recipe deducts the correct quantities once, while rejection or a failed approval leaves inventory unchanged. |
| D-12 | Low-stock identification | Use cooking history to identify essential ingredients and evaluate their current household stock. | Verify different histories produce personalized qualifying items and quantities above the low-stock condition are excluded. |
| D-13 | Interactive shopping list | View and manage shopping-list entries, including items identified as low-stock, and complete shopping trips. | Verify that low-stock items can be added to or represented on the list and that users can mark, remove, and complete list entries. |
| D-14 | Global Feed and Friends Feed | Users publish meals globally, browse Global and accepted-friend feeds, react to and comment on posts, and see how many new posts their friends have shared. | Verify users can publish only their own recipes, Global posts display newest first, Friends contains only accepted friends' meals, and new-post counts clear when the Friends Feed is opened. |
| D-15 | Favorite recipes | Capability to save and revisit recipes as favorites. | Verify that a user can add and remove a favorite and retrieve their saved favorites. |
| D-16 | User-created recipes | Capability to enter and manage recipes created by users. | Verify that a user can create, view, edit, and remove their own recipe. |
| D-17 | Project Documentation | Project Charter, Project Plan, Requirement Specification Report, Requirement Analysis Report, Software Design Report, and Software Test Report. | Submit each document by its stated deadline; verify that the documents meet their respective task completion conditions and that requirements, analysis, design, test evidence, and project plans are consistent. |
| D-18 | Codebase | Integrated project source code, CI/CD pipeline configuration, database initialization scripts, and required configuration needed to build and run the BeeChef application. | Deliver the codebase by the stated deadline; verify that the CI/CD pipeline runs the agreed build and tests, and that database initialization creates the required schema so the documented setup can run the application. |
| D-19 | Demo | Demonstration of the completed BeeChef application and its principal workflows. | Deliver the demonstration by the stated deadline and verify that it presents the agreed core workflows using the final application. |
| D-20 | Presentation | Final project presentation summarizing the problem, solution, design, implementation, and evaluation. | Deliver the presentation by the stated deadline and verify that it accurately reflects the completed project and its results. |
| D-21 | Friend management | Send, view, cancel, accept, and reject friend requests; view and remove accepted friends. | Verify only the recipient can respond, rejected requests create no friendship, and removal updates the Friends Feed and invitation eligibility. |

### 1.3 Functional Requirements / Tasks

| Task ID | Functional requirement / task | Description | Related deliverable ID(s) |
|---|---|---|---|
| T-01 | Create the CI/CD pipeline | Configure an automated pipeline to build and run the agreed checks for project changes. | D-18 |
| T-02 | Initialize the project database | Create database initialization or migration scripts for the project schema and verify they can prepare a clean database for the application. | D-18 |
| T-03 | Provide the responsive PWA | Build the responsive user-facing application and provide the installable PWA capabilities and supported offline behavior in scope. | D-01 |
| T-04 | Register and authenticate users | Allow users to register, sign in, sign out, and manage their profile and account settings, and protect functionality that requires authentication. | D-02 |
| T-05 | Create households and manage membership | Create households; let Admins edit or delete them, invite accepted friends, and remove members; let invitees accept and join, and let members view the member list and leave. | D-03 |
| T-06 | Enforce household roles and permissions | Apply Admin and Member permissions to household operations and protect backend operations accordingly. | D-04 |
| T-07 | View and update ingredient inventory | Allow authorized users to view household ingredients and add, update, or remove them with their quantities and units. | D-05 |
| T-08 | View and update household appliances | Allow authorized users to view, add, update, and remove household appliances. | D-06 |
| T-09 | Scan receipts and review extracted items | Extract potential inventory items from receipt images and let users review, correct, or discard the results before adding them. | D-07 |
| T-10 | Maintain dietary preferences and restrictions | Allow users to save and update personal dietary preferences, predefined diets, restrictions, and allergies. | D-08 |
| T-11 | Generate context-aware AI recipes | Generate recipe suggestions using available ingredients, household appliances, and relevant dietary preferences. | D-09 |
| T-12 | Review, approve, or reject recipes | Let users inspect generated recipes, explicitly approve or reject them, and revisit cooked recipes. | D-10 |
| T-13 | Deduct ingredients for approved meals | Update household inventory quantities for ingredients used by an approved meal without deducting stock for rejected recipes. | D-11 |
| T-14 | Identify personalized low-stock ingredients | Identify essential ingredients from cooking history and evaluate current stock against the low-stock condition. | D-12 |
| T-15 | Manage the shopping list | Show low-stock items in an interactive shopping list and let users add, mark, or remove list entries and complete shopping trips. | D-13 |
| T-16 | Share meals and browse feeds | Let users publish meals, browse Global and accepted-friend feeds, react and comment, and notice new posts by their friends. | D-14 |
| T-17 | Save favorite recipes | Let users save, view, and remove favorite recipes. | D-15 |
| T-18 | Manage user-created recipes | Let users create, view, edit, and remove their own recipes. | D-16 |
| T-19 | Prepare the Project Charter | Complete and submit the Project Charter, documenting the agreed project vision, scope, stakeholders, constraints, and milestones. | D-17 |
| T-20 | Prepare the Project Plan | Complete and submit the Project Plan, including the project work breakdown, estimates, resources, schedule, and risks. | D-17 |
| T-21 | Prepare the Requirement Specification Report | Specify and document the system requirements and user-facing behavior, maintaining traceability to the project scope. | D-17 |
| T-22 | Prepare the Requirement Analysis Report | Analyze the specified requirements and document the resulting analysis models and conclusions. | D-17 |
| T-23 | Prepare the Software Design Report | Define and document the system architecture and detailed design. | D-17 |
| T-24 | Prepare the Software Test Report | Compile the test cases, results, and relevant defects produced alongside implementation using TDD. | D-17 |
| T-25 | Integrate and deliver the codebase | Integrate the implemented application features, maintain build and run instructions, and deliver the runnable source code. | D-18 |
| T-26 | Prepare and deliver the project demo | Prepare and deliver a demonstration of the application’s principal workflows. | D-19 |
| T-27 | Prepare and deliver the final presentation | Prepare and deliver a presentation of the problem, solution, design, implementation, and evaluation. | D-20 |
| T-28 | Manage friendships | Allow authenticated users to send, view, cancel, accept, and reject friend requests and view or remove accepted friends. | D-21 |

### 1.4 Non-functional Issues

| Quality attribute | Requirement / concern | How it will be assessed |
|---|---|---|
| Security | Authenticate users with JWT and enforce household role-based permissions; protect household and personal preference data from unauthorized access. | Test authenticated and unauthenticated requests and verify that each household role can access only permitted operations and data. |
| Performance | Common non-AI actions, such as opening the inventory, viewing a household, and saving an item, should complete within 2 seconds under normal expected usage. | Measure response times for representative non-AI user flows under normal expected usage; verify that at least 95% complete within 2 seconds. Assess AI-powered operations separately because their response times depend on external services. |
| Usability | Provide a responsive experience optimized for desktop and mobile use, with clear workflows for inventory, recipe review, and shopping lists. | Walk through representative tasks on desktop and mobile and collect usability feedback from intended users. |
| Reliability | Handle failures or unavailable responses from receipt-scanning and recipe-generation APIs without silently applying incorrect inventory changes. | Simulate API errors and verify that users receive clear feedback, inventory remains consistent, and failed operations can be retried. |

---

## 2. Project Plan — Work Breakdown Structure (WBS)

| WBS activity ID | Parent task ID | Activity / subtask | Description / completion condition | Size (T/S/M/L/XL) |
|---|---|---|---|---|
| WBS-1.1 | T-01 | Configure CI/CD pipeline | Configure automated backend tests and migration checks, frontend linting, tests, and build for project changes; verify the pipeline completes successfully on the repository. | T |
| WBS-2.1 | T-02 | Create database initialization and migration setup | Define the initial database schema and initialization/migration scripts; verify a clean database can be prepared for the application. | M |
| WBS-3.1 | T-03 | Build responsive application layout | Implement shared navigation and responsive page layouts for the main application screens; verify at representative desktop and mobile widths. | L |
| WBS-3.2 | T-03 | Add PWA installation and offline shell | Configure the web app manifest and service worker; verify installation and cached application-shell behavior when offline. | M |
| WBS-4.1 | T-04 | Implement account registration and sign-in | Build validated registration/sign-in flows; successful registration signs the user in and opens Recipe Generation. | L |
| WBS-4.2 | T-04 | Implement authenticated sessions and sign-out | Integrate JWT-based session handling, protected routes, token expiry handling, and sign-out. | L |
| WBS-4.3 | T-04 | Implement user profile and account settings | Provide the profile page, profile photo, username and password changes, and the refined sign-in page. | XL |
| WBS-5.1 | T-05 | Implement household creation and details | Allow an authenticated user to create a household and view its basic details, and let its Admin update or delete it. | M |
| WBS-5.2 | T-05 | Implement friend-only household invitations and joining | Allow household Admins to invite accepted friends; reject other invitations and let invitees join the correct household as Members. | M |
| WBS-5.3 | T-05 | Display and manage household membership | Let all members view the member list, Admins remove members and cancel sent invitations, and Members leave; verify removal revokes household access. | L |
| WBS-6.1 | T-06 | Define household role-permission rules | Document permitted actions for Admin and Member roles as an implementable permission matrix. | S |
| WBS-6.2 | T-06 | Enforce and verify role-based access | Enforce the permission matrix in backend operations and relevant UI actions; verify allowed and denied access for each role. | M |
| WBS-7.1 | T-07 | Implement ingredient inventory viewing and updates | Allow authorized household members to view, search, and filter inventory and add, update, or remove ingredients with their quantities, units, and storage locations. | L |
| WBS-7.2 | T-07 | Validate inventory quantities and units | Support quantity and unit entry and validation, and ingredients tracked only as available; verify used-up items leave the inventory and changes are persisted and displayed consistently. | M |
| WBS-8.1 | T-08 | Implement appliance viewing and updates | Allow authorized household members to view, add, and remove household appliances and update their availability. | S |
| WBS-8.2 | T-08 | Make appliance data available to recipe workflows | Provide the household appliance list to recipe-generation requests and verify the selected context is included. | T |
| WBS-9.1 | T-09 | Implement receipt image submission | Allow a user to select and submit a receipt image with appropriate input validation and upload feedback; keep the image only temporarily on private storage. | S |
| WBS-9.2 | T-09 | Integrate receipt item extraction | Send the image to the vision service and match its response to catalog items as candidate inventory items; handle service errors and allow a retry. | M |
| WBS-9.3 | T-09 | Review and confirm extracted items | Let users inspect, correct, select, or discard extracted candidates; add only confirmed items to inventory. | M |
| WBS-10.1 | T-10 | Implement dietary preference management | Allow users to enter, view, and update dietary preferences, restrictions, and allergies. | L |
| WBS-10.2 | T-10 | Apply selected preferences to recipe requests | Use the saved preferences and diets of the household members selected for each request. | T |
| WBS-10.3 | T-10 | Implement predefined diet selection | Allow users to select and remove predefined diets that are stored with their profile. | M |
| WBS-11.1 | T-11 | Assemble household context for recipe generation | Verify membership and collect current ingredients and appliances, request filters, and the preferences and diets of the selected members. | L |
| WBS-11.2 | T-11 | Research, integrate, and present AI recipe suggestions | Evaluate generative-AI service options, integrate a primary and a backup provider, validate and present up to three recipes, notify users on other pages when generation finishes, and handle service errors. | XL |
| WBS-12.1 | T-12 | Present recipe details for review | Display recipe ingredients, instructions, and relevant context so users can review a suggestion, list suggestions in progress and recipe history, and let users cook a past recipe again. | S |
| WBS-12.2 | T-12 | Implement recipe approval and rejection | Record the user's explicit approval or rejection, discard the other suggestions after an approval, and verify that rejection does not alter inventory. | S |
| WBS-13.1 | T-13 | Calculate ingredient deductions | Match approved recipe quantities to inventory items, convert compatible units, and calculate the resulting stock changes. | S |
| WBS-13.2 | T-13 | Apply deductions safely to inventory | Persist deductions only for approved meals and prevent duplicate or partial updates if an operation fails or is retried. | M |
| WBS-14.1 | T-14 | Define personalized low-stock conditions | Identify essential ingredients from the household's cooking history and tracked stock and apply the low-stock condition for each unit. | S |
| WBS-14.2 | T-14 | Display personalized low-stock items | Display qualifying items as shopping-list suggestions and verify history-dependent results and exclusion of quantities above the condition. | T |
| WBS-15.1 | T-15 | Implement shopping-list item management | Allow household members to view, add, mark as bought, and remove shopping-list entries, complete shopping trips, and view or reuse past trips. | M |
| WBS-15.2 | T-15 | Generate and regenerate shopping lists | Generate from current stock and cooking history; save the household list atomically, keeping manual and bought entries and preserving it on failure. | S |
| WBS-16.1 | T-16 | Implement meal sharing | Verify ownership of the recipe, let users crop up to four attached photos, and moderate the photos before publishing the meal with an optional caption; no household membership is required. | M |
| WBS-16.2 | T-16 | Implement Global Feed and Friends Feed | Display other users' published meals newest first and filter the Friends Feed by current accepted friendships in backend queries and the UI. | M |
| WBS-16.3 | T-16 | Implement feed interactions and new-post notifications | Add likes and dislikes, comments, public user profiles, and post editing and deletion; notify friends about new posts and show the count on the Friends Feed. | XL |
| WBS-17.1 | T-17 | Save and remove favorite recipes | Allow a user to add or remove a recipe from their favorites and persist the change. | S |
| WBS-17.2 | T-17 | View saved favorite recipes | Display a user's saved recipes and verify the list reflects additions and removals. | S |
| WBS-18.1 | T-18 | Create and edit user-created recipes | Allow a user to create a recipe with an optional cover photo, update recipes they own, and optionally share them with a household. | M |
| WBS-18.2 | T-18 | View and remove user-created recipes | Allow a user to view their recipes and remove recipes they own. | S |
| WBS-19.1 | T-19–T-24 | Prepare and submit the project documentation package | Prepare and submit the Project Charter, Project Plan, Requirement Specification Report, Requirement Analysis Report, Software Design Report, and Software Test Report by their respective deadlines; verify consistency across the documents. | XL |
| WBS-20.1 | T-25 | Integrate, verify, and package the codebase | Integrate application features, configure production deployment and security hardening, verify build and run instructions, and prepare the deliverable codebase. | XL |
| WBS-21.1 | T-26 | Prepare and rehearse the project demo | Select core workflows, prepare the demo environment, and rehearse the demonstration. | M |
| WBS-22.1 | T-27 | Prepare and review the final presentation | Create presentation materials, verify technical and project claims, and rehearse the delivery. | M |
| WBS-23.1 | T-28 | Implement friend requests and responses | Find users by username, and persist and display requests; allow only the recipient to accept or reject and only the sender to cancel; reject self-requests and duplicate pending or accepted relationships. | M |
| WBS-23.2 | T-28 | Implement friend lists and removal | Display accepted friends and let either participant remove the friendship; use current friendship state for feed filtering and new household invitations. | S |
| WBS-24.1 | T-12,T-16–T-18 | Implement Recipe Card Component | Build a reusable UI card component with cover photo support for consistent recipe and meal display across modules. | L |

---

## 3. Estimates

| WBS activity ID | Size | Estimated effort (man-weeks) | Basis / assumptions |
|---|---|---|---|
| WBS-1.1 | T | 0.20 | Minimal CI/CD configuration and verification of the agreed automated build/checks. |
| WBS-2.1 | M | 1.00 | Initial schema setup and repeatable database initialization/migration verification. |
| WBS-3.1 | L | 1.50 | Responsive layouts across the main application screens and representative device widths. |
| WBS-3.2 | M | 1.00 | PWA configuration, installation, and offline-shell verification. |
| WBS-4.1 | L | 1.50 | Registration with automatic sign-in, account access validation, sign-in page interface, and user feedback. |
| WBS-4.2 | L | 1.50 | JWT session handling, protected routes, expiry, sign-out, and the signed-in user space. |
| WBS-4.3 | XL | 2.00 | Profile page, profile photo, account settings, and sign-in page refinement. |
| WBS-5.1 | M | 1.00 | Household creation and basic household details. |
| WBS-5.2 | M | 1.00 | Accepted-friend validation, invitation creation, acceptance, and household joining. |
| WBS-5.3 | L | 1.50 | Membership display, permitted membership management, leaving a household, and sent-invitation handling. |
| WBS-6.1 | S | 0.50 | Defining and reviewing the role-permission matrix. |
| WBS-6.2 | M | 1.00 | Backend/UI permission enforcement and role-based access verification. |
| WBS-7.1 | L | 1.50 | Item catalog, ingredient inventory viewing, grouping, and updates, including quantity and unit handling. |
| WBS-7.2 | M | 1.00 | Quantity/unit handling, validation, persistence, and display. |
| WBS-8.1 | S | 0.50 | Appliance viewing, addition, removal, and updates using the existing household data patterns. |
| WBS-8.2 | T | 0.20 | Making household appliance data available to recipe requests, implemented as part of the recipe context. |
| WBS-9.1 | S | 0.50 | Receipt image selection, file type/size validation, upload, and progress/error feedback. |
| WBS-9.2 | M | 1.00 | Focused vision-service integration, response mapping, and error handling. |
| WBS-9.3 | M | 1.00 | Candidate review, correction, selection, and confirmed inventory updates. |
| WBS-10.1 | L | 1.50 | Preference and allergy entry, retrieval, and update workflows with a searchable item catalog. |
| WBS-10.2 | T | 0.20 | Including saved preferences in recipe-generation context, implemented as part of the recipe context. |
| WBS-10.3 | M | 1.00 | Predefined diet storage and selection using the existing preference patterns. |
| WBS-11.1 | L | 1.50 | Collecting inventory, appliance, member preference, and diet context with request filters. |
| WBS-11.2 | XL | 2.00 | Generative-AI service evaluation, two-provider integration with fallback, structured recipe validation and presentation, and failure feedback. |
| WBS-12.1 | S | 0.50 | Recipe detail presentation for user review using the generated recipe data. |
| WBS-12.2 | S | 0.50 | Approval/rejection workflows and decision-state handling. |
| WBS-13.1 | S | 0.50 | Matching recipe quantities to inventory and calculating deductions. |
| WBS-13.2 | M | 1.00 | Reliable deduction persistence, duplicate prevention, and failure handling. |
| WBS-14.1 | S | 0.50 | History-based essential-ingredient selection and stock evaluation. |
| WBS-14.2 | T | 0.20 | Personalized low-stock display within the shopping list and history-dependent verification. |
| WBS-15.1 | M | 1.00 | Shopping-list viewing and item management, trip completion with inventory updates, and shopping history. |
| WBS-15.2 | S | 0.50 | Stock/history-based generation built on the low-stock conditions and saved list. |
| WBS-16.1 | M | 1.00 | Meal publication with recipe ownership checks, photo upload, and photo moderation. |
| WBS-16.2 | M | 1.00 | Global and Friends Feed views, accepted-friend filtering, paging, and backend/UI verification. |
| WBS-16.3 | XL | 2.00 | Likes and dislikes, comments, public profiles, post editing, and new-post notifications. |
| WBS-17.1 | S | 0.50 | Saving/removing favorites and persisting those changes. |
| WBS-17.2 | S | 0.50 | Displaying and refreshing a user's favorite recipes. |
| WBS-18.1 | M | 1.00 | Creating and editing user-owned recipes, cover photos, and household sharing. |
| WBS-18.2 | S | 0.50 | Viewing and removing user-owned recipes using the authoring workflow and shared recipe card. |
| WBS-19.1 | XL | 4.50 | Combined effort for the Project Charter, Project Plan, Requirement Specification Report, Requirement Analysis Report, Software Design Report, and Software Test Report, prepared to their respective milestones. |
| WBS-20.1 | XL | 2.00 | Feature integration, production deployment, security hardening, build/run verification, and codebase packaging. |
| WBS-21.1 | M | 1.00 | Prepare and rehearse the project demo, including core workflow selection and demo environment setup. |
| WBS-22.1 | M | 1.00 | Prepare and review the final presentation, including verification of claims and rehearsal. |
| WBS-23.1 | M | 1.00 | Friend search, request persistence, recipient-only responses, cancellation, validation, and UI/backend tests. |
| WBS-23.2 | S | 0.50 | Accepted-friend lists, friendship removal, and eligibility checks. |
| WBS-24.1 | L | 1.50 | Shared UI card layout with responsive styling, expandable details, and cover photos. |
| **Total** | — | **48.30** | **Estimated person-weeks for all listed WBS activities.** |

**Estimation method:**  
Effort is estimated in person-weeks using the team's planning scale: T = 0.2, S = 0.5, M = 1, L = 1.5, and XL = 2 person-weeks. WBS-19.1 is a consolidated work package; its 4.50 person-week estimate covers all six documentation activities together, so it exceeds the base XL estimate. The all-activities total averages 9.66 person-weeks per member across five members.

---

## 4. Resources

### 4.1 Team Structure and Member Roles

| Member | Student ID | Role(s) | Main responsibilities |
|---|---|---|---|
| Eren Söylemez | 150230045 | Product Owner / Full Stack Developer | Database setup, receipt scanning, recipe generation and its context, and inventory deduction. |
| Erdem Toruk | 150220083 | Scrum Master / Full Stack Developer | Friend system, shopping-list features, user-created recipes, friend post notifications, and project documentation. |
| Ahmet Yasir Göktepe | 150220036 | DevOps Manager / Full Stack Developer | Inventory and appliance management, shared UI card components, shopping-list improvements, infrastructure, and delivery. |
| Mehmet Akif Ögrenir | 150230097 | Test Manager / Full Stack Developer | Authentication, user profile and account settings, dietary preferences, predefined diets, and favorite recipes. |
| Celal Gündoğdu | 150230007 | UX Manager / Full Stack Developer | Household and role management, meal-sharing feeds, and feed interactions. |

### 4.2 Member-to-Activity Assignment

| WBS activity ID | Assigned member | Responsibility | Allocation to activity (FTE) |
|---|---|---|---|
| WBS-1.1 | Ahmet Yasir Göktepe | Configure CI/CD workflows and verify automated builds/checks | 0.280 |
| WBS-2.1 | Eren Söylemez | Set up the database, ORM session, initial models, item catalog, and migration environment | 0.500 |
| WBS-3.1 | Erdem Toruk | Build responsive application layouts and screens | 0.070 |
| WBS-3.1 | Eren Söylemez | Build responsive application layouts and screens | 0.070 |
| WBS-3.1 | Ahmet Yasir Göktepe | Build responsive application layouts and screens | 0.070 |
| WBS-3.1 | Mehmet Akif Ögrenir | Build responsive application layouts and screens | 0.070 |
| WBS-3.1 | Celal Gündoğdu | Build responsive application layouts and screens | 0.070 |
| WBS-3.2 | Ahmet Yasir Göktepe | Configure the PWA manifest, service worker, installation, and offline shell | 0.700 |
| WBS-4.1 | Mehmet Akif Ögrenir | Full-stack registration and sign-in flows | 0.750 |
| WBS-4.2 | Mehmet Akif Ögrenir | Full-stack session, JWT integration, protected access, and sign-out | 0.955 |
| WBS-4.3 | Mehmet Akif Ögrenir | Full-stack profile page, profile photo, account settings, and sign-in page refinement | 0.583 |
| WBS-5.1 | Celal Gündoğdu | Full-stack household creation and details | 0.500 |
| WBS-5.2 | Celal Gündoğdu | Accepted-friend validation, invitations, and household joining | 0.700 |
| WBS-5.3 | Celal Gündoğdu | Full-stack household membership display and management | 0.750 |
| WBS-6.1 | Celal Gündoğdu | Admin/Member permission rules and feature documentation | 0.700 |
| WBS-6.2 | Celal Gündoğdu | Full-stack role-based permission enforcement and verification | 0.700 |
| WBS-7.1 | Ahmet Yasir Göktepe | Full-stack ingredient inventory operations | 0.955 |
| WBS-7.2 | Ahmet Yasir Göktepe | Full-stack inventory quantity and unit validation | 1.000 |
| WBS-8.1 | Ahmet Yasir Göktepe | Full-stack household appliance management | 0.318 |
| WBS-8.2 | Eren Söylemez | Appliance integration with recipe-generation context | 0.100 |
| WBS-9.1 | Eren Söylemez | Full-stack receipt image selection, validation, and upload | 0.500 |
| WBS-9.2 | Eren Söylemez | Receipt vision-AI integration and extraction response handling | 0.500 |
| WBS-9.3 | Eren Söylemez | Full-stack review and confirmation of extracted items | 0.500 |
| WBS-10.1 | Mehmet Akif Ögrenir | Full-stack dietary preferences, restrictions, and allergies | 0.808 |
| WBS-10.2 | Eren Söylemez | Apply saved preferences to recipe requests | 0.100 |
| WBS-10.3 | Mehmet Akif Ögrenir | Full-stack predefined diet selection | 0.700 |
| WBS-11.1 | Eren Söylemez | Assemble household and user context for AI recipe generation | 0.500 |
| WBS-11.2 | Eren Söylemez | Full-stack recipe-generation AI integration, recipe presentation, and error handling | 0.500 |
| WBS-12.1 | Eren Söylemez | Full-stack recipe details and review | 0.875 |
| WBS-12.2 | Eren Söylemez | Full-stack recipe approval and rejection handling | 0.875 |
| WBS-13.1 | Eren Söylemez | Calculate inventory deductions from approved recipes | 0.500 |
| WBS-13.2 | Eren Söylemez | Persist stock deductions safely and prevent duplicate updates | 1.000 |
| WBS-14.1 | Erdem Toruk | Define history-based essential ingredients and low-stock conditions | 0.700 |
| WBS-14.2 | Erdem Toruk | Identify and display personalized low-stock ingredients | 0.700 |
| WBS-15.1 | Erdem Toruk | Full-stack saved household lists and item management | 0.389 |
| WBS-15.1 | Ahmet Yasir Göktepe | Shopping completion, purchase history, and list usability improvements | 0.389 |
| WBS-15.2 | Erdem Toruk | Generate and regenerate saved lists from stock and cooking history | 0.700 |
| WBS-16.1 | Celal Gündoğdu | Full-stack meal publishing | 0.875 |
| WBS-16.2 | Celal Gündoğdu | Full-stack Global and Friends Feeds with accepted-friend filtering | 0.700 |
| WBS-16.3 | Celal Gündoğdu | Full-stack likes and dislikes, comments, public profiles, and feed improvements | 0.821 |
| WBS-16.3 | Ahmet Yasir Göktepe | Full-stack post editing and deletion | 0.128 |
| WBS-16.3 | Erdem Toruk | Full-stack new-post notifications for friends | 0.128 |
| WBS-17.1 | Mehmet Akif Ögrenir | Full-stack saving and removing favorite recipes | 0.700 |
| WBS-17.2 | Mehmet Akif Ögrenir | Full-stack favorite recipe list | 0.700 |
| WBS-18.1 | Erdem Toruk | Full-stack user-created recipe authoring and editing | 1.000 |
| WBS-18.2 | Erdem Toruk | Full-stack viewing and removal of user-created recipes | 0.875 |
| WBS-19.1 | Erdem Toruk | Collaborate on and submit the Project Charter | 0.700 |
| WBS-19.1 | Eren Söylemez | Collaborate on and submit the Project Charter | 0.700 |
| WBS-19.1 | Ahmet Yasir Göktepe | Collaborate on and submit the Project Charter | 0.700 |
| WBS-19.1 | Mehmet Akif Ögrenir | Collaborate on and submit the Project Charter | 0.700 |
| WBS-19.1 | Celal Gündoğdu | Collaborate on and submit the Project Charter | 0.700 |
| WBS-19.1 | Erdem Toruk | Prepare and submit the Project Plan, Requirement Specification Report, Requirement Analysis Report, Software Test Report, and Software Design Report | 0.584 |
| WBS-20.1 | Ahmet Yasir Göktepe | Lead codebase integration, production deployment, security hardening, build/run verification, and packaging for delivery | 1.077 |
| WBS-21.1 | Erdem Toruk | Prepare and rehearse the project demo and its delivery environment | 0.700 |
| WBS-21.1 | Eren Söylemez | Prepare and rehearse the project demo and its delivery environment | 0.700 |
| WBS-21.1 | Ahmet Yasir Göktepe | Prepare and rehearse the project demo and its delivery environment | 0.700 |
| WBS-21.1 | Mehmet Akif Ögrenir | Prepare and rehearse the project demo and its delivery environment | 0.700 |
| WBS-21.1 | Celal Gündoğdu | Prepare and rehearse the project demo and its delivery environment | 0.700 |
| WBS-22.1 | Erdem Toruk | Collaborate on and present the final project presentation | 0.700 |
| WBS-22.1 | Eren Söylemez | Collaborate on and present the final project presentation | 0.700 |
| WBS-22.1 | Ahmet Yasir Göktepe | Collaborate on and present the final project presentation | 0.700 |
| WBS-22.1 | Mehmet Akif Ögrenir | Collaborate on and present the final project presentation | 0.700 |
| WBS-22.1 | Celal Gündoğdu | Collaborate on and present the final project presentation | 0.700 |
| WBS-23.1 | Erdem Toruk | Friend requests, recipient-only responses, and persistence | 0.875 |
| WBS-23.2 | Erdem Toruk | Accepted-friend lists and friendship removal | 0.700 |
| WBS-24.1 | Ahmet Yasir Göktepe | Build the shared card component and cover photo support | 0.955 |

**Availability or allocation constraints:**  
Allocations in this table are calculated from each Gantt activity's estimated duration and effort; for activities marked Team, the total FTE is divided across the five members. For WBS-19.1, allocations cover documentation work distributed across the individual document deadlines; the Gantt bar shows the full work window, not continuous effort.

---

## 5. Schedule

### 5.1 PERT Chart — Activity Sequence

The diagram shows the planned activity dependencies. Labels show estimated effort in person-weeks from Section 3, not elapsed calendar duration. Activities on separate branches may proceed in parallel; actual calendar timing depends on member availability and the schedule.

```mermaid
flowchart LR
    START((Start))
    FINISH((Finish))

    subgraph Planning["Planning and design"]
        W19["WBS-19.1<br/>Project documentation package<br/>4.5 person-wk"]
    end

    subgraph Foundation["Development foundation"]
        W1["WBS-1.1<br/>CI/CD pipeline<br/>0.2 person-wk"]
        W2["WBS-2.1<br/>Database initialization<br/>1.0 person-wk"]
    end

    subgraph Product["Product implementation"]
        W31["WBS-3.1<br/>Responsive application layout<br/>1.5 person-wk"]
        W32["WBS-3.2<br/>PWA installation and offline shell<br/>1.0 person-wk"]
        W41["WBS-4.1<br/>Registration and sign-in<br/>1.5 person-wk"]
        W42["WBS-4.2<br/>Sessions and sign-out<br/>1.5 person-wk"]
        W43["WBS-4.3<br/>User profile and account settings<br/>2.0 person-wk"]
        W51["WBS-5.1<br/>Household creation<br/>1.0 person-wk"]
        W52["WBS-5.2<br/>Invitations and joining<br/>1.0 person-wk"]
        W53["WBS-5.3<br/>Membership management<br/>1.5 person-wk"]
        W61["WBS-6.1<br/>Role-permission rules<br/>0.5 person-wk"]
        W62["WBS-6.2<br/>Role-based access<br/>1.0 person-wk"]
        W71["WBS-7.1<br/>Ingredient inventory<br/>1.5 person-wk"]
        W72["WBS-7.2<br/>Quantity and unit validation<br/>1.0 person-wk"]
        W81["WBS-8.1<br/>Appliance management<br/>0.5 person-wk"]
        W82["WBS-8.2<br/>Appliance recipe context<br/>0.2 person-wk"]
        W91["WBS-9.1<br/>Receipt image submission<br/>0.5 person-wk"]
        W92["WBS-9.2<br/>Receipt item extraction<br/>1.0 person-wk"]
        W93["WBS-9.3<br/>Review extracted items<br/>1.0 person-wk"]
        W101["WBS-10.1<br/>Dietary preferences<br/>1.5 person-wk"]
        W102["WBS-10.2<br/>Preferences in recipe context<br/>0.2 person-wk"]
        W103["WBS-10.3<br/>Predefined diet selection<br/>1.0 person-wk"]
        W111["WBS-11.1<br/>Assemble recipe context<br/>1.5 person-wk"]
        W112["WBS-11.2<br/>AI service evaluation and recipe generation<br/>2.0 person-wk"]
        W121["WBS-12.1<br/>Recipe detail review<br/>0.5 person-wk"]
        W122["WBS-12.2<br/>Recipe approval or rejection<br/>0.5 person-wk"]
        W131["WBS-13.1<br/>Calculate ingredient deductions<br/>0.5 person-wk"]
        W132["WBS-13.2<br/>Apply deductions safely<br/>1.0 person-wk"]
        W141["WBS-14.1<br/>Low-stock conditions<br/>0.5 person-wk"]
        W142["WBS-14.2<br/>Display low-stock items<br/>0.2 person-wk"]
        W151["WBS-15.1<br/>Shopping-list management<br/>1.0 person-wk"]
        W152["WBS-15.2<br/>Automate shopping list<br/>0.5 person-wk"]
        W161["WBS-16.1<br/>Meal sharing<br/>1.0 person-wk"]
        W162["WBS-16.2<br/>Global and Friends Feeds<br/>1.0 person-wk"]
        W163["WBS-16.3<br/>Feed interactions and notifications<br/>2.0 person-wk"]
        W171["WBS-17.1<br/>Save or remove favorites<br/>0.5 person-wk"]
        W172["WBS-17.2<br/>View favorite recipes<br/>0.5 person-wk"]
        W181["WBS-18.1<br/>Create and edit recipes<br/>1.0 person-wk"]
        W182["WBS-18.2<br/>View and remove recipes<br/>0.5 person-wk"]
        W231["WBS-23.1<br/>Friend requests and responses<br/>1.0 person-wk"]
        W232["WBS-23.2<br/>Friend lists and removal<br/>0.5 person-wk"]
        W241["WBS-24.1<br/>Recipe Cards<br/>1.5 person-wk"]
    end

    subgraph Delivery["Integration and delivery"]
        W20["WBS-20.1<br/>Integrate and package codebase<br/>2.0 person-wk"]
        W21["WBS-21.1<br/>Prepare and rehearse demo<br/>1.0 person-wk"]
        W22["WBS-22.1<br/>Prepare final presentation<br/>1.0 person-wk"]
    end

    START --> W19
    START --> W1
    START --> W2
    START --> W31
    START --> W32
    START --> W41
    START --> W51
    START --> W151
    START --> W91
    START --> W101
    START --> W111
    START --> W112
    START --> W131
    START --> W241

    W91 --> W92
    W92 --> W93
    W41 --> W42
    W42 --> W43
    W42 --> W231
    W231 --> W232
    W231 --> W52
    W41 --> W52
    W41 --> W61
    W51 --> W52
    W51 --> W53
    W51 --> W81
    W51 --> W71
    W51 --> W61
    W61 --> W53
    W61 --> W62
    W71 --> W72
    W71 --> W93
    W72 --> W141
    W81 --> W82
    W101 --> W102
    W101 --> W103
    W141 --> W142
    W111 --> W121
    W112 --> W121
    W241 --> W121
    W241 --> W161
    W241 --> W171
    W241 --> W181
    W121 --> W122
    W122 --> W132
    W131 --> W132
    W142 --> W152
    W151 --> W152
    W161 --> W162
    W161 --> W163
    W232 --> W163
    W171 --> W172
    W181 --> W182

    W31 --> W20
    W42 --> W20
    W52 --> W20
    W53 --> W20
    W62 --> W20
    W82 --> W20
    W93 --> W20
    W102 --> W20
    W132 --> W20
    W152 --> W20
    W172 --> W20
    W232 --> W20

    W1 --> W20
    W2 --> W20
    W32 --> W20
    W43 --> W21
    W103 --> W21
    W162 --> W21
    W163 --> W21
    W182 --> W21
    W20 --> W21 --> W22 --> FINISH
    W19 --> W22

    classDef criticalPath fill:#ffd6d6,stroke:#c00,stroke-width:3px,color:#000
    class W51,W71,W72,W141,W142,W152,W20,W21,W22 criticalPath
```

**PERT notes (activity durations and dependencies):**  
- **Parallel Execution:** Documentation, infrastructure, PWA setup, favorite recipes, and user-created recipes run independently across the timeline based on member availability.

- **Core Dependencies:** Foundational flows are strictly sequenced; for example, authentication unblocks household creation, which in turn unblocks inventory and membership management.

- **AI & External Integrations:** Recipe generation and receipt extraction leverage agreed contracts and mock data to proceed in parallel with source features, converging only for the final user review tasks.

- **Testing & Delivery:** Feature tests are developed continuously alongside implementation using test-driven development (TDD). Final codebase integration waits for the core product branches, PWA setup, and CI/CD foundations; profile, diet, user-recipe, and social-feed work (WBS-4.3, WBS-10.3, WBS-16.2, WBS-16.3, and WBS-18.2) is integrated continuously and must be complete before the demo.

### 5.2 Critical Path and Total Project Duration

**Critical path (in activity order):**  
The current dependency and estimate network has one critical path:

`WBS-5.1 → WBS-7.1 → WBS-7.2 → WBS-14.1 → WBS-14.2 → WBS-15.2 → WBS-20.1 → WBS-21.1 → WBS-22.1`

| Critical-path activity ID | Duration (weeks) | Reason it is critical |
|---|---|---|
| WBS-5.1 | 2.00 | Household creation starts the longest current feature dependency chain. |
| WBS-7.1 | 1.57 | Ingredient inventory operations require the household created in WBS-5.1. |
| WBS-7.2 | 1.00 | Quantity and unit validation follows the core inventory operations. |
| WBS-14.1 | 0.71 | Low-stock conditions depend on validated inventory quantities. |
| WBS-14.2 | 0.29 | Low-stock item display follows the definition and application of the condition. |
| WBS-15.2 | 0.71 | Connecting low-stock items to the shopping list requires the low-stock results. |
| WBS-20.1 | 1.86 | Codebase integration waits for the product branches connected to it in Section 5.1. |
| WBS-21.1 | 0.29 | Demo preparation and rehearsal follow codebase integration. |
| WBS-22.1 | 0.29 | The final presentation follows demo preparation and completes the delivery sequence. |

**Critical-path duration:** **8.71 weeks**.  
**Planned project schedule:** **12.00 weeks**, from **2026-10-05** to **2026-12-28**, with the code freeze on **2026-12-24**.

**Critical-path explanation:**  
The path and duration were recalculated from the current Section 5.1 dependencies and Section 3 estimates, using each activity's person-week effort divided by its total assigned FTE in Section 4.2. The longest chain now runs from household creation through inventory validation and low-stock handling to the shopping-list connection, followed by codebase integration, demo preparation, and the final presentation. This gives an 8.71-week critical path within the 12.00-week project window, leaving approximately 3.29 weeks of schedule margin.

### 5.3 Gantt Chart — Project Timeline

The chart is aligned with the dependencies in Section 5.1 and shows the members who carried out each activity. The household and inventory foundations come first, followed by the receipt, recipe, and shopping features, while the social features and profile improvements are completed last. Activity durations use the Section 3 effort estimates divided by the total assigned FTE in Section 4.2. The consolidated documentation activity is shown across its work window from the Project Charter start through the Software Test Report deadline; individual document milestones remain listed below. Dates approximate when each activity was carried out, while course milestones remain fixed.

```mermaid
gantt
    title BeeChef Project Schedule — 05 Oct to 28 Dec 2026
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    todayMarker off

    section Project documents
    WBS-19.1 Project documentation package (Erdem) :w191, 2026-10-05, 82d

    section Foundation
    WBS-1.1 CI/CD pipeline (Yasir) :w11, 2026-10-19, 5d
    WBS-2.1 Database initialization (Eren) :w21, 2026-10-19, 14d

    section Product feature development
    WBS-3.1 Responsive application layout (Team) :w31, 2026-10-19, 30d
    WBS-4.1 Registration and sign-in (Akif) :w41, 2026-10-19, 14d
    WBS-4.2 Authenticated sessions and sign-out (Akif) :w42, 2026-11-02, 11d
    WBS-4.3 User profile and account settings (Akif) :w43, 2026-11-27, 24d
    WBS-5.1 Household creation and details (Celal) :crit, w51, 2026-10-15, 14d
    WBS-5.2 Friend-only invitations and joining (Celal) :w52, 2026-11-24, 10d
    WBS-5.3 Household membership management (Celal) :w53, 2026-11-17, 14d
    WBS-6.1 Household role-permission rules (Celal) :w61, 2026-11-02, 5d
    WBS-6.2 Role-based access enforcement (Celal) :w62, 2026-11-07, 10d
    WBS-7.1 Ingredient inventory operations (Yasir) :crit, w71, 2026-10-29, 11d
    WBS-7.2 Inventory quantity and unit validation (Yasir) :crit, w72, 2026-11-09, 7d
    WBS-8.1 Appliance management (Yasir) :w81, 2026-10-29, 11d
    WBS-8.2 Appliance data for recipe workflows (Eren) :w82, 2026-11-26, 14d
    WBS-9.1 Receipt image submission (Eren) :w91, 2026-10-19, 7d
    WBS-9.2 Receipt item extraction (Eren) :w92, 2026-10-26, 14d
    WBS-9.3 Review and confirm extracted items (Eren) :w93, 2026-11-12, 14d
    WBS-10.1 Dietary preference management (Akif) :w101, 2026-11-13, 13d
    WBS-10.2 Apply preferences to recipe context (Eren) :w102, 2026-11-26, 14d
    WBS-10.3 Predefined diet selection (Akif) :w103, 2026-12-06, 10d
    WBS-11.1 Assemble recipe-generation context (Eren) :w111, 2026-11-04, 21d
    WBS-11.2 Research AI provider and integrate recipe generation (Eren) :w112, 2026-10-28, 28d
    WBS-12.1 Present recipe details for review (Eren) :w121, 2026-11-25, 4d
    WBS-12.2 Implement recipe approval and rejection (Eren) :w122, 2026-11-29, 4d
    WBS-13.1 Calculate ingredient deductions (Eren) :w131, 2026-11-26, 7d
    WBS-13.2 Apply inventory deductions safely (Eren) :w132, 2026-12-03, 7d
    WBS-14.1 Define low-stock conditions (Erdem) :crit, w141, 2026-11-21, 5d
    WBS-14.2 Display low-stock ingredients (Erdem) :crit, w142, 2026-11-26, 2d
    WBS-15.1 Shopping-list item management (Erdem, Yasir) :w151, 2026-11-26, 9d
    WBS-15.2 Connect low-stock items to shopping list (Erdem) :crit, w152, 2026-12-05, 5d
    WBS-16.1 Publish meals (Celal) :w161, 2026-12-01, 8d
    WBS-16.2 Global and Friends Feeds (Celal) :w162, 2026-12-09, 10d
    WBS-16.3 Feed interactions and notifications (Celal, Yasir, Erdem) :w163, 2026-12-09, 13d
    WBS-17.1 Save and remove favorite recipes (Akif) :w171, 2026-11-26, 5d
    WBS-17.2 View favorite recipes (Akif) :w172, 2026-12-01, 5d
    WBS-18.1 Create and edit user recipes (Erdem) :w181, 2026-12-07, 7d
    WBS-18.2 View and remove user recipes (Erdem) :w182, 2026-12-14, 4d
    WBS-3.2 PWA setup and offline shell (Yasir) :w32, 2026-11-25, 10d
    WBS-23.1 Friend requests and responses (Erdem) :w231, 2026-11-13, 8d
    WBS-23.2 Friend lists and removal (Erdem) :w232, 2026-11-30, 5d
    WBS-24.1 Recipe Cards (Yasir) :w241, 2026-11-14, 11d

    section Integration and delivery
    WBS-20.1 Integrate and package codebase (Yasir) :crit, w201, 2026-12-10, 13d
    WBS-21.1 Prepare and rehearse project demo (Team) :crit, w211, 2026-12-23, 2d
    WBS-22.1 Prepare and review final presentation (Team) :crit, w221, 2026-12-26, 2d

    section Course milestones
    Project Charter due :milestone, m1, 2026-10-05, 0d
    Project Plan due :milestone, m2, 2026-10-19, 0d
    Requirement Specification Report due :milestone, m3, 2026-11-02, 0d
    Requirement Analysis Report due :milestone, m4, 2026-11-23, 0d
    Software Design Report due :milestone, m5, 2026-12-21, 0d
    Software Test Report due :milestone, m6, 2026-12-28, 0d
    Code freeze :milestone, m10, 2026-12-24, 0d
    Codebase due :milestone, m7, 2026-12-24, 0d
    Demo due :milestone, m8, 2026-12-25, 0d
    Presentation due :milestone, m9, 2026-12-28, 0d
```

**Schedule consistency check:**  
The activity dates satisfy the Section 5.1 dependencies. The estimated codebase integration finishes on 23 December, one day before the code freeze and codebase deadline on 24 December, demo preparation on 25 December, and the final presentation on 28 December, in line with the course milestones. The documentation package is planned to be complete by 26 December, before the Software Test Report deadline on 28 December. Dates of completed work follow the merge history of the project repository, with work that was merged together spread over the preceding days.

---

## 6. Risks

### 6.1 Risk Impact / Probability Chart

| Risk ID | Risk description | Probability (1–5) | Impact (1–5) | Risk score (P × I) | Affected WBS activity ID(s) |
|---|---|---|---|---|---|
| R-01 | Requirements or optional-feature scope changes may create rework and reduce time available for committed deliverables. | 3 | 3 | 9 | WBS-19.1 |
| R-02 | Inconsistent data contracts or schema assumptions between feature branches may delay integration or cause defects. | 3 | 3 | 9 | WBS-2.1, WBS-11.1, WBS-20.1 |
| R-03 | Generative AI service availability, quotas, latency, or inconsistent responses may prevent reliable recipe generation. | 3 | 5 | 15 | WBS-11.1, WBS-11.2, WBS-12.1 |
| R-04 | CI/CD, container, database, or environment configuration problems may block a reproducible build or deployment. | 2 | 4 | 8 | WBS-1.1, WBS-2.1, WBS-20.1 |
| R-05 | Authentication, household isolation, or role-permission defects may expose or allow unauthorized changes to household data. | 2 | 4 | 8 | WBS-4.1, WBS-4.2, WBS-5.1, WBS-6.2 |
| R-06 | Incorrect or duplicate ingredient deductions may leave inventory inconsistent after recipe approval or a retried operation. | 1 | 5 | 5 | WBS-12.2, WBS-13.1, WBS-13.2 |
| R-07 | Receipt image quality or vision-service extraction errors may produce incomplete or incorrect candidate ingredients. | 4 | 4 | 16 | WBS-9.1, WBS-9.2, WBS-9.3 |
| R-08 | Underestimated implementation effort or late integration may put the 24 December codebase deadline and final deliverables at risk. | 4 | 5 | 20 | WBS-3.1–18.2, WBS-19.1–22.1 |
| R-09 | Exam periods and other academic commitments may substantially reduce team members' available project time. | 5 | 3 | 15 | WBS-1.1–24.1 |

| Impact ↓ / Probability → | 1 (Very low) | 2 (Low) | 3 (Medium) | 4 (High) | 5 (Very high) |
|---|---|---|---|---|---|
| **1 — Very low** | — | — | — | — | — |
| **2 — Low** | — | — | — | — | — |
| **3 — Medium** | — | — | R-01, R-02 | — | R-09 |
| **4 — High** | — | R-04, R-05 | — | R-07 | — |
| **5 — Very high** | R-06 | — | R-03 | R-08 | — |

### 6.2 Risk Mitigation / Aversion Plan

| Risk ID | Related WBS activity ID(s) | Mitigation / avoidance strategy | Responsible member | Contingency if risk occurs |
|---|---|---|---|---|
| R-01 | WBS-19.1 | Use Scrum's iterative planning and review practices to adapt to changing requirements. | Erdem Toruk, Eren Söylemez | Reprioritize the backlog at the next planning/review, defer lower-priority scope if needed, and communicate any impact on committed deliverables or milestones. |
| R-02 | WBS-2.1, WBS-11.1, WBS-20.1 | Agree on shared data models, API contracts, and error formats before parallel implementation; review changes and integrate small increments regularly. | Eren Söylemez, Ahmet Yasir Göktepe | Align affected branches on one contract, add or update migration/adapter code, and prioritize the affected end-to-end flow for integration. |
| R-03 | WBS-11.1, WBS-11.2, WBS-12.1 | Keep the AI providers behind a small service boundary with Groq as the primary and Google Gemini as the backup provider; validate and normalize returned data, handle timeouts and quota errors explicitly, and test with representative fixtures. Do not apply inventory changes based on an unreviewed or failed AI response. | Eren Söylemez | Show a clear unavailable/error state and retain a sample or manually entered recipe path for demo/testing; continue development against fixtures until service access returns. |
| R-04 | WBS-1.1, WBS-2.1, WBS-20.1 | Run the CI build and checks early; document environment variables and setup steps; verify database initialization and container startup from a clean environment throughout development. | Ahmet Yasir Göktepe, Eren Söylemez | Revert to the last known working configuration, use the documented local setup for verification, and reserve integration time to repair the pipeline before codebase submission. |
| R-05 | WBS-4.1, WBS-4.2, WBS-5.1, WBS-6.2 | Enforce authentication and household authorization on backend operations, default to denying unapproved access, and test both allowed and forbidden actions for multiple households and roles. Never rely only on UI restrictions. | Mehmet Akif Ögrenir, Celal Gündoğdu | Disable or restrict the affected operation, correct authorization checks, and rerun relevant access-control tests before restoring it. |
| R-06 | WBS-12.2, WBS-13.1, WBS-13.2 | Apply deductions only after explicit approval; validate quantities and available stock; make updates atomic and safe to retry; add tests for rejection, duplicate requests, and failures during persistence. | Eren Söylemez, Erdem Toruk | Stop automated deductions for the affected flow, preserve the last consistent inventory state, reconcile affected quantities, and re-enable only after regression tests pass. |
| R-07 | WBS-9.1, WBS-9.2, WBS-9.3 | Validate image uploads, test representative receipt images, treat extraction results as untrusted candidates, and require users to review and confirm each item before inventory changes. | Eren Söylemez | Allow manual correction or entry of receipt items and continue to add only user-confirmed data; report provider failures without silently accepting results. |
| R-08 | WBS-3.1–18.2, WBS-19.1–22.1 | Review progress weekly against Section 5.3; deliver small integrated increments; keep feature tests with implementation; surface technical blockers early and protect time for integration and submission. | Erdem Toruk | Prioritize required features and acceptance criteria, defer optional scope, and agree on a recovery schedule focused on the codebase and course deadlines. |
| R-09 | WBS-1.1–27.1 | At sprint planning, account for published exam dates and academic workload; agree on realistic weekly availability, set short sprint goals, and identify backup owners for critical-path activities. | Erdem Toruk | During exam periods, focus on the highest-priority critical-path items, redistribute blocked work to available members, and replan scope and milestones promptly if capacity falls below the schedule assumption. |