# Software Engineering — Requirements Specification

## Cover Page

| Field | Details |
|---|---|
| **Course** | BLG 411E Software Engineering |
| **Report name** | Requirements Specification |
| **Project title** | BeeChef |
| **Group name / number** | Softies |
| **Group members** | Erdem Toruk 150220083, Eren Söylemez 150230045, Ahmet Yasir Göktepe 150220036, Mehmet Akif Ögrenir 150230097, Celal Gündoğdu 150230007 |
| **Instructor** | Tolga Ovatman |
| **Submission date** | 2026-12-22 |
| **Document version** | 1.4 |

---

## Change Log

| Version | Date | Section(s) affected | Change type | Description |
|---|---|---|---|---|
| 1.2 | 2026-11-15 | 3.2–3.4 Low-stock and shopping-list analysis | Updated | Low-stock logic uses the user's recipe and cooking history to identify essential ingredients and flag low stock for personalized inventory alerts. |
| 1.2 | 2026-11-17 | 3.1–3.4 Social feed and household membership analysis | Added / Updated | Added friend management, Global Feed and Friends Feed views, and household invitations limited to accepted friends. |
| 1.4 | 2026-12-22 | 2.1–2.2, 3.1–3.4 Accounts, households, recipes, shopping, and social analysis | Added / Updated | Added profile management, predefined diets, leaving a household, invitation cancellation, completed shopping trips, feed interactions, public profiles, new-post counts, and photo moderation; publishing and personal recipes no longer require household membership. |
| 1.4 | 2026-12-22 | 3.2–3.4 Scenarios and use cases | Added | Added UC-15–UC-19 and SC-15–SC-19 for profile management, post interactions, own posts, completed shopping trips, and recipe history. |
| 1.4 | 2026-12-22 | 4–5 User interface, data model, and data flow | Updated | Aligned screen descriptions, entities, and data handling with the implemented application. |

---

## 1. Introduction

BeeChef is a PWA-enabled web application for shared household inventory and meal planning. It combines ingredient and appliance tracking, receipt-based stock entry, and AI recipe suggestions tailored to available resources and dietary preferences. Users review recipes before cooking; approved meals deduct ingredients from shared stock. Cooking history and current stock guide a saved household shopping list, and completed shopping trips can restock the inventory. Global and Friends feeds let users share meals, react, comment, and discover what others are cooking, while household membership and permissions support shared kitchen management.

---

## 2. System Requirements

### 2.1 Functional Requirements

| Requirement ID | Related task ID(s) | Related deliverable ID(s) | Functional requirement | Priority | Verification |
|---|---|---|---|---|---|
| FR-01 | T-01 | D-18 | The CI/CD pipeline shall build the application and run configured checks. | Must | Submit a change; verify the pipeline reports build and check results. |
| FR-02 | T-02 | D-18 | Initialization or migration scripts shall prepare a clean PostgreSQL database with the required application schema. | Must | Run scripts on a clean PostgreSQL database; verify the schema and application access. |
| FR-03 | T-03 | D-01 | The application shall provide responsive layouts. | Must | Test representative workflows at desktop and mobile widths. |
| FR-04 | T-03 | D-01 | The application shall support installation as a PWA. | Must | Install in a supported browser; verify standalone launch. |
| FR-05 | T-03 | D-01 | The application shall make its cached shell available offline. | Must | Cache the shell, disconnect, and verify it loads. |
| FR-06 | T-04 | D-02 | The system shall allow a user to register an account. | Must | Verify valid input creates an account and invalid input is rejected. |
| FR-07 | T-04 | D-02 | The system shall accept valid sign-in credentials from registered users and reject invalid ones. | Must | Verify valid credentials start a session and invalid ones are rejected. |
| FR-08 | T-04 | D-02 | The system shall allow a signed-in user to sign out. | Must | Sign out and verify the session ends. |
| FR-09 | T-04 | D-02 | The system shall restrict protected functionality to signed-in users. | Must | Request protected functionality while signed out; verify access is denied. |
| FR-10 | T-05 | D-03 | The system shall allow an authenticated user to create a household. | Must | Create a household and verify the creator can access it. |
| FR-11 | T-05 | D-03 | The system shall allow household members to view basic household details and household Admins to update them. | Must | View and update details; verify changes persist and Member updates are denied. |
| FR-12 | T-05 | D-03 | The system shall allow household Admins to invite only accepted friends to their household. | Must | Verify accepted friends can be invited; pending, rejected, removed, and non-friends are denied in the UI and backend. |
| FR-13 | T-05 | D-03 | The system shall allow invited users to accept or decline invitations and, on acceptance, join the associated household. | Must | Accept and decline invitations; verify membership only after acceptance. |
| FR-14 | T-06 | D-04 | The system shall enforce agreed Admin and Member permissions for household operations in the UI and backend. | Must | Test allowed and denied operations for each role against the permission matrix in the UI and backend. |
| FR-15 | T-07 | D-05 | The system shall allow authorized household members to view, search, and filter household ingredient inventory. | Must | Open inventory; verify items, quantities, and units. |
| FR-16 | T-07 | D-05 | The system shall allow authorized household members to manually add, update, or remove inventory ingredients, including quantity, unit, and storage location, and create items missing from the catalog. | Must | Add, update, or remove an ingredient; verify valid quantities, units, and persistence. |
| FR-17 | T-08 | D-06 | The system shall allow authorized household members to view the household appliance list. | Must | Open the appliance list; verify current appliances. |
| FR-18 | T-08 | D-06 | The system shall allow authorized household members to manually add, update, or remove household appliances. | Must | Add, update, or remove an appliance; verify persistence and display. |
| FR-19 | T-08 | D-06 | Recipe-generation workflows shall have access to the household's current appliance list. | Must | Request recipes; verify the current appliance list is provided. |
| FR-20 | T-09 | D-07 | The system shall allow a user to submit a receipt image for item extraction. | Must | Verify supported images are accepted and invalid input is rejected. |
| FR-21 | T-09 | D-07 | The system shall extract and present potential inventory items from receipt images as candidates. | Must | Submit a receipt; verify candidates are presented for review. |
| FR-22 | T-09 | D-07 | The system shall allow users to review, correct, select, or discard extracted candidates before adding them to inventory. | Must | Edit, select, and discard candidates; verify selections are retained for confirmation. |
| FR-23 | T-09 | D-07 | The system shall add only user-confirmed receipt candidates to household inventory. | Must | Confirm candidates; verify only selected items are added. |
| FR-24 | T-10 | D-08 | The system shall allow users to save and update personal dietary preferences, predefined diets, restrictions, and allergies. | Must | Save and edit preferences and diets; verify they persist for the user. |
| FR-25 | T-11 | D-09 | The system shall generate up to three recipe suggestions for household members using household ingredients, appliances, and the dietary preferences of the selected members. | Must | Verify requests use inventory, appliances, and the selected members' preferences. |
| FR-26 | T-11 | D-09 | The system shall display suggestions returned by the recipe-generation service and tell users on other pages when generation finishes. | Must | Request recipes; verify returned suggestions are displayed and the notice appears on other pages. |
| FR-27 | T-11 | D-09 | If the primary recipe-generation provider fails, the system shall try the backup provider; if generation remains unavailable, it shall inform the user and leave household inventory unchanged. | Must | Simulate failure of one and both providers; verify fallback, feedback, and unchanged inventory. |
| FR-28 | T-12 | D-10 | The system shall display generated recipe details for user review. | Must | Open a suggestion; verify its details display. |
| FR-29 | T-12 | D-10 | The system shall allow a user to explicitly approve a generated recipe. | Must | Approve a recipe; verify approval is recorded. |
| FR-30 | T-12 | D-10 | The system shall allow a user to explicitly reject a generated recipe without deducting inventory. | Must | Reject a recipe; verify rejection is recorded and inventory unchanged. |
| FR-31 | T-13 | D-11 | On meal approval, the system shall deduct the used ingredient quantities from household inventory. | Must | Approve a meal; verify its ingredient quantities are deducted. |
| FR-32 | T-13 | D-11 | The system shall apply an approved meal's inventory deduction only once. | Must | Retry the same approval; verify ingredients are deducted only once. |
| FR-33 | T-13 | D-11 | If an approved meal's inventory deduction fails, the system shall leave inventory unchanged. | Must | Simulate deduction failure; verify no partial changes persist. |
| FR-34 | T-14 | D-12 | The system shall identify essential ingredients from the household's recipe/cooking history and tracked stock and flag quantities meeting the low-stock condition. | Must | Test qualifying quantities with different histories; verify personalized results. |
| FR-35 | T-15 | D-13 | The system shall persist one shopping list per household, and generate or regenerate it from current stock and household cooking history on request, keeping manually added and bought entries. | Must | Regenerate and verify qualifying items are added, outdated suggestions are removed, and manual and bought entries remain. |
| FR-36 | T-15 | D-13 | Authorized household members shall be able to add, mark bought, or remove saved list entries and clear the list. Removing the last entry shall delete the list atomically. | Must | Verify saved changes, access restrictions, and list deletion on removal of its last entry. |
| FR-37 | T-16 | D-14 | The system shall allow users to publish their own recipes to the Global Feed, with an optional caption and photos. | Must | Verify published meals appear globally and private recipes of other users are denied. |
| FR-38 | T-16 | D-14 | The system shall allow users to browse other users' published meals in the Global Feed. | Must | Open the Global Feed as another user; verify the meal is visible. |
| FR-39 | T-17 | D-15 | The system should allow a user to save, view, and remove favorite recipes. | Should | Save a favorite, verify it appears, then remove it. |
| FR-40 | T-18 | D-16 | The system should allow users to create, view, edit, and remove their own recipes, add a cover photo, and optionally share them with a household. | Should | Verify ownership checks for editing and removal, and that only members of the selected household can view shared recipes. |
| FR-41 | T-05 | D-03 | The system shall allow household members to view current household members. | Must | Open household membership; verify current members are displayed and non-members are denied. |
| FR-42 | T-05 | D-03 | The system shall allow household Admins to remove household members. | Must | Remove a member; verify membership ends and household access is revoked. |
| FR-43 | T-28 | D-21 | The system shall allow authenticated users to send friend requests to other registered users. | Must | Send a request; verify persistence and reject self-requests or duplicate pending/accepted relationships. |
| FR-44 | T-28 | D-21 | The system shall allow users to view their sent and received friend requests and cancel their pending sent requests. | Must | Verify both participants can see their requests, only the sender can cancel, and unrelated users cannot access them. |
| FR-45 | T-28 | D-21 | The system shall allow only a request's recipient to accept it and establish an accepted friendship. | Must | Accept as recipient; verify mutual friendship and deny responses by the sender or unrelated users. |
| FR-46 | T-28 | D-21 | The system shall allow only a request's recipient to reject it without creating a friendship. | Must | Reject as recipient; verify no friendship and deny rejection by other users. |
| FR-47 | T-28 | D-21 | The system shall allow users to view accepted friends and either participant to remove a friendship. | Must | Remove a friend; verify both lists update, new invitations and Friends Feed eligibility end, and household membership is unchanged. |
| FR-48 | T-16 | D-14 | The system shall display only accepted friends' published meals in the Friends Feed. | Must | Verify friend meals appear; pending, rejected, removed, and non-friends' meals are excluded by backend filtering. |
| FR-49 | T-04 | D-02 | The system shall allow a signed-in user to view their profile, set a profile photo, and change their username and password. | Must | Update each value; verify it persists, and that duplicate usernames and an incorrect current password are rejected. |
| FR-50 | T-05 | D-03 | The system shall allow a household Member to leave a household. | Must | Leave as a Member; verify access is revoked, household data remains, and the Admin cannot leave. |
| FR-51 | T-05 | D-03 | The system shall allow household Admins to view and cancel pending household invitations. | Must | Cancel an invitation; verify the invitee can no longer accept it and Members are denied. |
| FR-52 | T-05 | D-03 | The system shall allow household Admins to delete their household. | Must | Delete a household; verify its memberships, inventory, and shopping data are removed and Members are denied. |
| FR-53 | T-15 | D-13 | The system shall allow household members to complete a shopping trip, optionally add bought items to inventory with their quantities and storage locations, and view, reuse, or delete past trips. | Must | Complete a trip; verify stock updates once, unbought items can be kept, and the trip appears in the history. |
| FR-54 | T-16 | D-14 | The system shall allow users to like or dislike a post, comment on it, and see its reaction and comment counts. | Must | React and comment; verify each user has at most one reaction per post and counts update. |
| FR-55 | T-16 | D-14 | The system shall allow users to view, edit, and delete their own posts, and to delete their own comments and any comment under their posts. | Must | Verify authors can edit and delete, and other users are denied by the backend. |
| FR-56 | T-16 | D-14 | The system shall allow users to open another user's public profile with their posts and friendship status. | Must | Open a profile; verify posts and friendship actions display and the email address does not. |
| FR-57 | T-16 | D-14 | The system shall notify users of new posts by accepted friends with an unseen-post count that clears when the Friends Feed is opened. | Must | Publish as a friend; verify the count increases for accepted friends only and clears on opening the feed. |
| FR-58 | T-16, T-18 | D-14, D-16 | The system shall check meal post and recipe cover photos for unsuitable content before storing them, and refuse photos that cannot be checked. | Must | Submit suitable and unsuitable photos and simulate service failure; verify only approved photos are stored. |
| FR-59 | T-12 | D-10 | The system shall allow users to view their undecided suggestions and the history of recipes they requested and cooked, filter the history by tag, remove history entries, and cook a past recipe again. | Must | Approve a recipe; verify it appears in the history and that cooking it again creates a new suggestion to approve. |

### 2.2 Non-functional Requirements

| Requirement ID | Quality attribute | Non-functional requirement | Applies to | Verification / measurement |
|---|---|---|---|---|
| NFR-01 | Security | The system shall authenticate users with JWT, enforce household role-based permissions, limit repeated sign-in, account, upload, and AI requests, filter instruction-override attempts in recipe requests, and prevent unauthorized access to household and personal preference data. | Whole system | Test authenticated and unauthenticated requests and verify that each household role can access only permitted operations and data and that excessive requests are refused. |
| NFR-02 | Performance | Under normal expected usage, at least 95% of common non-AI actions shall complete within 2 seconds. | FR-11, FR-15–FR-16 | Measure response times for representative non-AI user flows under normal expected usage and verify that at least 95% complete within 2 seconds. |
| NFR-03 | Usability | The system shall provide a responsive experience optimized for desktop and mobile use, with clear workflows for inventory management, recipe review, and shopping lists. | FR-03, FR-15–FR-16, FR-28, FR-35–FR-36, FR-53 | Walk through representative tasks on desktop and mobile and collect usability feedback from intended users. |
| NFR-04 | Reliability | The system shall handle failures or unavailable responses from receipt-scanning, recipe-generation, and photo-moderation APIs without silently applying incorrect inventory changes, and shall allow failed operations to be retried. | FR-20–FR-23, FR-27, FR-31–FR-33, FR-58 | Simulate API errors and verify that users receive clear feedback, inventory remains consistent, and failed operations can be retried. |

**Non-functional requirement notes:**  
The 2-second performance target applies to common non-AI actions.

---

## 3. Use Cases

### 3.1 User Types

| User Type ID | User Type | Description | Goals | Related Requirement ID(s) |
|---|---|---|---|---|
| UT-01 | Unauthenticated User | A visitor who is not signed in. | Access the landing page and register or sign in. | FR-06–FR-09 |
| UT-02 | Authenticated User | A signed-in user; household roles grant additional permissions. | Create or join households, manage their profile, preferences, friendships, favorites, and personal recipes, publish meals, and browse and interact with both feeds. | FR-10, FR-13, FR-24, FR-37–FR-40, FR-43–FR-49, FR-54–FR-58 |
| UT-03 | Household Member | A signed-in user who joins a household by accepting an invitation. | Use shared household features under agreed Member permissions, leave the household, and inherit authenticated-user capabilities. | FR-13–FR-41, FR-43–FR-50, FR-53–FR-59 |
| UT-04 | Household Admin | A signed-in user who creates and administers a household. | Use all Member capabilities except leaving, change or delete the household, manage members and invitations, and invite accepted friends. | FR-10–FR-12, FR-14–FR-49, FR-51–FR-59 |
| UT-05 | AI Recipe Generation API | External AI services, one primary and one backup, receiving applicable household ingredients, appliances, and member dietary preferences. | Generate and return recipe suggestions for user review. | FR-25–FR-27 |
| UT-06 | Receipt API | An external image-processing service that reads uploaded receipts. | Return potential inventory items as candidates for user review. | FR-20–FR-23 |
| UT-07 | Photo Moderation API | An external AI service that checks uploaded meal and recipe photos. | Return whether a photo is suitable for sharing. | FR-58 |

**Role Distinctions:**  
Protected functionality requires sign-in. The recipe-generation, receipt-scanning, and photo-moderation APIs are external actors.

### 3.2 User Scenarios

#### Personas

| Persona ID | Persona name | User type ID | Goals | Constraints |
|---|---|---|---|---|
| P-01 | Alex | UT-01, UT-02, UT-04 | Creates a household, manages its resources and members, and invites accepted friends. | Needs clear role controls, friendship status, and reliable household updates. |
| P-02 | Maya | UT-02, UT-03 | Accepts an invitation and uses household features, including inventory, recipes, and shopping, and shares meals. | Needs accurate shared stock, review before receipt items are added, and recipe suggestions that reflect her preferences. |
| P-03 | Omar | UT-01, UT-02 | Signs in, manages friendships, and browses and interacts with Global and Friends Feeds. | Needs clear request status, feed filtering by accepted friendship, and notice of new friend posts. |

#### Scenario Narratives

**SC-01 — Install and Open BeeChef on a Mobile Device**  
**Persona:** P-01 — Alex  
**Related requirements:** FR-03–FR-05

Alex installs BeeChef as a PWA on his phone. Once its shell is cached, he opens it offline.

**SC-02 — Manage Account Access**  
**Persona:** P-01 — Alex  
**Related requirements:** FR-06–FR-09

Alex registers, signs in, and signs out. BeeChef validates registration and credentials, maintains his session, and blocks protected features after sign-out.

**SC-03 — Manage a Household**  
**Personas:** P-01 — Alex; P-02 — Maya  
**Related requirements:** FR-10–FR-14, FR-41–FR-42, FR-50–FR-52

Alex creates and updates a household, invites his accepted friend Maya, cancels an unanswered invitation, and views or removes members. Maya accepts and joins as a Member and may later leave. Alex can delete the household. BeeChef enforces household permissions and rejects non-friend invitations.

**SC-04 — View and Update Inventory**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-14–FR-16

Maya views household ingredients, then manually adds, updates, or removes an item. BeeChef validates quantities and units and saves permitted changes.

**SC-05 — View and Update Appliances**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-14, FR-17–FR-19

Maya views and updates the household appliance list. BeeChef saves the change and provides the current list to recipe-generation requests.

**SC-06 — Add Confirmed Receipt Items**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-14, FR-20–FR-23

Maya submits a receipt image, reviews and corrects or discards extracted candidates, then confirms her selection. BeeChef adds only confirmed items to inventory.

**SC-07 — Save Dietary Preferences**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-24

Maya saves dietary preferences, predefined diets, restrictions, and allergies to her account for recipe requests.

**SC-08 — Get Recipe Suggestions**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-19, FR-24–FR-27

Maya selects the household members she cooks for and requests recipes using applicable household and preference data. BeeChef sends this data to the generation service, falls back to the backup service when needed, and displays up to three suggestions, or reports service failure without changing inventory.

**SC-09 — Review a Suggested Recipe**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-28–FR-33

Maya reviews and may edit a suggestion, then approves or rejects it. Approval deducts required ingredients once and discards the other suggestions; rejection or a failed deduction leaves inventory unchanged.

**SC-10 — Manage the Shopping List**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-34–FR-36

Maya opens the saved household shopping list or generates one from low stock and cooking history. She adds or removes items and marks bought ones.

**SC-11 — Publish and Browse Global and Friends Feeds**  
**Personas:** P-02 — Maya; P-03 — Omar  
**Related requirements:** FR-37–FR-38, FR-48, FR-57–FR-58

Maya publishes a meal with photos to the Global Feed after BeeChef checks the photos. Omar sees it there and, if they are accepted friends, in his Friends Feed, where a count announces the new post. Removing their friendship excludes her meals from his Friends Feed.

**SC-12 — Manage Favorite Recipes**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-39

Maya saves a recipe as a favorite, views it later, and removes it when no longer needed.

**SC-13 — Manage Personal Recipes**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-40, FR-58

Maya creates a personal recipe with an optional cover photo, then views, edits, or removes it. She may share it with her household.

**SC-14 — Manage Friendships**  
**Personas:** P-01 — Alex; P-02 — Maya  
**Related requirements:** FR-43–FR-47

Alex sends Maya a friend request and can cancel it while it is pending. Maya reviews and accepts or rejects it; acceptance adds them to each other's friend lists. Either can remove the friendship without changing household membership.

**SC-15 — Manage Profile and Account**  
**Persona:** P-01 — Alex  
**Related requirements:** FR-49

Alex opens his profile, sets a profile photo, and changes his username or password in account settings. BeeChef rejects usernames already in use and an incorrect current password.

**SC-16 — Interact with Posts**  
**Persona:** P-03 — Omar  
**Related requirements:** FR-54–FR-56

Omar likes Maya's post, writes a comment, and opens her profile to see her other posts. He can change or remove his reaction and delete his comment.

**SC-17 — Manage Own Posts**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-55, FR-58

Maya opens her posts from her profile, changes a caption, replaces a photo, or deletes a post. BeeChef checks new photos before saving them.

**SC-18 — Complete a Shopping Trip**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-53

Maya marks the items she bought and completes the trip. BeeChef adds the selected items to inventory and stores the trip, which she can later reuse for a new list.

**SC-19 — Cook a Past Recipe Again**  
**Persona:** P-02 — Maya  
**Related requirements:** FR-59

Maya opens her recipe history, filters it by tag, and chooses to cook a recipe again. BeeChef creates a new suggestion for her to approve.

#### User Stories Linked to the Project Plan

| Scenario ID | WBS activity ID | User story | Related requirement ID(s) |
|---|---|---|---|
| SC-01 | WBS-3.1 | As a BeeChef user, I want a responsive layout for desktop and mobile. | FR-03 |
| SC-01 | WBS-3.2 | As a BeeChef user, I want to install the app and open its cached shell offline. | FR-04–FR-05 |
| SC-02 | WBS-4.1 | As a visitor, I want to register or sign in to access my account's features. | FR-06–FR-07 |
| SC-02 | WBS-4.2 | As a signed-in user, I want secure sessions and sign-out to protect my account. | FR-07–FR-09 |
| SC-03 | WBS-5.1 | As an authenticated user, I want to create a household, maintain its details, and delete it when it is no longer needed. | FR-10–FR-11, FR-52 |
| SC-03 | WBS-5.2 | As a household user, I want to invite accepted friends, cancel pending invitations, or accept a household invitation. | FR-12–FR-13, FR-51 |
| SC-03 | WBS-5.3 | As a household user, I want to view members, leave a household, or, as an Admin, remove a member to manage household membership. | FR-41–FR-42, FR-50 |
| SC-03–SC-06, SC-08–SC-10, SC-18 | WBS-6.2 | As a household user, I want role-based permissions enforced for household data and operations. | FR-14 |
| SC-04 | WBS-7.1 | As a household member, I want to view and update ingredient inventory to keep stock current. | FR-15–FR-16 |
| SC-04 | WBS-7.2 | As a household member, I want quantity and unit validation for consistent inventory updates. | FR-16 |
| SC-05 | WBS-8.1 | As a household member, I want to view and update the appliance list to reflect available equipment. | FR-17–FR-18 |
| SC-05, SC-08 | WBS-8.2 | As a recipe requester, I want suggestions to use current household appliances. | FR-19, FR-25 |
| SC-06 | WBS-9.1 | As a household member, I want to submit a receipt image for item extraction. | FR-20 |
| SC-06 | WBS-9.3 | As a household member, I want to review, correct, and confirm receipt items before adding them. | FR-22–FR-23 |
| SC-07 | WBS-10.1 | As a user, I want to save and update my dietary preferences and restrictions. | FR-24 |
| SC-07 | WBS-10.3 | As a user, I want to choose predefined diets so that recipe suggestions follow them. | FR-24 |
| SC-08 | WBS-11.2 | As a household user, I want context-based recipe suggestions to find suitable meals. | FR-25–FR-27 |
| SC-09 | WBS-12.1 | As a household user, I want to review a suggested recipe before deciding to prepare it. | FR-28 |
| SC-09 | WBS-12.2 | As a household user, I want my approval or rejection recorded before stock changes. | FR-29–FR-30 |
| SC-09 | WBS-13.2 | As a household user, I want approved recipes to deduct ingredients once without partial updates on failure. | FR-31–FR-33 |
| SC-10 | WBS-14.2 | As a household member, I want low-stock ingredients identified for replenishment. | FR-34 |
| SC-10 | WBS-15.1 | As a household member, I want to reopen and manage my household's saved shopping list. | FR-35–FR-36 |
| SC-10 | WBS-15.2 | As a household member, I want qualifying low-stock items added to the shopping list. | FR-34–FR-35 |
| SC-11 | WBS-16.1 | As a user, I want to publish meals with checked photos to the Global Feed. | FR-37, FR-58 |
| SC-11 | WBS-16.2 | As a user, I want to browse all shared meals or only accepted friends' meals. | FR-38, FR-48 |
| SC-11 | WBS-16.3 | As a user, I want to notice new posts by my friends. | FR-57 |
| SC-12 | WBS-17.1 | As a user, I want to save and remove favorite recipes. | FR-39 |
| SC-12 | WBS-17.2 | As a user, I want to view my favorites later. | FR-39 |
| SC-13 | WBS-18.1 | As a user, I want to create and edit personal recipes and optionally share them with my household. | FR-40, FR-58 |
| SC-13 | WBS-18.2 | As a user, I want to view and remove my personal recipes. | FR-40 |
| SC-14 | WBS-23.1 | As a user, I want to send, view, and cancel friend requests and accept or reject received requests. | FR-43–FR-46 |
| SC-14 | WBS-23.2 | As a user, I want to view and remove accepted friends. | FR-47 |
| SC-15 | WBS-4.3 | As a signed-in user, I want to manage my profile photo, username, and password to keep my account up to date. | FR-49 |
| SC-16 | WBS-16.3 | As a user, I want to like, dislike, and comment on posts and open their authors' profiles. | FR-54–FR-56 |
| SC-17 | WBS-16.3 | As a user, I want to edit and delete the posts I published. | FR-55, FR-58 |
| SC-18 | WBS-15.1 | As a household member, I want to complete a shopping trip, add bought items to inventory, and reuse past trips. | FR-53 |
| SC-19 | WBS-12.1 | As a household user, I want to find recipes I cooked before and cook them again. | FR-59 |

### 3.3 Use Case Diagrams

#### 3.3.1 Whole-System Use Case Diagram

```mermaid
flowchart LR
    Guest["Unauthenticated User"]
    User["Authenticated User"]
    Member["Household Member"]
    Admin["Household Admin"]
    Admin -.->|inherits| Member
    Member -.->|inherits| User
    subgraph BeeChef["BeeChef"]
        direction TB
        PWA(["Install and open PWA"])
        Register(["Register"])
        SignIn(["Sign in"])
        SignOut(["Sign out"])
        Profile(["Manage profile"])
        CreateHome(["Create household"])
        JoinHome(["Join household"])
        Preferences(["Set dietary preferences and diets"])
        BrowseFeed(["Browse Global Feed"])
        FriendsFeed(["Browse Friends Feed"])
        Interact(["React and comment"])
        ManagePosts(["Manage own posts"])
        ViewProfile(["View user profile"])
        Friends(["Manage friendships"])
        Favorites(["Manage favorites"])
        OwnRecipes(["Manage personal recipes"])
        ViewInventory(["View inventory"])
        UpdateInventory(["Update inventory item"])
        ViewAppliances(["View appliances"])
        UpdateAppliances(["Update appliance"])
        ScanReceipt(["Process receipt"])
        ExtractItems(["Extract receipt items"])
        ReviewItems(["Review receipt candidates"])
        ConfirmItems(["Add confirmed items"])
        GetRecipes(["Get recipe suggestions"])
        ReviewRecipe(["Review recipe"])
        EditRecipe(["Edit recipe"])
        ApproveRecipe(["Approve recipe"])
        RejectRecipe(["Reject recipe"])
        History(["View history and cook again"])
        ShoppingList(["Manage shopping list"])
        CompleteTrip(["Complete shopping trip"])
        PublishMeal(["Publish meal"])
        CheckPhotos(["Check photos"])
        LeaveHome(["Leave household"])
        UpdateHome(["Update household"])
        DeleteHome(["Delete household"])
        Invite(["Invite accepted friend"])
        CancelInvite(["Cancel invitation"])
        ViewMembers(["View members"])
        RemoveMember(["Remove member"])
        DeductStock(["Deduct ingredients"])
        LowStock(["Find low-stock items"])
    end

    ReceiptAPI["Receipt API"]
    RecipeAPI["Recipe API"]
    ModerationAPI["Photo Moderation API"]

    Guest --> PWA
    Guest --> Register
    Guest --> SignIn
    User --> SignOut
    User --> Profile
    User --> CreateHome
    User --> JoinHome
    User --> Preferences
    User --> BrowseFeed
    User --> FriendsFeed
    User --> Interact
    User --> ManagePosts
    User --> ViewProfile
    User --> Friends
    User --> Favorites
    User --> OwnRecipes
    User --> PublishMeal
    Member --> ViewInventory
    Member --> UpdateInventory
    Member --> ViewAppliances
    Member --> UpdateAppliances
    Member --> ScanReceipt
    Member --> GetRecipes
    Member --> ReviewRecipe
    Member --> ApproveRecipe
    Member --> RejectRecipe
    Member --> History
    Member --> ShoppingList
    Member --> CompleteTrip
    Member --> ViewMembers
    Member --> LeaveHome
    Admin --> UpdateHome
    Admin --> DeleteHome
    Admin --> Invite
    Admin --> CancelInvite
    Admin --> RemoveMember
    ScanReceipt --> ReceiptAPI
    GetRecipes --> RecipeAPI
    CheckPhotos --> ModerationAPI
    ScanReceipt -.->|«include»| ExtractItems
    ScanReceipt -.->|«include»| ReviewItems
    ConfirmItems -.->|«extend»: confirmed selection| ScanReceipt
    EditRecipe -.->|«extend»: edit selected| ReviewRecipe
    ApproveRecipe -.->|«extend»: approve selected| ReviewRecipe
    RejectRecipe -.->|«extend»: reject selected| ReviewRecipe
    ApproveRecipe -.->|«include»| DeductStock
    ShoppingList -.->|«include»| LowStock
    CompleteTrip -.->|«extend»: bought items| ShoppingList
    CheckPhotos -.->|«extend»: photos attached| PublishMeal
    CheckPhotos -.->|«extend»: photos added| ManagePosts
    CheckPhotos -.->|«extend»: cover photo added| OwnRecipes
```

**Functionality covered:** T-03–T-18, T-28 / FR-03–FR-59 / UC-01–UC-19

**Whole-system diagram notes:**  
The diagram shows BeeChef's actors, system boundary, and use cases. Household roles inherit the capabilities of the roles below them, except that an Admin cannot leave the household.

#### 3.3.2 Application Access and Authentication

```mermaid
flowchart LR
    Guest["Unauthenticated User"]
    User["Authenticated User"]

    subgraph System["BeeChef"]
        PWA(["Install and open PWA"])
        Register(["Register"])
        SignIn(["Sign in"])
        SignOut(["Sign out"])
        Profile(["Manage profile"])
    end

    Guest --> PWA
    Guest --> Register
    Guest --> SignIn
    User --> SignOut
    User --> Profile
```

**Functionality covered:** T-03–T-04 / FR-03–FR-09, FR-49 / UC-01–UC-02, UC-15

#### 3.3.3 Household Creation and Membership

```mermaid
flowchart LR
    User["Authenticated User"]
    Member["Household Member"]
    Admin["Household Admin"]

    subgraph System["BeeChef"]
        CreateHome(["Create household"])
        JoinHome(["Join household"])
        LeaveHome(["Leave household"])
        UpdateHome(["Update household"])
        DeleteHome(["Delete household"])
        Invite(["Invite accepted friend"])
        CancelInvite(["Cancel invitation"])
        ViewMembers(["View members"])
        RemoveMember(["Remove member"])
    end

    Member -.->|inherits| User
    Admin -.->|inherits| Member
    User --> CreateHome
    User --> JoinHome
    Member --> ViewMembers
    Member --> LeaveHome
    Admin --> UpdateHome
    Admin --> DeleteHome
    Admin --> Invite
    Admin --> CancelInvite
    Admin --> RemoveMember
```

**Functionality covered:** T-05–T-06 / FR-10–FR-14, FR-41–FR-42, FR-50–FR-52 / UC-03  
**Diagram notes:** Household Admin inherits Household Member capabilities except leaving, and can manage household details, invitations, and membership.

#### 3.3.4 Recipe Planning and Preparation

```mermaid
flowchart LR
    User["Authenticated User"]
    Member["Household Member"]
    RecipeAPI["Recipe API"]

    subgraph System["BeeChef"]
        Preferences(["Set dietary preferences and diets"])
        GetRecipes(["Get recipe suggestions"])
        ReviewRecipe(["Review recipe"])
        EditRecipe(["Edit recipe"])
        ApproveRecipe(["Approve recipe"])
        RejectRecipe(["Reject recipe"])
        History(["View history and cook again"])
        DeductStock(["Deduct ingredients"])
    end

    Member -.->|inherits| User
    User --> Preferences
    Member --> GetRecipes
    GetRecipes --> RecipeAPI
    Member --> ReviewRecipe
    Member --> ApproveRecipe
    Member --> RejectRecipe
    Member --> History
    EditRecipe -.->|«extend»: edit selected| ReviewRecipe
    ApproveRecipe -.->|«extend»: approve selected| ReviewRecipe
    RejectRecipe -.->|«extend»: reject selected| ReviewRecipe
    ApproveRecipe -.->|«include»| DeductStock
```

**Functionality covered:** T-08, T-10–T-13 / FR-19, FR-24–FR-33, FR-59 / UC-07–UC-09, UC-19  
**Diagram notes:** Suggestions use household appliances and the saved dietary preferences of the selected members. Approval deducts ingredients once; rejection leaves inventory unchanged.

#### 3.3.5 Social Feeds and Friendships

```mermaid
flowchart LR
    User["Authenticated User"]
    ModerationAPI["Photo Moderation API"]

    subgraph System["BeeChef"]
      BrowseFeed(["Browse Global Feed"])
      FriendsFeed(["Browse Friends Feed"])
      Interact(["React and comment"])
      ManagePosts(["Edit and delete own posts"])
      ViewProfile(["View user profile"])
      Requests(["Send, view, and cancel friend requests"])
      Respond(["Accept or reject friend request"])
      Friends(["View and remove friends"])
      PublishMeal(["Publish meal"])
      CheckPhotos(["Check photos"])
    end

    User --> BrowseFeed
    User --> FriendsFeed
    User --> Interact
    User --> ManagePosts
    User --> ViewProfile
    User --> Requests
    User --> Respond
    User --> Friends
    User --> PublishMeal
    CheckPhotos -.->|«extend»: photos attached| PublishMeal
    CheckPhotos -.->|«extend»: photos added| ManagePosts
    CheckPhotos --> ModerationAPI
```

  **Functionality covered:** T-16, T-28 / FR-37–FR-38, FR-43–FR-48, FR-54–FR-58 / UC-11, UC-14, UC-16–UC-17  
  **Diagram notes:** Only recipients respond to requests. Photos are stored only after they are approved. The Friends Feed includes only accepted friends' meals and clears the new-post count when opened; removing a friendship does not change household membership.

#### 3.3.6 Favorite and User-Created Recipes

```mermaid
flowchart LR
    User["Authenticated User"]
    ModerationAPI["Photo Moderation API"]

    subgraph System["BeeChef"]
        Favorites(["Manage favorites"])
        OwnRecipes(["Manage personal recipes"])
        CheckPhotos(["Check photos"])
    end

    User --> Favorites
    User --> OwnRecipes
    CheckPhotos -.->|«extend»: cover photo added| OwnRecipes
    CheckPhotos --> ModerationAPI
```

**Functionality covered:** T-17–T-18 / FR-39–FR-40, FR-58 / UC-12–UC-13  
**Diagram notes:** Covers the personal recipe features. Personal recipes can optionally be shared with a household.

#### 3.3.7 Household Inventory and Receipt Intake

```mermaid
flowchart LR
    Member["Household Member"]
    Admin["Household Admin"]
    ReceiptAPI["Receipt API"]

    subgraph System["BeeChef"]
        ViewInventory(["View inventory"])
        UpdateInventory(["Update inventory item"])
        ViewAppliances(["View appliances"])
        UpdateAppliances(["Update appliance"])
        ProcessReceipt(["Process receipt"])
        SubmitReceipt(["Submit receipt"])
        ExtractItems(["Extract items"])
        ReviewItems(["Review items"])
        ConfirmItems(["Add confirmed items"])
    end

    Admin -.->|inherits| Member
    Member --> ViewInventory
    Member --> UpdateInventory
    Member --> ViewAppliances
    Member --> UpdateAppliances
    Member --> ProcessReceipt
    ReceiptAPI --> ExtractItems
    Member --> ReviewItems
    Member --> ConfirmItems
    ProcessReceipt -.->|«include»| SubmitReceipt
    ProcessReceipt -.->|«include»| ExtractItems
    ProcessReceipt -.->|«include»| ReviewItems
    ConfirmItems -.->|«extend»: confirmed selection| ProcessReceipt
```

**Functionality covered:** T-06–T-09 / FR-14–FR-23 / UC-04–UC-06  
**Diagram notes:** Authorized household members manage inventory and appliances. Only receipt candidates they confirm are added to inventory.

#### 3.3.8 Low-Stock Items and Shopping List

```mermaid
flowchart LR
    Member["Household Member"]

    subgraph System["BeeChef"]
        LowStock(["Find low-stock items"])
        ShoppingList(["Manage shopping list"])
        CompleteTrip(["Complete shopping trip"])
        UpdateInventory(["Update inventory item"])
    end

    Member --> ShoppingList
    Member --> CompleteTrip
    ShoppingList -.->|«include»| LowStock
    CompleteTrip -.->|«extend»: bought items| ShoppingList
    UpdateInventory -.->|«extend»: add bought items| CompleteTrip
```

**Functionality covered:** T-14–T-15 / FR-34–FR-36, FR-53 / UC-10, UC-18  
**Diagram notes:** Generated low-stock items form a saved household list that members can manage. Completing a trip can add bought items to inventory.

### 3.4 Use Cases

**Common exception and cancellation rules:**

- If loading or saving fails, the system reports the failure, does not claim success, and retains the relevant saved data. Use-case-specific exceptions are listed below.
- If the actor cancels before submitting or confirming an operation, that operation makes no stored changes; previously completed operations remain saved.

#### 3.4.1 Use Case Coverage Matrix

| Project Plan task ID | Functional requirement ID(s) | Use case ID(s) | Scenario ID(s) |
|---|---|---|---|
| T-01 | FR-01 | — | — |
| T-02 | FR-02 | — | — |
| T-03 | FR-03–FR-05 | UC-01 | SC-01 |
| T-04 | FR-06–FR-09, FR-49 | UC-02, UC-15 | SC-02, SC-15 |
| T-05 | FR-10–FR-13, FR-41–FR-42, FR-50–FR-52 | UC-03 | SC-03 |
| T-06 | FR-14 | UC-03–UC-06, UC-08–UC-10, UC-18 | SC-03–SC-06, SC-08–SC-10, SC-18 |
| T-07 | FR-15–FR-16 | UC-04 | SC-04 |
| T-08 | FR-17–FR-19 | UC-05, UC-08 | SC-05, SC-08 |
| T-09 | FR-20–FR-23 | UC-06 | SC-06 |
| T-10 | FR-24 | UC-07–UC-08 | SC-07–SC-08 |
| T-11 | FR-25–FR-27 | UC-08 | SC-08 |
| T-12 | FR-28–FR-30, FR-59 | UC-09, UC-19 | SC-09, SC-19 |
| T-13 | FR-31–FR-33 | UC-09 | SC-09 |
| T-14 | FR-34 | UC-10 | SC-10 |
| T-15 | FR-35–FR-36, FR-53 | UC-10, UC-18 | SC-10, SC-18 |
| T-16 | FR-37–FR-38, FR-48, FR-54–FR-58 | UC-11, UC-16–UC-17 | SC-11, SC-16–SC-17 |
| T-17 | FR-39 | UC-12 | SC-12 |
| T-18 | FR-40, FR-58 | UC-13 | SC-13 |
| T-19–T-27 | — | — | — |
| T-28 | FR-43–FR-47 | UC-14 | SC-14 |

T-01 (CI/CD configuration), T-02 (database initialization), and T-19–T-27 (documentation and delivery) are internal project activities, not user-goal use cases.

#### 3.4.2 UC-01 — Install BeeChef PWA

| Field | Description |
|---|---|
| **Use case ID** | UC-01 |
| **Use case name** | Install BeeChef PWA |
| **Goal** | Use BeeChef on mobile and open its cached shell offline. |
| **Actor(s)** | UT-01 — Unauthenticated User |
| **Related Project Plan task(s)** | T-03 |
| **Related functional requirement(s)** | FR-03–FR-05 |

**Pre-condition(s):**  
BeeChef is online; the user has a supported mobile browser.

**Main success flow:**

1. **Actor:** Opens BeeChef in a mobile browser.
2. **System:** Displays a responsive layout.
3. **Actor:** Installs BeeChef as a PWA.
4. **System:** Installs the app and caches its shell.
5. **Actor:** Disconnects from the network and opens the app.
6. **System:** Loads the cached shell.

**Alternative flows:**

- **A1 — Continue in the browser (branches from step 3):**
  1. The actor skips installation and continues in the browser.
  2. BeeChef retains its responsive layout, and supported browsers still cache the shell after the first visit.

**Exception:**

None specified.

**Post-condition(s):**  
The installed app loads its cached shell offline. BeeChef remains available in the responsive browser while online.

#### 3.4.3 UC-02 — Manage Account Access

| Field | Description |
|---|---|
| **Use case ID** | UC-02 |
| **Use case name** | Manage Account Access |
| **Goal** | Register, sign in, and sign out of BeeChef. |
| **Actor(s)** | UT-01 — Unauthenticated User; UT-02 — Authenticated User |
| **Related Project Plan task(s)** | T-04 |
| **Related functional requirement(s)** | FR-06–FR-09 |

**Pre-condition(s):**  
The actor can access BeeChef; signing out requires an active session.

**Main success flow:**

1. **Actor:** Opens account access and chooses registration.
2. **System:** Displays the registration form.
3. **Actor:** Enters and submits the required information.
4. **System:** Validates the input and creates the account.
5. **System:** Starts a session automatically and opens Recipe Generation.
6. **Actor:** Later selects Log out in account settings.
7. **System:** Ends the session, returns to login, and blocks access to protected features.

**Alternative flows:**

- **A1 — Existing account (branches from step 1):** The actor chooses sign-in and continues at step 5.
- **A2 — Invalid registration input (step 4):** The system reports the error, including an email or username already in use, and creates no account; the actor may correct and resubmit at step 3.
- **A3 — Invalid credentials (step 5):** The system rejects sign-in; the actor may retry at step 5 or exit.

**Exception:**

- **E1 — Account access fails (step 4 or 5):** The system reports failure. Failed registration creates no account; failed sign-in starts no session.

**Post-condition(s):**  
The account exists and the session is ended.

#### 3.4.4 UC-03 — Manage a Household

| Field | Description |
|---|---|
| **Use case ID** | UC-03 |
| **Use case name** | Manage a Household |
| **Goal** | Create and update a household, manage invitations, view or remove members, and leave or delete it. |
| **Actor(s)** | UT-02 — Authenticated User; UT-03 — Household Member; UT-04 — Household Admin |
| **Related Project Plan task(s)** | T-05, T-06 |
| **Related functional requirement(s)** | FR-10–FR-14, FR-41–FR-42, FR-50–FR-52 |

**Pre-condition(s):**  
The creator and invitee are signed in; updates, invitations, member removal, and deletion require Admin permission. Sending an invitation also requires an accepted friendship with the invitee.

**Main success flow:**

1. **Actor:** Starts household creation.
2. **System:** Displays the creation form.
3. **Actor:** Submits household details.
4. **System:** Creates the household and assigns the creator as Admin.
5. **Admin:** Updates household details and submits the changes.
6. **System:** Saves the updated details.
7. **Admin:** Selects an accepted friend and submits a household invitation.
8. **System:** Verifies Admin permission and current accepted friendship, then creates the invitation for the household and invitee.
9. **Invitee:** Opens and accepts the invitation.
10. **System:** Verifies it, adds the invitee as a Member, and confirms membership.
11. **Admin or Member:** Opens the household member list.
12. **System:** Displays the current members.
13. **Admin:** Selects a member and confirms removal.
14. **System:** Removes the member and confirms the change.

**Alternative flows:**

- **A1 — Existing household (step 1):** The Admin opens household settings and continues at step 5.
- **A2 — Decline invitation (step 9):** The invitee is not added to the household.
- **A3 — Manage existing membership (branches from step 1):** The Admin opens an existing household and continues at step 11. After step 12, the Admin may end the flow or continue at step 13 to remove a member.
- **A4 — Cancel invitation (branches from step 8):** The Admin cancels a pending invitation; the system removes it and the invitee can no longer accept it.
- **A5 — Leave household (branches from step 12):** A Member opens the member list and confirms leaving; the system ends the membership and keeps the household's data.
- **A6 — Delete household (branches from step 5):** The Admin selects delete and confirms deletion; the system deletes the household with its memberships, invitations, inventory, and shopping data.

**Exception:**

The common exception rule applies to creation, updates, invitations, member-list loading, removal, leaving, and deletion.

- **E1 — Invitation cannot be accepted (step 10):** The system reports failure and does not add the invitee.
- **E2 — Invitee is not an accepted friend, is already a member, or already has a pending invitation (step 8):** The system rejects the invitation without creating it or changing membership.
- **E3 — Admin tries to leave (A5):** The system rejects the request because each household retains its Admin.

**Post-condition(s):**  
The household, updates, invitation, and membership changes are saved.

#### 3.4.5 UC-04 — Manage Inventory

| Field | Description |
|---|---|
| **Use case ID** | UC-04 |
| **Use case name** | Manage Inventory |
| **Goal** | View, add, update, and remove household ingredients, quantities, and units. |
| **Actor(s)** | UT-03 — Household Member |
| **Related Project Plan task(s)** | T-06–T-07 |
| **Related functional requirement(s)** | FR-14–FR-16 |

**Pre-condition(s):**  
The signed-in actor belongs to the household and has inventory access.

**Main success flow:**

1. **Actor:** Opens the household inventory.
2. **System:** Displays current ingredients, quantities, and units, with search and category filters.
3. **Actor:** Selects an item, edits its quantity, unit, availability, or storage location, and submits.
4. **System:** Saves and displays the update.

**Alternative flows:**

- **A1 — Inventory is empty (step 2):** The system displays the empty state; no update is made.

- **A2 — Manual addition (step 3):** The actor picks a catalog ingredient or creates a new one and submits it with an optional quantity and unit; the system validates and saves it at step 4.

- **A3 — Remove an item (step 3):** The actor removes an item or sets its quantity to zero; the system deletes it from the inventory and updates the list.

**Exception:**

The common exception rule applies to inventory loading and updates.

**Post-condition(s):**  
The current inventory is displayed and any successful update is saved.

#### 3.4.6 UC-05 — Manage Appliances

| Field | Description |
|---|---|
| **Use case ID** | UC-05 |
| **Use case name** | Manage Appliances |
| **Goal** | View, add, update, and remove household appliances used for recipe suggestions. |
| **Actor(s)** | UT-03 — Household Member |
| **Related Project Plan task(s)** | T-06, T-08 |
| **Related functional requirement(s)** | FR-14, FR-17–FR-19 |

**Pre-condition(s):**  
The signed-in actor belongs to the household and has appliance access.

**Main success flow:**

1. **Actor:** Opens the household appliance list.
2. **System:** Displays current appliances.
3. **Actor:** Selects an appliance, changes its availability or storage location, and submits.
4. **System:** Saves the update and makes the current list available to recipe-generation workflows.

**Alternative flows:**

- **A1 — No appliances are listed (step 2):** The system displays the empty state.
- **A2 — Manual addition (step 3):** The actor picks a catalog appliance or creates a new one and submits it; the system validates and saves it at step 4.
- **A3 — Remove an appliance (step 3):** The actor removes an appliance; the system updates the list.

**Exception:**

The common exception rule applies to appliance-list loading and updates.

**Post-condition(s):**  
The current appliance list is displayed and available to recipe-generation workflows.

#### 3.4.7 UC-06 — Add Receipt Items

| Field | Description |
|---|---|
| **Use case ID** | UC-06 |
| **Use case name** | Add Receipt Items |
| **Goal** | Extract receipt items and add only those the user confirms. |
| **Actor(s)** | UT-03 — Household Member; UT-06 — Receipt API |
| **Related Project Plan task(s)** | T-06, T-09 |
| **Related functional requirement(s)** | FR-14, FR-20–FR-23 |

**Pre-condition(s):**  
The signed-in actor belongs to the household and can add inventory items.

**Main success flow:**

1. **Actor:** Submits a receipt image.
2. **System:** Stores it temporarily and sends it to the receipt-scanning service.
3. **Receipt API:** Returns item candidates.
4. **System:** Matches the candidates to catalog items and presents them for review.
5. **Actor:** Corrects names, catalog matches, quantities, units, or storage locations; selects items and confirms.
6. **System:** Adds only confirmed items to inventory and reports the result.

**Alternative flows:**

- **A1 — Actor discards candidates (branches from step 5):**
  1. The actor discards candidates and confirms the remaining selection.
  2. The system adds only confirmed candidates.
- **A2 — No candidates are confirmed (branches from step 5):**
  1. The actor confirms no candidates or cancels; inventory remains unchanged.

**Exception:**

- **E1 — Invalid image (step 1 or 3):** The system rejects an unsupported file or an image that is not a readable receipt and reports that it cannot be processed.
- **E2 — Scanning fails (step 2):** The system reports failure and allows a retry; inventory is unchanged.

The common exception rule applies when confirmed items cannot be added (step 6).

**Post-condition(s):**  
Only confirmed candidates are added, and the temporary receipt image is deleted.

#### 3.4.8 UC-07 — Set Dietary Preferences

| Field | Description |
|---|---|
| **Use case ID** | UC-07 |
| **Use case name** | Set Dietary Preferences |
| **Goal** | Save dietary preferences, predefined diets, restrictions, and allergies for recipe requests. |
| **Actor(s)** | UT-02 — Authenticated User |
| **Related Project Plan task(s)** | T-10 |
| **Related functional requirement(s)** | FR-24 |

**Pre-condition(s):**  
The actor is signed in and can access personal preferences.

**Main success flow:**

1. **Actor:** Opens food preferences or diets from the profile.
2. **System:** Displays saved values, if any.
3. **Actor:** Enters or updates preferences, predefined diets, restrictions, and allergies, then submits.
4. **System:** Saves the values to the actor's account and confirms.

**Alternative flows:**

The common cancellation rule applies at step 3.

**Exception:**

The common exception rule applies when preferences cannot be saved (step 4).

**Post-condition(s):**  
Preferences are saved for recipe requests.

#### 3.4.9 UC-08 — Get Recipe Suggestions

| Field | Description |
|---|---|
| **Use case ID** | UC-08 |
| **Use case name** | Get Recipe Suggestions |
| **Goal** | Get suggestions based on household ingredients, appliances, and dietary preferences. |
| **Actor(s)** | UT-03 — Household Member; UT-05 — AI Recipe Generation API |
| **Related Project Plan task(s)** | T-08, T-10, T-11 |
| **Related functional requirement(s)** | FR-19, FR-24–FR-27 |

**Pre-condition(s):**  
The signed-in actor belongs to a household and can request recipes using household and personal data.

**Main success flow:**

1. **Actor:** Optionally selects the household members to cook for, filters, and a written request, then requests recipe suggestions.
2. **System:** Collects household ingredients, appliances, and the selected members' saved preferences and diets and sends them to the AI service.
3. **AI Recipe Generation API:** Returns suggestions.
4. **System:** Checks the suggestions against the request and displays up to three.

**Alternative flows:**

- **A1 — No suitable suggestions are returned (branches from step 4):**
  1. The service returns no suggestions that fit the request; the system informs the actor.
  2. Inventory remains unchanged.
- **A2 — Primary service is unavailable (branches from step 3):**
  1. The system sends the same request to the backup service and continues at step 4.
- **A3 — Regenerate (branches from step 4):**
  1. The actor requests new suggestions; the system replaces their undecided suggestions and avoids repeating recent meals.
- **A4 — Leave the page (branches from step 2):**
  1. The actor opens another page; generation continues, and the system shows a notice when it finishes.

**Exception:**

- **E1 — Both services fail or are unavailable (step 2 or 3):** The system reports that suggestions could not be generated; inventory is unchanged.

**Post-condition(s):**  
Returned suggestions are displayed.

#### 3.4.10 UC-09 — Review Recipe

| Field | Description |
|---|---|
| **Use case ID** | UC-09 |
| **Use case name** | Review Recipe |
| **Goal** | Review, optionally edit, and approve or reject a suggestion; approval updates inventory once. |
| **Actor(s)** | UT-03 — Household Member |
| **Related Project Plan task(s)** | T-12, T-13 |
| **Related functional requirement(s)** | FR-28–FR-33 |

**Pre-condition(s):**  
The signed-in actor belongs to the household and has a suggestion to review.

**Main success flow:**

1. **Actor:** Opens a suggestion.
2. **System:** Displays its ingredients, instructions, and relevant context.
3. **Actor:** Approves the recipe.
4. **System:** Records approval, calculates required deductions, applies them once up to the available stock, discards the other suggestions of the same request, and confirms.

**Alternative flows:**

- **A1 — Edit the suggested recipe (branches from step 2):**
  1. The actor changes ingredient quantities or units, or removes ingredients, and submits the changes.
  2. The system updates the suggestion and returns to step 2 for review.
- **A2 — Reject the recipe (branches from step 3):**
  1. The actor rejects the recipe; the system records the rejection and leaves inventory unchanged. A rejected recipe cannot be approved later.
- **A3 — Approval request is repeated (branches from step 4):**
  1. The actor retries the same approval; the system recognizes it and does not deduct again.

**Exception:**

- **E1 — Deduction fails or units are incompatible (step 4):** The system reports the reason and leaves inventory unchanged, without a partial deduction.

**Post-condition(s):**  
Approval is recorded and the final recipe's ingredient quantities are deducted once; used-up items leave the inventory.

#### 3.4.11 UC-10 — Manage Shopping List

| Field | Description |
|---|---|
| **Use case ID** | UC-10 |
| **Use case name** | Manage Shopping List |
| **Goal** | Load and manage a saved household shopping list, generated from stock and cooking history. |
| **Actor(s)** | UT-03 — Household Member |
| **Related Project Plan task(s)** | T-14, T-15 |
| **Related functional requirement(s)** | FR-34–FR-36 |

**Pre-condition(s):**  
The signed-in actor belongs to the household and can access its inventory and shopping list.

**Main success flow:**

1. **Actor:** Opens the household shopping list.
2. **System:** Loads the saved list, or displays an empty state with Generate list if none exists.
3. **Actor:** Marks an entry as bought.
4. **System:** Saves the change and displays the updated list.

**Alternative flows:**

- **A1 — Remove a shopping-list entry (branches from step 3):**
  1. The system removes the selected entry and displays the updated list; removing the last entry deletes the list.
- **A2 — Generate or regenerate (branches from step 2):**
  1. On request, the system generates items from current stock, the household's cooking history, and the low-stock condition, then saves the household list atomically, keeping manually added and bought entries.
- **A3 — Add an item (branches from step 3):**
  1. The actor picks a catalog ingredient or creates a new one; the system adds it to the list.
- **A4 — Clear the list (branches from step 3):**
  1. After confirmation, the system deletes the list and all its entries atomically.

**Exception:**

Loading, generation, or save failure is reported without changing stock or partially changing the saved list. Unauthorized household access is denied.

**Post-condition(s):**  
Saved changes remain available across app sessions.

#### 3.4.12 UC-11 — Publish and Browse Meal Feeds

| Field | Description |
|---|---|
| **Use case ID** | UC-11 |
| **Use case name** | Publish and Browse Meal Feed |
| **Goal** | Publish meals globally and browse all shared meals or accepted friends' meals. |
| **Actor(s)** | UT-02 — Authenticated User; UT-07 — Photo Moderation API |
| **Related Project Plan task(s)** | T-16 |
| **Related functional requirement(s)** | FR-37–FR-38, FR-48, FR-57–FR-58 |

**Pre-condition(s):**  
The actors are signed in; publishing requires a recipe the actor owns.

**Main success flow:**

1. **Author:** Selects one of their recipes and submits it with an optional caption and photos, which can be cropped, zoomed, and rotated.
2. **System:** Verifies ownership of the recipe, has the photos checked by the Photo Moderation API, publishes the meal to the Global Feed, notifies accepted friends, and confirms.
3. **Authenticated User:** Selects the Global Feed or Friends Feed.
4. **System:** Retrieves published meals for the selected view; the Friends Feed query includes only current accepted friends' meals, and opening it clears the new-post count.

**Alternative flows:**

- **A1 — Browse without publishing (step 1):** The authenticated user skips publishing and continues at step 3.
- **A2 — No meals are available (step 4):** The system displays an empty-feed state.
- **A3 — Switch feed (step 3):** The user selects the other view; the system retrieves its meals using the corresponding filter.

**Exception:**

The common exception rule applies to meal publishing and feed loading.

- **E1 — Photo is unsuitable or cannot be checked (step 2):** The system refuses the photo and reports the reason; no new post or photo is stored.

**Post-condition(s):**  
The meal is globally published; the selected feed displays only qualifying meals.

#### 3.4.13 UC-12 — Manage Favorites

| Field | Description |
|---|---|
| **Use case ID** | UC-12 |
| **Use case name** | Manage Favorites |
| **Goal** | Save, view, and remove favorite recipes. |
| **Actor(s)** | UT-02 — Authenticated User |
| **Related Project Plan task(s)** | T-17 |
| **Related functional requirement(s)** | FR-39 |

**Pre-condition(s):**  
The actor is signed in and can access favorites.

**Main success flow:**

1. **Actor:** Opens Favorites under Your recipes.
2. **System:** Displays saved recipes.
3. **Actor:** Opens a recipe they can access and chooses to save it as a favorite.
4. **System:** Saves it and displays the updated list.

**Alternative flows:**

- **A1 — Remove a favorite (branches from step 2):**
  1. The actor removes a recipe; the system updates the list.
- **A2 — No favorites are saved (branches from step 2):**
  1. The system displays an empty favorites state.

**Exception:**

The common exception rule applies to favorites loading and saving.

**Post-condition(s):**  
The list reflects saved or removed recipes; the original recipe is unchanged.

#### 3.4.14 UC-13 — Manage Personal Recipes

| Field | Description |
|---|---|
| **Use case ID** | UC-13 |
| **Use case name** | Manage Personal Recipes |
| **Goal** | Create, view, edit, and remove personal recipes and optionally share them with a household. |
| **Actor(s)** | UT-02 — Authenticated User; UT-07 — Photo Moderation API |
| **Related Project Plan task(s)** | T-18 |
| **Related functional requirement(s)** | FR-40, FR-58 |

**Pre-condition(s):**  
The actor is signed in; editing and removal require ownership, and sharing requires membership in the selected household.

**Main success flow:**

1. **Actor:** Opens My recipes under Your recipes.
2. **System:** Displays the actor's recipes, recipes shared with the active household, and the create option.
3. **Actor:** Chooses to create a recipe.
4. **System:** Displays the recipe form.
5. **Actor:** Enters and submits recipe information.
6. **System:** Saves it under the actor, shares it with the selected household if requested, and displays it.

**Alternative flows:**

- **A1 — View an existing recipe (branches from step 2):**
  1. The actor selects a saved recipe; the system displays its details.
- **A2 — Edit an existing recipe (branches from step 2):**
  1. The actor selects and edits a saved recipe, then submits the changes.
  2. The system saves and displays the update.
- **A3 — Remove an existing recipe (branches from step 2):**
  1. The actor removes a saved recipe; the system deletes it with its favorites and shared posts and updates the list.
- **A4 — Add a cover photo (branches from step 6):**
  1. The actor adds a photo to a recipe they own; the system has it checked and stores it only if it is suitable.

**Exception:**

The common exception rule applies to recipe loading, creation, updates, photo checks, and removal.

**Post-condition(s):**  
Personal recipes reflect successful changes.

#### 3.4.15 UC-14 — Manage Friendships

| Field | Description |
|---|---|
| **Use case ID** | UC-14 |
| **Use case name** | Manage Friendships |
| **Goal** | Send, review, and cancel friend requests, accept or reject them, and view or remove friends. |
| **Actor(s)** | UT-02 — Authenticated User, acting as sender or recipient |
| **Related Project Plan task(s)** | T-28 |
| **Related functional requirement(s)** | FR-43–FR-47 |

**Pre-condition(s):**  
Both users are registered and signed in for their respective actions. Only the recipient may respond to a pending request and only its sender may cancel it; only friendship participants may remove it.

**Main success flow:**

1. **Sender:** Searches by username, selects another registered user, and submits a friend request.
2. **System:** Validates and stores the pending request, visible to both participants.
3. **Recipient:** Opens received requests.
4. **System:** Displays the recipient's requests.
5. **Recipient:** Accepts the request.
6. **System:** Records acceptance and adds each user to the other's friend list.
7. **Either participant:** Views their friends and confirms removal of the friendship.
8. **System:** Removes the friendship from both lists and ends eligibility for new household invitations and Friends Feed inclusion.

**Alternative flows:**

- **A1 — View sent requests (step 3):** The sender opens their sent requests; the system displays the pending ones, and the sender may cancel a request.
- **A2 — Reject request (step 5):** The recipient rejects it; the system records rejection without creating a friendship.
- **A3 — View friends without removing (step 7):** The actor views the list and exits without changes.
- **A4 — Empty list (step 4 or 7):** The system displays an empty requests or friends state.

**Exception:**

The common exception and cancellation rules apply to request and friendship loading or saving.

- **E1 — Invalid or duplicate request (step 2):** Self-requests and duplicate pending or accepted relationships are rejected without creating a request.
- **E2 — Unauthorized action (step 5, step 8, or A1):** The backend denies responses by non-recipients, cancellation by non-senders, and removal by unrelated users without changing data.
- **E3 — Request is no longer pending (step 6):** The system reports its current status without creating a duplicate friendship.

**Post-condition(s):**  
Acceptance establishes a mutual friendship; rejection does not. Removal updates both friend lists, new-invitation eligibility, and Friends Feed filtering.

#### 3.4.16 UC-15 — Manage Profile and Account

| Field | Description |
|---|---|
| **Use case ID** | UC-15 |
| **Use case name** | Manage Profile and Account |
| **Goal** | View the profile, set a profile photo, and change the username or password. |
| **Actor(s)** | UT-02 — Authenticated User |
| **Related Project Plan task(s)** | T-04 |
| **Related functional requirement(s)** | FR-49 |

**Pre-condition(s):**  
The actor is signed in.

**Main success flow:**

1. **Actor:** Opens the profile.
2. **System:** Displays the profile photo and the friend, share, and household counts.
3. **Actor:** Selects and submits a profile photo.
4. **System:** Validates and saves the photo and displays the updated profile.

**Alternative flows:**

- **A1 — Change the username (branches from step 2):**
  1. The actor opens account settings and submits a new username.
  2. The system validates it, saves it, and confirms.
- **A2 — Change the password (branches from step 2):**
  1. The actor opens account settings and submits the current password and a new one.
  2. The system verifies the current password, saves the new one, and confirms.

**Exception:**

The common exception rule applies to profile loading and saving.

- **E1 — Unsupported or oversized photo (step 4):** The system rejects it and keeps the previous photo.
- **E2 — Username is invalid or already in use (A1):** The system reports the reason and keeps the previous username.
- **E3 — Current password is incorrect or the new one is unchanged (A2):** The system reports the reason and keeps the previous password.

**Post-condition(s):**  
Successful profile and account changes are saved.

#### 3.4.17 UC-16 — Interact with Posts

| Field | Description |
|---|---|
| **Use case ID** | UC-16 |
| **Use case name** | Interact with Posts |
| **Goal** | Like, dislike, or comment on posts and open other users' profiles. |
| **Actor(s)** | UT-02 — Authenticated User |
| **Related Project Plan task(s)** | T-16 |
| **Related functional requirement(s)** | FR-54–FR-56 |

**Pre-condition(s):**  
The actor is signed in and a feed, profile, or post list displays at least one post.

**Main success flow:**

1. **Actor:** Likes or dislikes a post.
2. **System:** Saves the reaction, replacing the actor's previous one, and displays the updated counts.
3. **Actor:** Opens the comments of the post.
4. **System:** Displays the comments, newest first.
5. **Actor:** Writes and submits a comment.
6. **System:** Saves the comment and updates the comment count.

**Alternative flows:**

- **A1 — Remove a reaction (branches from step 1):**
  1. The actor selects their current reaction again; the system removes it and updates the counts.
- **A2 — Delete a comment (branches from step 4):**
  1. The actor deletes their own comment or a comment under their own post; the system removes it and updates the count.
- **A3 — View a profile (branches from step 1 or 4):**
  1. The actor opens an author's profile; the system displays their name, posts, and friendship status with the available friendship actions.
- **A4 — No comments exist (step 4):** The system displays an empty comments state.

**Exception:**

The common exception rule applies to reactions, comments, and profile loading.

- **E1 — Post no longer exists (step 2 or 6):** The system reports that the post was not found and saves nothing.
- **E2 — Unauthorized deletion (A2):** The backend denies deleting other users' comments under other users' posts without changing data.

**Post-condition(s):**  
The post displays the current reactions and comments; each user has at most one reaction per post.

#### 3.4.18 UC-17 — Manage Own Posts

| Field | Description |
|---|---|
| **Use case ID** | UC-17 |
| **Use case name** | Manage Own Posts |
| **Goal** | View, edit, and delete published meal posts. |
| **Actor(s)** | UT-02 — Authenticated User; UT-07 — Photo Moderation API |
| **Related Project Plan task(s)** | T-16 |
| **Related functional requirement(s)** | FR-55, FR-58 |

**Pre-condition(s):**  
The actor is signed in; editing and deletion require ownership of the post.

**Main success flow:**

1. **Actor:** Opens their posts from the Shares count on the profile.
2. **System:** Displays the actor's posts, newest first.
3. **Actor:** Selects a post, edits its caption, or adds or removes photos, and submits.
4. **System:** Verifies ownership, has new photos checked by the Photo Moderation API, saves the changes, and displays the updated post.

**Alternative flows:**

- **A1 — Delete a post (branches from step 2):**
  1. The actor selects delete and confirms.
  2. The system removes the post with its photos, reactions, comments, and notifications; the shared recipe is unchanged.
- **A2 — No posts exist (step 2):** The system displays an empty state with the option to share a meal.

**Exception:**

The common exception and cancellation rules apply to post loading, updates, and deletion.

- **E1 — Photo is unsuitable or cannot be checked (step 4):** The system refuses the update and keeps the previous post.
- **E2 — Photo limit is exceeded (step 4):** The system rejects more than four photos and keeps the previous post.
- **E3 — Unauthorized action (step 4 or A1):** The backend denies changes to other users' posts without changing data.

**Post-condition(s):**  
The post reflects the saved changes or is removed from all feeds.

#### 3.4.19 UC-18 — Complete Shopping Trip

| Field | Description |
|---|---|
| **Use case ID** | UC-18 |
| **Use case name** | Complete Shopping Trip |
| **Goal** | Finish a shopping trip, add bought items to inventory, and reuse past trips. |
| **Actor(s)** | UT-03 — Household Member |
| **Related Project Plan task(s)** | T-15 |
| **Related functional requirement(s)** | FR-53 |

**Pre-condition(s):**  
The signed-in actor belongs to the household, and its shopping list has at least one entry marked as bought.

**Main success flow:**

1. **Actor:** Chooses to complete the shopping trip.
2. **System:** Displays the bought items with their quantities, units, and storage locations.
3. **Actor:** Selects the items to add to inventory, corrects their details, chooses whether to keep unbought items, and confirms.
4. **System:** Records the trip, adds the selected items to inventory, updates the list, and confirms.

**Alternative flows:**

- **A1 — Do not update inventory (branches from step 3):**
  1. The actor turns off adding to inventory; the system records the trip and leaves inventory unchanged.
- **A2 — Do not keep unbought items (branches from step 3):**
  1. The system records the trip and deletes the whole list.
- **A3 — Reuse a past trip (starts from the shopping history):**
  1. The actor opens the history and selects a past trip; the system adds its items to the current list, skipping items already on it.
- **A4 — Delete a past trip (starts from the shopping history):**
  1. The actor deletes a trip; the system removes it from the history and leaves inventory unchanged.

**Exception:**

The common exception and cancellation rules apply to completion and history loading.

- **E1 — Units are missing or incompatible (step 4):** The system reports the item; the trip, inventory, and list remain unchanged.

**Post-condition(s):**  
The trip is stored in the household history, and inventory and the list are updated together.

#### 3.4.20 UC-19 — View Recipe History and Cook Again

| Field | Description |
|---|---|
| **Use case ID** | UC-19 |
| **Use case name** | View Recipe History and Cook Again |
| **Goal** | Find previously cooked recipes and prepare one again. |
| **Actor(s)** | UT-03 — Household Member |
| **Related Project Plan task(s)** | T-12 |
| **Related functional requirement(s)** | FR-59 |

**Pre-condition(s):**  
The actor is signed in; cooking again requires a household and a previously approved recipe.

**Main success flow:**

1. **Actor:** Opens Recipe history under Your recipes.
2. **System:** Displays the actor's approved recipes, most recently cooked first.
3. **Actor:** Selects a recipe and chooses Cook again.
4. **System:** Copies it as a new suggestion waiting for a decision, without changing inventory.
5. **Actor:** Continues with reviewing the suggestion as described in UC-09.

**Alternative flows:**

- **A1 — Filter the history (branches from step 2):**
  1. The actor selects one or more tags; the system displays the matching recipes.
- **A2 — Remove a history entry (branches from step 2):**
  1. The actor removes a recipe; the system deletes it with its favorites and shared posts and leaves inventory unchanged.
- **A3 — History is empty (step 2):** The system displays an empty state.

**Exception:**

The common exception rule applies to history loading, copying, and removal.

**Post-condition(s):**  
The history is displayed; a recipe cooked again is available as a new suggestion.

---

## 4. User Interface Model

| Screen ID | Screen name | Scenario ID(s) | Project Plan component(s) | Related requirement or use case ID(s) |
|---|---|---|---|---|
| UI-01 | PWA Installation and Launch | SC-01 | Responsive PWA and offline shell — T-03 / D-01 | FR-03–FR-05; UC-01 |
| UI-02 | Account Access | SC-02, SC-07, SC-15 | Authentication and profile — T-04, T-10 / D-02, D-08 | FR-06–FR-09, FR-24, FR-49; UC-02, UC-07, UC-15 |
| UI-03 | Household | SC-03 | Household management and permissions — T-05–T-06 / D-03–D-04 | FR-10–FR-14, FR-41–FR-42, FR-50–FR-52; UC-03 |
| UI-04 | Inventory | SC-04–SC-06 | Inventory, appliances, and receipts — T-06–T-09 / D-04–D-07 | FR-14–FR-23; UC-04–UC-06 |
| UI-05 | Recipe Generation | SC-08–SC-09, SC-12–SC-13, SC-19 | Recipe generation, review, favorites, and personal recipes — T-08, T-10–T-13, T-17–T-18 / D-06, D-08–D-11, D-15–D-16 | FR-19, FR-24–FR-33, FR-39–FR-40, FR-59; UC-08–UC-09, UC-12–UC-13, UC-19 |
| UI-06 | Shopping List | SC-10, SC-18 | Low-stock items and shopping list — T-14–T-15 / D-12–D-13 | FR-34–FR-36, FR-53; UC-10, UC-18 |
| UI-07 | Social | SC-11, SC-14, SC-16–SC-17 | Meal publishing, feed browsing, and friend management — T-16, T-28 / D-14, D-21 | FR-37–FR-38, FR-43–FR-48, FR-54–FR-58; UC-11, UC-14, UC-16–UC-17 |

### 4.1 UI-01 — PWA Installation and Launch

Users install BeeChef from a supported mobile browser and launch it from the home-screen icon without browser controls. Once cached, the application shell opens offline; network-dependent features remain unavailable, with Retry shown when disconnected.

![PWA installation and launch](images/UI_1.png)

### 4.2 UI-02 — Account Access

Successful login or registration opens Recipe Generation; registration signs users in automatically. Profile shows the profile photo and friend, share, and household counts, and links to households, diets, food preferences, and account settings, where the username and password are changed. Invalid input stays on the form; logout returns to login.

![Profile screen](images/UI_2.png)

### 4.3 UI-03 — Household

The household selector switches the active household. Admins edit its name, manage members, invite accepted friends, cancel pending invitations, and delete the household. Members view the member list and can leave. Deleting and leaving require confirmation, and received invitations can be accepted or declined.

![Household screen](images/UI_3.png)

### 4.4 UI-04 — Inventory

Inventory provides ingredient/appliance tabs, search, category and storage-location filters, grouping, and quantity or availability controls. Scan Receipt opens photo selection, extraction, and editable item review. Confirming adds selected items; closing the scan before that leaves stock unchanged.

![Inventory screen](images/UI_4.png)

### 4.5 UI-05 — Recipe Generation

Users enter an optional request and choose the household members to cook for, dietary/meal shortcuts, servings, cooking time, and whether to ignore missing ingredients or appliances. Saved preferences and diets of the selected members apply. Suggestions open editable recipe details with favorite, approve, and reject actions; only approval deducts stock. Your recipes groups suggestions in progress, recipe history, favorites, and personal recipes; cooked recipes can be filtered by tag and cooked again. A notice on other pages tells users when generation finishes.

![Recipe generation screen](images/UI_5.png)

### 4.6 UI-06 — Shopping List

Shopping reloads the saved household list. Users add, remove, or mark items as bought; clearing requires confirmation. Generate list creates a saved list from cooked recipes and current stock; regeneration updates the suggestions and keeps manual and bought items. Completing a trip can add bought items to inventory, and past trips stay available in the history.

![Shopping list screen](images/UI_6.png)

### 4.7 UI-07 — Social

Social has no household selector. Global shows other users' posts newest first; Friends shows accepted friends' posts with the same image, caption, like/dislike, and comment layout, and its tab shows the number of new posts. Users share a recipe with a caption and up to four photos, which can be cropped, zoomed, and rotated, view, edit, or delete their own posts from the Shares count on the profile, and open an author's profile. The friends panel lists friends and sent/received requests and offers username search. Users send, accept, reject, or cancel requests, or remove friends.

![Social screen](images/UI_7.png)

---

## 5. Flow Diagrams

### 5.1 General Data Model

Entities use an `id` PK unless a composite key is stated; FKs are required unless optional.

**Users and households**

```mermaid
erDiagram
  direction TB
  USER ||--o| USER_PP : has
  USER ||--o{ USER_DIET : follows
  USER ||--o{ USER_ITEM_PREFERENCE : sets
  ITEM ||--o{ USER_ITEM_PREFERENCE : rates
  USER ||--o{ USER_ALLERGY_ITEM : avoids
  ITEM ||--o{ USER_ALLERGY_ITEM : identifies
  USER ||--o{ USER_ALLERGY_LABEL : avoids
  USER ||--o{ HOUSEHOLD_MEMBER : joins_through
  HOUSEHOLD ||--|{ HOUSEHOLD_MEMBER : includes
  HOUSEHOLD ||--o{ INVENTORY_ENTRY : contains
  ITEM ||--o{ INVENTORY_ENTRY : identifies
```

| Entity | Purpose and main attributes | Foreign keys |
|---|---|---|
| User | Account: `email`, `hashed_password`, `name`, `surname`, `user_name`. | None. |
| UserPP | Profile photo: `photo_data`, `mime_type`. | `user_id` → User, unique. |
| UserDiet | Predefined diet: `diet_type`. | `user_id` → User. |
| UserItemPreference | Preferred or restricted ingredient: `pref`. | PK: `user_id` → User; `item_id` → Item. |
| UserAllergyItem | Allergy to a catalog ingredient. | PK: `user_id` → User; `item_id` → Item. |
| UserAllergyLabel | Allergy entered by name: `label`. | PK: `user_id` → User, with `label`. |
| Household | Shared kitchen: `name`. | None. |
| HouseholdMember | Membership: `role` (Admin or Member). | `user_id` → User; `household_id` → Household. |
| Item | Catalog: `name`, `item_type`, `category`, `subcategory`, optional `default_unit`. | None. |
| InventoryEntry | Stock: `is_available`, optional `quantity`, `unit`, and `location`. | `household_id` → Household; `item_id` → Item. |

Each household retains an Admin. Membership/inventory pairs, user/diet pairs, and case-insensitive email/usernames are unique. Appliances use availability; ingredients also support nonnegative quantities and compatible units.

**Recipes, favorites, and history**

```mermaid
erDiagram
  direction TB
  USER ||--o{ RECIPE : has_in_history
  HOUSEHOLD |o--o{ RECIPE : supplies_context
  RECIPE ||--o| RECIPE_IMAGE : has
  USER ||--o{ FAVORITE_MEAL : saves
  RECIPE ||--o{ FAVORITE_MEAL : is_favorited_through
  USER ||--o{ RECIPE_GENERATION : requests
  HOUSEHOLD |o--o{ RECIPE_GENERATION : provides_context
  RECIPE ||--o{ RECIPE_CONSUMPTION : deducts_through
  HOUSEHOLD ||--o{ RECIPE_CONSUMPTION : records
  ITEM ||--o{ RECIPE_CONSUMPTION : identifies
```

| Entity | Purpose and main attributes | Foreign keys |
|---|---|---|
| Recipe | Generated or personal recipe (PK `meal_id`): `title`, `ingredients` and `blocks` (JSON), `tags`, `servings`, `total_prep_minutes`, `status`, `is_personal`, `is_public`, `is_household_shared`. | `user_id` → User; optional `household_id` → Household; optional `decided_by_user_id` → User. |
| RecipeImage | Cover photo: `image_data`, `mime_type`. | PK: `recipe_id` → Recipe. |
| FavoriteMeal | Bookmarked recipe. | PK: `user_id` → User; `meal_id` → Recipe. |
| RecipeGeneration | Suggested titles of one request: `titles`. | `user_id` → User; optional `household_id` → Household. |
| RecipeConsumption | Deducted stock: `quantity`, `unit`. | `meal_id` → Recipe; `household_id` → Household; `item_id` → Item. |

Approved recipes build the cooking history from an empty collection. Favorite and recipe/consumed-item pairs are unique. Recent suggestions are recorded so that new requests avoid repeating them. Only approval deducts stock, atomically and once.

**Shopping lists**

```mermaid
erDiagram
  direction TB
  HOUSEHOLD ||--o| SHOPPING_LIST : owns
  SHOPPING_LIST ||--|{ SHOPPING_LIST_ENTRY : contains
  ITEM ||--o{ SHOPPING_LIST_ENTRY : identifies
  HOUSEHOLD ||--o{ SHOPPING_TRIP : completes
  USER |o--o{ SHOPPING_TRIP : completed_by
  SHOPPING_TRIP ||--|{ SHOPPING_TRIP_ITEM : contains
  ITEM |o--o{ SHOPPING_TRIP_ITEM : identifies
```

| Entity | Purpose and main attributes | Foreign keys |
|---|---|---|
| ShoppingList | Saved household list. | `household_id` → Household, unique. |
| ShoppingListEntry | List entry: optional `quantity` and `unit`, `is_bought`, `is_manual`. | `shopping_list_id` → ShoppingList; `item_id` → Item. |
| ShoppingTrip | Completed trip: `completed_at`, `synced_to_inventory`. | `household_id` → Household; optional `completed_by_user_id` → User. |
| ShoppingTripItem | Bought item: `item_name`, `category`, optional `quantity` and `unit`, `added_to_inventory`. | `trip_id` → ShoppingTrip; optional `item_id` → Item. |

Each household has at most one list; each list/item pair is unique. Only current household members manage it. Deleting a list removes its entries; deleting a household cascades to its list, entries, and trips.

**Friends, invitations, and social sharing**

```mermaid
erDiagram
  direction TB
  USER ||--o{ FRIEND_REQUEST : sends
  USER ||--o{ FRIEND_REQUEST : receives
  USER ||--o{ INVITATION : invites
  USER ||--o{ INVITATION : is_invited
  HOUSEHOLD ||--o{ INVITATION : has
  USER ||--o{ MEAL_POST : publishes
  RECIPE ||--o{ MEAL_POST : is_shared_through
  MEAL_POST ||--o{ MEAL_IMAGE : has
  MEAL_POST ||--o{ MEAL_POST_REACTION : receives
  USER ||--o{ MEAL_POST_REACTION : reacts
  MEAL_POST ||--o{ MEAL_POST_COMMENT : receives
  USER ||--o{ MEAL_POST_COMMENT : writes
  MEAL_POST ||--o{ POST_NOTIFICATION : announces
  USER ||--o{ POST_NOTIFICATION : is_notified_through
```

| Entity | Purpose and main attributes | Foreign keys |
|---|---|---|
| FriendRequest | Friend request or, once accepted, mutual friendship: `status`. | `requester_user_id` and `recipient_user_id` → User. |
| Invitation | Household invitation: `status`. | `household_id` → Household; `invited_by_user_id` and `invitee_user_id` → User. |
| MealPost | Meal post: optional `description`. | `author_user_id` → User; `recipe_id` → Recipe. |
| MealImage | Persisted post image: `position`, `image_data`, `mime_type`. | `post_id` → MealPost. |
| MealPostReaction | Like or dislike: `reaction`. | PK: `post_id` → MealPost; `user_id` → User. |
| MealPostComment | Post comment: `body`. | `post_id` → MealPost; `user_id` → User. |
| PostNotification | Unseen friend post. | PK: `user_id` → User; `post_id` → MealPost. |

Friendships are accepted requests between unique, distinct users; duplicate/existing-friend requests are blocked. Admins invite friends; one pending invitation per household/invitee. Publishing requires a recipe the author owns; Friends Feed filters posts by friendship. Each post has at most four DB images and one reaction per user; images, reactions, comments, and notifications are deleted with it. Opening the Friends Feed removes the user's notifications.

### 5.2 Important Data Considerations

| Data Exchange | Format | Reason | Constraints |
|---|---|---|---|
| Frontend ↔ backend | JSON; async Fetch | Non-blocking requests. | Backend schemas; JWT for protected endpoints; rate limits on sensitive endpoints. |
| Receipt images | Temporary private server copy | AI extraction without retention. | JPEG/PNG/WebP, default 10 MB limit; delete copy after confirmation, cancellation, or 60 minutes, preserve original. |
| Social, recipe, and profile images | `multipart/form-data` | Uploads images for meal posts, recipe covers, and profiles, stored in PostgreSQL. | JPEG/PNG/WebP; default 10 MB limit; up to four per post; post and recipe photos are moderated before storage. |
| Backend ↔ AI | Images/recipe context | Extraction, recipe generation, and photo moderation. | Validate items, quantities, units; use the backup recipe provider on failure; confirm receipt items before stock updates. |
| Catalog import | CSV | Bulk seeding. | Required catalog headers; valid IDs/item types. |

Normalize AI outputs to backend fields/units; failed exchanges must not partially update stock.

### 5.3 Data Flow Diagrams

#### 5.3.1 Level 0

Users provide account, household, inventory, receipt, recipe, shopping, and social inputs; BeeChef returns results or errors. The AI service receives receipt images, recipe context, and uploaded meal and recipe photos, returning extracted items, suggestions, or moderation verdicts.

![BeeChef context](images/level_0.png)

#### 5.3.2 Level 1

Six processes manage accounts, households/stock, receipts, recipes, social features, and shopping lists. D1 stores accounts/preferences; D2 households/memberships/invitations; D3 catalog/inventory; D4 recipes/cooking history/favorites; D5 friend requests/friendships/posts/images/reactions/comments/notifications; D6 saved household shopping lists, entries, and completed trips. Repeated User, AI Service, and store symbols denote the same entities.

![Main processes](images/level_1.png)

#### 5.3.3 Level 2

Process 3.0 decomposes into upload/access validation, AI extraction, candidate matching, and confirmation. Temporary image copies are deleted after confirmation, cancellation, or expiry; originals remain untouched. Users correct/select candidates before confirmation; access is rechecked and stock updated atomically. Cancellation or failure leaves stock unchanged. External and store flows match 3.0.

![Receipt processing](images/level_2.png)