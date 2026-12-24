# Software Engineering — Test Specification

## Cover Page

| Field | Details |
|---|---|
| **Course** | BLG 411E Software Engineering |
| **Report name** | Test Specification |
| **Project title** | BeeChef |
| **Group name** | Softies |
| **Group members** | Erdem Toruk 150220083, Eren Söylemez 150230045, Ahmet Yasir Göktepe 150220036, Mehmet Akif Ögrenir 150230097, Celal Gündoğdu 150230007 |
| **Instructor** | Tolga Ovatman |
| **Submission date** | 2026-12-24 |
| **Document version** | 1.0 |

---

## Change Log

| Version | Date | Sections | Type | Description |
|---|---|---|---|---|
| 1.0 | 2026-12-24 | All sections | Added | Initial version of the test plan, test cases, and test results. |

---

## 1. Introduction

BeeChef is a PWA-enabled web application for shared household inventory and meal planning. It combines ingredient and appliance tracking, receipt-based stock entry, AI recipe suggestions, a household shopping list, and social meal sharing. Because several members change the same stock and external AI services take part in key workflows, errors in permissions, stock updates, or service handling would directly affect users.

This document describes how BeeChef is tested and reports the results. The team uses test-driven development, so automated tests were developed alongside the features. Section 2 presents the test plan, Section 3 plans the security, performance, load, and user acceptance tests, and Section 4 reports the results. The tests refer to the Requirements Specification v1.4 and the Design Specification v1.1.

---

## 2. Test Plan

### 2.1 Testing Strategy

**Selected strategy:** Bottom-up integration testing

**Rationale:** BeeChef's features are built in layers. Households, inventory, and preferences are the foundation, while recipes, receipts, shopping lists, and social feeds depend on them. Foundation modules were therefore integrated first, and higher-level features are tested on top of the real lower-level modules. This makes failures easier to locate and needs few test doubles, because backend tests use a real PostgreSQL database and mainly replace the external AI services. The frontend is tested separately with mocked backend calls and is combined with the backend in system testing.

The team follows test-driven development. The expected behavior is first described as tests, the feature is implemented until they pass, and the code is then refactored while the tests stay green.

| Stage | Tested behavior | Environment and data | Entry condition | Completion criterion |
|---|---|---|---|---|
| Unit | Backend validation, database models, unit conversion, low-stock, and recipe-screening rules; frontend pages, components, hooks, and helpers | pytest for the backend; Vitest, jsdom, and React Testing Library for the frontend; mocked API calls and AI clients | The expected behavior is defined from the requirements and written as tests | All unit tests pass |
| Integration | API routes with their services, permission checks, and database operations | pytest with the FastAPI test client; separate PostgreSQL test database; data created by each test; fake AI providers | The lower-level modules are implemented and their tests pass | All integration tests pass, and failed operations leave no partial data |
| System | Main flows of UC-01–UC-19 in the complete application, including the real AI services | Production build in a browser; seeded item catalog; test accounts with households and friendships | Unit and integration tests pass and the build succeeds | All tested main flows give the expected result and no critical defect remains open |

The table lists the stages from the smallest scope to the complete application. Unit tests check single rules and screens, integration tests check that backend modules work together, and system tests check user flows in the running application.

The stages are run in this order. Each backend test that uses the database runs in a transaction that is rolled back, and frontend tests reset their mocks, so tests do not affect each other. GitHub Actions repeats all automated tests on every pull request. After a defect is fixed, the failed test is run again first, followed by all automated tests.

### 2.2 Test Subjects

The test subjects are the ten components of the Design Specification v1.1. The table shows what is tested in each component, the requirements it covers, and the stages of Section 2.1 in which it is tested.

| Component | Tested behavior | Requirements | Unit | Integration | System |
|---|---|---|:---:|:---:|:---:|
| Frontend App | Pages, forms, dialogs, hooks, and helpers; protected routes; PWA installation and offline messages | FR-03–FR-05, FR-09, NFR-03 | ✓ | — | ✓ |
| Auth Service | Registration, sign-in, JWT checks, username and password changes, profile photo, rate limits | FR-06–FR-09, FR-49, NFR-01 | ✓ | ✓ | ✓ |
| Household Service | Household lifecycle, Admin and Member permissions, invitations, removing members, and leaving | FR-10–FR-14, FR-41–FR-42, FR-50–FR-52 | ✓ | ✓ | ✓ |
| Friendship Service | User search, friend requests and answers, friend list, and removal | FR-43–FR-47 | ✓ | ✓ | ✓ |
| Inventory Service | Item catalog and seeding, ingredient and appliance entries, quantities, and units | FR-15–FR-19 | ✓ | ✓ | ✓ |
| Receipt Service | Upload checks, item extraction, catalog matching, confirmation, and deletion of temporary photos | FR-20–FR-23, NFR-04 | ✓ | ✓ | ✓ |
| Preference Service | Preferred and restricted items, allergies, and diets | FR-24 | — | ✓ | ✓ |
| Recipe Service | Suggestions and their screening, approval with stock deduction, rejection, favorites, personal recipes, history, and cover photos | FR-19, FR-25–FR-33, FR-39–FR-40, FR-58–FR-59, NFR-04 | ✓ | ✓ | ✓ |
| Shopping List Service | Low-stock rules, list generation and editing, completed trips, and trip history | FR-34–FR-36, FR-53 | ✓ | ✓ | ✓ |
| Social Feed Service | Publishing, photo moderation, feeds, reactions, comments, profiles, and new-post notifications | FR-37–FR-38, FR-48, FR-54–FR-58 | ✓ | ✓ | ✓ |

The automated tests of the Frontend App replace the backend, so the two are tested together in system testing. The Preference Service mainly stores and returns user choices, so it is checked through its API.

FR-01 and FR-02 concern the project infrastructure and are verified by the CI pipeline, which applies the database migrations to an empty database before the tests.

The following are not test subjects:

- **External AI services:** The internal quality of Google Gemini and Groq is outside the team's control. Only BeeChef's handling of their answers and failures is tested.
- **Third-party libraries and platforms:** FastAPI, SQLAlchemy, React, PostgreSQL, Caddy, and the browsers are assumed to work as documented.

### 2.3 Black Box Testing

#### 2.3.1 Equivalence Partitioning

The table divides the inputs into valid and invalid equivalence classes. All values of a class are expected to be handled in the same way, so testing one value represents the class. The rules come from the Requirements Specification v1.4; exact limits that it does not state are the limits enforced by the application.

| Input | Valid classes | Invalid classes | Boundary values |
|---|---|---|---|
| Username | **EC-01:** 3–30 characters, not in use | **EC-02:** Empty or only spaces<br>**EC-03:** 1–2 characters<br>**EC-04:** More than 30 characters<br>**EC-05:** 3–30 characters, already in use | 2–4, 29–31 characters |
| Email | **EC-06:** Correct format, not registered | **EC-07:** Empty<br>**EC-08:** Incorrect format<br>**EC-09:** Correct format, already registered | — |
| Name and surname | **EC-10:** 1–50 characters | **EC-11:** Empty or only spaces<br>**EC-12:** More than 50 characters | 0–2, 49–51 characters |
| New password | **EC-13:** 3 characters to 72 bytes; for a change, different from the current password | **EC-14:** Fewer than 3 characters<br>**EC-15:** More than 72 bytes<br>**EC-16:** 3 characters to 72 bytes, same as the current password | 0, 2–4 characters; 71–73 bytes |
| Sign-in credentials | **EC-17:** Registered email with its password | **EC-18:** Email or password empty<br>**EC-19:** Email not registered<br>**EC-20:** Registered email with a wrong password | — |
| Current password | **EC-21:** Matches the account | **EC-22:** Does not match the account | — |
| Household name | **EC-23:** 1–100 characters | **EC-24:** Empty or only spaces<br>**EC-25:** More than 100 characters | 0–2, 99–101 characters |
| Invited user | **EC-26:** Accepted friend, not a member, no pending invitation | **EC-27:** Not an accepted friend<br>**EC-28:** Accepted friend, already a member<br>**EC-29:** Accepted friend with a pending invitation | — |
| Friend request recipient | **EC-30:** Another registered user without a pending request or friendship | **EC-31:** The sender<br>**EC-32:** User with a pending request<br>**EC-33:** User who is already a friend | — |
| New catalog item name | **EC-34:** 1–100 characters, not in the catalog | **EC-35:** Empty or only spaces<br>**EC-36:** More than 100 characters<br>**EC-37:** 1–100 characters, already in the catalog | 0–2, 99–101 characters |
| Quantity when adding an ingredient | **EC-38:** Omitted<br>**EC-39:** Greater than 0 | **EC-40:** 0<br>**EC-41:** Negative | −0.1, 0, 0.1 |
| Quantity when editing an ingredient | **EC-42:** Greater than 0<br>**EC-43:** 0 or less, which removes the item | **EC-44:** Empty while the item is tracked by quantity | −0.1, 0, 0.1 |
| Image file | **EC-45:** JPEG, PNG, or WebP, not empty, up to 10 MB | **EC-46:** Empty file<br>**EC-47:** JPEG, PNG, or WebP over 10 MB<br>**EC-48:** File of another type<br>**EC-49:** File named as an image with other content | 0 bytes; 10 MB − 1 byte, 10 MB, 10 MB + 1 byte |
| Receipt image content | **EC-50:** Readable receipt | **EC-51:** Not a readable receipt | — |
| Post and cover photo content | **EC-52:** Suitable | **EC-53:** Unsuitable<br>**EC-54:** Cannot be checked | — |
| Number of photos in a post | **EC-55:** 0–4 | **EC-56:** More than 4 | 0, 1, 3–5 photos |
| Post caption | **EC-57:** 0–500 characters | **EC-58:** More than 500 characters | 0, 1, 499–501 characters |
| Comment | **EC-59:** 1–300 characters | **EC-60:** Empty or only spaces<br>**EC-61:** More than 300 characters | 0–2, 299–301 characters |
| Meal type | **EC-62:** A meal type or Surprise me is selected | **EC-63:** Nothing is selected | — |
| Servings | **EC-64:** 1–12 | **EC-65:** Less than 1<br>**EC-66:** More than 12 | 0–2, 11–13 |
| Personal recipe title | **EC-67:** 1–200 characters | **EC-68:** Empty or only spaces<br>**EC-69:** More than 200 characters | 0–2, 199–201 characters |
| Preparation time | **EC-70:** 1 minute or more | **EC-71:** Less than 1 minute | 0–2 minutes |
| Cooking steps | **EC-72:** At least one step | **EC-73:** No step | 0–2 steps |
| Ingredient unit at approval or trip completion | **EC-74:** Convertible to the stock unit | **EC-75:** Not convertible to the stock unit<br>**EC-76:** Missing although a quantity is given | — |
| Quantity of a bought item added to inventory | **EC-77:** Empty<br>**EC-78:** Greater than 0 | **EC-79:** 0 or less | −0.1, 0, 0.1 |
| Household role for Admin operations | **EC-80:** Admin | **EC-81:** Member<br>**EC-82:** Not a member | — |

The classes of each input do not overlap, and together they cover all possible values. Each limit is tested with the limit itself, one value below it, and one value above it; values that cannot exist, such as a negative number of characters, are left out. For decimal quantities, the step is 0.1.

#### 2.3.2 Black Box Test Cases

Each test case follows a flow in Section 3.4 of the Requirements Specification v1.4, under these conditions:

- The production build runs with the seeded item catalog. The tester is signed in and belongs to a household, unless the case says otherwise.
- Only the listed input is changed, and listed values are submitted separately.
- Actions that the interface does not offer are sent directly to the API.
- Service failures are created only in a local copy of the application.

| Test ID | Flow | Classes | Input | Expected result |
|---|---|---|---|---|
| **UC-01** | | | | |
| BB-001 | Main | — | Install BeeChef on a phone, disconnect, and open it. | It fits the screen, opens without browser controls, and loads offline. |
| BB-002 | A1 | — | Skip installation and use the mobile browser. | All pages stay usable. |
| **UC-02** | | | | |
| BB-003 | Main | EC-01, EC-06, EC-10, EC-13 | Register four accounts with usernames of 3, 4, 29, 30 characters, names of 1, 2, 49, 50 characters, and passwords of 3, 4, 71, 72 bytes. Log out and open a protected page. | Accounts are created and signed in. After logout, login opens. |
| BB-004 | A1 | EC-17 | Sign in with a registered email and its password. | Recipe Generation opens. |
| BB-005 | A2 | EC-02, EC-07, EC-08, EC-11, EC-14 | Register with an empty username, email, name, or password, or with email `ayse.example.com`. | Each is refused with a message; no account is created. |
| BB-006 | A2 | EC-03, EC-04, EC-12, EC-14, EC-15 | Register with a username of 2 or 31 characters, a name of 51 characters, or a password of 2 characters or 73 bytes. | Each is refused; no account is created. |
| BB-007 | A2 | EC-05, EC-09 | Register with a used username, then a registered email. | The used value is reported; no account is created. |
| BB-008 | A3 | EC-18, EC-19, EC-20 | Sign in with an empty password, an unknown email, and a wrong password. | Each is refused without revealing whether the email exists. |
| BB-009 | E1 | — | Stop the backend, then register and sign in. | A failure is reported; no account or session is created. |
| **UC-03** | | | | |
| BB-010 | Main | EC-23, EC-26, EC-80 | Create households with names of 1, 2, 99, 100 characters and rename one. Invite a friend, accept as the friend, view the members, and remove the friend. | Changes are saved. The friend becomes a Member and loses access after removal. |
| BB-011 | Main, steps 3, 5 | EC-24, EC-25 | Create and rename a household with a blank and a 101-character name. | Both are refused; nothing is saved. |
| BB-012 | A1 | EC-23, EC-80 | As Admin, rename an existing household. | All members see the new name. |
| BB-013 | A2 | — | Decline an invitation. | It disappears; the user does not join. |
| BB-014 | A3 | EC-80 | As Admin, view the members and remove one. | Members are listed; the removed one loses access. |
| BB-015 | A4, E1 | EC-80 | As Admin, cancel an invitation the invitee has open. The invitee accepts it. | Acceptance fails with a message; the invitee does not join. |
| BB-016 | A5 | — | As a Member, leave the household. | Access ends; the household data remains. |
| BB-017 | A6 | EC-80 | As Admin, delete a household with members, inventory, and a shopping list. | No member sees it anymore. |
| BB-018 | E2 | EC-27, EC-28, EC-29 | Invite a non-friend, a member, and a friend with a pending invitation. | Each is refused; nothing is added. |
| BB-019 | E3 | — | As Admin, try to leave the household. | Refused; the Admin remains. |
| BB-020 | Main, steps 5, 7, 13 | EC-81, EC-82 | As a Member and a non-member, try to rename or delete the household, invite a user, and remove a member. | Actions are not offered, direct requests are denied, and nothing changes. |
| **UC-04** | | | | |
| BB-021 | Main | EC-42 | Search and filter the inventory. Change an item to quantity 0.1, another unit, and another location. | Matching items are shown; changes remain after reloading. |
| BB-022 | Main, step 3 | EC-44 | Clear the quantity of a tracked item and save. | A valid quantity is requested; the old value stays. |
| BB-023 | A1 | — | Open the inventory of a new household. | The empty state is shown. |
| BB-024 | A2 | EC-34, EC-38, EC-39 | Add a catalog ingredient without a quantity and another with 0.1. Create ingredients with names of 1, 2, 99, 100 characters. | All appear with the entered values. |
| BB-025 | A2 | EC-35, EC-36, EC-37, EC-40, EC-41 | Add an ingredient with quantity 0 and −0.1. Create ingredients with a blank, a 101-character, and an existing name. | Nothing is added. |
| BB-026 | A3 | EC-43 | Remove one item. Set others to 0 and −0.1. | All three leave the inventory. |
| **UC-05** | | | | |
| BB-027 | Main | — | Change the availability and location of an appliance, then request recipes. | The change is saved; suggestions do not require unavailable appliances. |
| BB-028 | A1 | — | Open the appliances of a new household. | The empty state is shown. |
| BB-029 | A2 | EC-34 | Add a catalog appliance and create a new one. | Both appear in the list. |
| BB-030 | A3 | — | Remove an appliance. | It leaves the list. |
| **UC-06** | | | | |
| BB-031 | Main | EC-45, EC-50 | Scan receipt photos of 10 MB − 1 byte and 10 MB. Correct a name and quantity, choose a location, and confirm. | Candidates are shown; only confirmed items are added with the corrections. |
| BB-032 | A1 | — | Discard one candidate and confirm the rest. | The discarded item is not added. |
| BB-033 | A2 | — | Scan a receipt and close the review. | The inventory is unchanged. |
| BB-034 | E1 | EC-46, EC-47, EC-48, EC-49, EC-51 | Submit an empty file, a photo of 10 MB + 1 byte, a PDF, a text file renamed to `.jpg`, and a landscape photo. | Each is refused with a reason; the inventory is unchanged. |
| BB-035 | E2 | — | Scan a receipt while the AI is unavailable, then retry after restoring it. | The failure is reported, the inventory is unchanged, and the retry succeeds. |
| **UC-07** | | | | |
| BB-036 | Main | — | Set a preferred item, a restricted item, an allergy, and a diet. Sign out and in. | All values remain. |
| **UC-08** | | | | |
| BB-037 | Main | EC-62, EC-64 | Select members and a meal type, and request recipes for 1, 2, 11, and 12 servings. | Up to three suggestions fit the servings and contain no allergen of the members. |
| BB-038 | Main, step 1 | EC-63, EC-65, EC-66 | Request recipes without a meal type, then with 0 and 13 servings. | No request reaches the AI. |
| BB-039 | A1 | — | Request recipes with an unsuitable inventory and missing ingredients not allowed. | The user is informed; no unsuitable suggestion is shown. |
| BB-040 | A2 | — | Make the primary AI unavailable and request recipes. | Suggestions come from the backup AI. |
| BB-041 | A3 | — | Request new suggestions while others are undecided. | New ones replace them without repeats. |
| BB-042 | A4 | — | Request recipes and open another page. | A notice appears when they are ready. |
| BB-043 | E1 | — | Make both AI services unavailable and request recipes. | A failure is reported; the inventory is unchanged. |
| **UC-09** | | | | |
| BB-044 | Main | EC-74 | Approve a suggestion using 200 g of an ingredient stocked as 1 kg and more of another than in stock. | 0.8 kg remains, the other item leaves the inventory, and the other suggestions are discarded. |
| BB-045 | A1 | — | Change one ingredient quantity, remove another ingredient, and approve. | Only the edited quantities are deducted. |
| BB-046 | A2 | — | Reject a suggestion, then try to approve it. | Approval is refused; the inventory is unchanged. |
| BB-047 | A3 | — | Send the same approval twice. | Ingredients are deducted once. |
| BB-048 | E1 | EC-75, EC-76 | Approve suggestions with an inconvertible and a missing ingredient unit. | The reason is reported; nothing is deducted. |
| **UC-10** | | | | |
| BB-049 | Main | — | Mark a list entry as bought and reload. | It is still marked. |
| BB-050 | A1 | — | Remove an entry, then the last one. | Entries disappear; then the empty state is shown. |
| BB-051 | A2 | — | Generate a list after recipes used up an ingredient. Add an item, mark another as bought, and regenerate. | The missing ingredient is suggested; added and bought entries remain. |
| BB-052 | A3 | EC-34 | Add a catalog ingredient and a new one. | Both appear on the list. |
| BB-053 | A4 | — | Clear the list and confirm. | The empty state is shown. |
| **UC-11** | | | | |
| BB-054 | Main | EC-45, EC-52, EC-55, EC-57 | Publish an own recipe without caption or photos, then others with captions of 1, 499, 500 characters and one, three, four suitable photos. Crop and rotate one. View the feeds as a friend and a non-friend. | Both see the posts in the Global Feed, but only the friend in the Friends Feed. The new-post count clears when that feed opens. |
| BB-055 | Main, step 1 | EC-56, EC-58 | Publish with a 501-character caption, then with five photos. | Both are refused; no invalid post is stored. |
| BB-056 | A1, A3 | — | Browse the Global Feed, then the Friends Feed. | Each shows its own posts. |
| BB-057 | A2 | — | Open the Friends Feed without friends. | The empty state is shown. |
| BB-058 | E1 | EC-53, EC-54 | Publish with an unsuitable photo, then with a suitable one while the AI is unavailable. | Both are refused with a reason; nothing is stored. |
| **UC-12** | | | | |
| BB-059 | Main | — | Save a recipe as a favorite and open Favorites. | It is listed. |
| BB-060 | A1 | — | Remove a favorite. | It leaves Favorites; the recipe remains. |
| BB-061 | A2 | — | Open Favorites as a new user. | The empty state is shown. |
| **UC-13** | | | | |
| BB-062 | Main | EC-67, EC-70, EC-72 | Create recipes with titles of 1, 2, 199, 200 characters, times of 1 and 2 minutes, and one and two steps. Share one with the household. | All are saved. Members see only the shared one. |
| BB-063 | Main, step 5 | EC-68, EC-69, EC-71, EC-73 | Submit a recipe with a blank or 201-character title, 0 minutes, or no step. | Each is refused; nothing is saved. |
| BB-064 | A1 | — | Open a saved recipe. | Its ingredients and steps are shown. |
| BB-065 | A2 | — | Edit an own recipe, then another user's. | The own one is updated; the other change is denied. |
| BB-066 | A3 | — | Delete a recipe that is a favorite and has a post. | The recipe, its favorites, and its post are removed. |
| BB-067 | A4 | EC-45, EC-47, EC-52, EC-53 | Add a suitable cover photo of 10 MB, then one of 10 MB + 1 byte and an unsuitable one. | The first is stored and remains; the others are refused. |
| **UC-14** | | | | |
| BB-068 | Main | EC-30 | Send a friend request, accept it as the recipient, and later remove the friendship. | Both are friends; after removal, neither is. |
| BB-069 | A1 | — | Cancel a sent request. | It disappears for both users. |
| BB-070 | A2 | — | Reject a received request. | No friendship is created. |
| BB-071 | A3 | — | Open and close the friend list. | The list is shown; nothing changes. |
| BB-072 | A4 | — | Open friends and requests as a new user. | The empty states are shown. |
| BB-073 | E1 | EC-31, EC-32, EC-33 | Send a request to oneself, to a user with a pending request, and to a friend. | Each is refused; nothing is created. |
| BB-074 | E2 | — | As an unrelated user, try to accept or cancel a request and remove a friendship. | Each is denied; nothing changes. |
| BB-075 | E3 | — | Accept a cancelled and an already answered request. | It is reported as not available; no friendship is created. |
| **UC-15** | | | | |
| BB-076 | Main | EC-45 | Open the profile and set a JPEG photo. | The photo and the friend, share, and household counts are shown. |
| BB-077 | A1 | EC-01 | Change the username to a free one with 3–30 characters. | The new username is shown. |
| BB-078 | A2 | EC-13, EC-21 | Change the password with the correct current one and sign in again. | Only the new password works. |
| BB-079 | E1 | EC-47, EC-48 | Submit a GIF and a PNG over 10 MB as the profile photo. | Both are refused; the previous photo remains. |
| BB-080 | E2 | EC-03, EC-05 | Change the username to one with 2 characters and to a used one. | Both are refused; the previous username remains. |
| BB-081 | E3 | EC-16, EC-22 | Change the password with a wrong current one, then to the same password. | Both are refused; the previous password still works. |
| **UC-16** | | | | |
| BB-082 | Main | EC-59 | Like, then dislike a post. Add comments of 1, 2, 299, 300 characters. | Only the dislike counts. Comments are shown newest first; their count increases by four. |
| BB-083 | Main, step 5 | EC-60, EC-61 | Submit a blank and a 301-character comment. | Neither is saved. |
| BB-084 | A1 | — | Select the current reaction again. | It is removed; its count decreases. |
| BB-085 | A2 | — | Delete an own comment and another user's comment under an own post. | Both are removed; the count is updated. |
| BB-086 | A3 | — | Open an author's profile from a post. | Name, posts, and friendship status are shown, but not the email. |
| BB-087 | A4 | — | Open the comments of a new post. | The empty state is shown. |
| BB-088 | E1 | — | React to and comment on a deleted post. | The post is reported as not found; nothing is saved. |
| BB-089 | E2 | — | Delete another user's comment under another user's post. | Denied; the comment remains. |
| **UC-17** | | | | |
| BB-090 | Main | EC-45, EC-52, EC-55, EC-57 | In own posts, change a caption, remove one photo, and add another. | The feeds show the updated post. |
| BB-091 | A1 | — | Delete an own post and confirm. | It leaves all feeds; its recipe remains. |
| BB-092 | A2 | — | Open own posts without having shared a meal. | The empty state with the share option is shown. |
| BB-093 | E1 | EC-53, EC-54 | Add an unsuitable photo to an own post, then a suitable one while the AI is unavailable. | Both are refused; the previous post remains. |
| BB-094 | E2 | EC-56 | Add a fifth photo to an own post. | It is refused; the previous post remains. |
| BB-095 | E3 | — | Edit and delete another user's post. | Both are denied; the post is unchanged. |
| **UC-18** | | | | |
| BB-096 | Main | EC-74, EC-77, EC-78 | Complete a trip with two bought items, one with 0.1 in a convertible unit and one without a quantity, and keep the unbought items. | Both join the inventory, the trip is in the history, and unbought items stay listed. |
| BB-097 | Main, step 3 | EC-79 | Enter 0 and −0.1 as the quantity of a bought item. | A larger quantity is requested; the trip is not completed. |
| BB-098 | A1 | — | Complete a trip without adding to inventory. | The trip is recorded; the inventory is unchanged. |
| BB-099 | A2 | — | Complete a trip without keeping unbought items. | The trip is recorded; the list is deleted. |
| BB-100 | A3 | — | Reuse a past trip when one of its items is already listed. | Only missing items are added. |
| BB-101 | A4 | — | Delete a past trip. | It leaves the history; the inventory is unchanged. |
| BB-102 | E1 | EC-75, EC-76 | Complete trips with an inconvertible and a missing unit. | The item is reported; the trip, inventory, and list are unchanged. |
| **UC-19** | | | | |
| BB-103 | Main | — | Choose Cook again for an approved recipe. | A new undecided suggestion is created; the inventory is unchanged. |
| BB-104 | A1 | — | Filter the history by one and two tags. | Only matching recipes are shown. |
| BB-105 | A2 | — | Remove a recipe from the history. | It is removed; the inventory is unchanged. |
| BB-106 | A3 | — | Open the history as a new user. | The empty state is shown. |
| **Common** | | | | |
| BB-107 | UC-04, UC-10 exception | — | Disconnect, then save an inventory and a shopping list change. | Both failures are reported; saved data is unchanged. |
| BB-108 | UC-03, UC-07 cancellation | — | Fill in a new household and new preferences, then leave without submitting. | Nothing is stored. |

The 108 test cases cover all flows of the 19 use cases, the common exception and cancellation rules, and each of the 82 equivalence classes.

### 2.4 White Box Testing

#### 2.4.1 Source Code Structure

The backend is in `backend/app`, with its service files in `services/`, and the frontend is in `frontend/src`. The table maps the modules and their main classes and functions to the design components.

| Component | Modules | Main classes and functions | Logic to verify |
|---|---|---|---|
| Auth Service | `core/`, `api/deps.py`, `user_pp_service.py` | `verify_password`, `decode_access_token`, `get_current_user`, `SlidingWindowRateLimiter` | Passwords, tokens, request limits |
| Household Service | `household_service.py`, `invitation_service.py`, `household_deps.py` | `delete_household`, `remove_member`, `accept_invitation`, `require_owner` | Roles, invitation rules |
| Friendship Service | `friendship_service.py`, `friend_service.py` | `create_friend_request`, `accept_friend_request`, `DatabaseFriendService` | Request states, mutual friendship |
| Inventory Service | `inventory_service.py`, `db/seed.py` | `create_inventory_entry`, `update_inventory_entry`, `seed_items_catalog` | Quantities, units, removal at zero |
| Receipt Service | `receipt_service.py`, `receipt_scanner.py`, `receipt_storage.py` | `scan_receipt`, `confirm_receipt_items`, `CatalogIndex`, `GeminiReceiptScanner` | Item matching, unit conversion, confirmation |
| Preference Service | `preference_service.py`, `diet_service.py` | `add_item_preferences`, `add_allergy_items`, `add_diet` | Known items, no duplicates |
| Recipe Service | `recipe_service.py`, `recipe_generator.py`, `gemini_client.py`, `prompt_guard.py` | `generate_and_save_recipes`, `approve_recipe`, `ChainedRecipeGenerator`, `sanitize_user_prompt` | Suggestion screening, backup AI, single stock deduction |
| Shopping List Service | `shopping_list_service.py` | `generate_shopping_list`, `complete_shopping_list` | Low-stock thresholds, stock update |
| Social Feed Service | `meal_post_service.py`, `comment_service.py`, `user_profile_service.py`, `post_publisher.py`, `post_notification_service.py`, `image_moderator.py`, `image_validation.py` | `publish_meal`, `list_friends_feed`, `set_reaction`, `add_comment`, `PostPublisher`, `GeminiImageModerator` | Ownership, friend filtering, photo moderation |
| All backend components | `schemas/`, `models/`, `api/routes/` | `UserCreate`, `RecipeCreate`, `User`, `Household`, `Recipe`, one router per resource | Input limits, deletion rules, access checks |
| Frontend App | `pages/`, `components/` | `LoginPage`, `InventoryPage`, `RecipeGeneratorPage`, `ReceiptScanModal`, `PublishMealDialog` | Page states, forms, role-based controls |
| Frontend App | `context/`, `hooks/` | `AuthContext`, `RecipeGenerationContext`, `useHouseholds`, `useMealFeed` | Session, shared state, paging |
| Frontend App | `api/`, `services/api`, `utils/` | Request functions, `inventoryEditor`, `recipeAdapter`, `imageProcessing` | Requests, errors, conversions |

#### 2.4.2 Unit Tests and Required Mocks

Unit tests are written with test-driven development. Each test ID stands for one test file. The Tests column counts a test that runs with several values once for each value.

**Backend unit tests**

| Test ID | Test file | Source under test | Verified behavior | Mocks | Tests |
|---|---|---|---|---|---:|
| UNIT-01 | `test_core_security.py` | `core/security.py` | Password hashing; JWT creation; refusing expired, forged, unsigned, incomplete tokens | None | 15 |
| UNIT-02 | `test_security_hardening.py` | `core/prompt_guard.py`, `core/rate_limit.py`, `main.py` | Refusing instruction overrides, request limits, private receipt folder, hidden internal errors | Database session, user | 16 |
| UNIT-03 | `test_request_limit.py` | `core/request_limit.py` | Queueing extra parallel requests, release after failure, unblocked health check | ASGI application | 5 |
| UNIT-04 | `test_seed.py` | `db/seed.py` | Filling the catalog without duplicates, safely removing old items | None | 4 |
| UNIT-05 | `api/test_household_deps.py` | `api/household_deps.py` | Accepting the Admin, refusing a Member | Membership | 2 |
| UNIT-06 | `api/test_friend_deps.py` | `api/friend_deps.py` | Providing the database friendship check | None | 1 |
| UNIT-07 | `schemas/test_request_schemas.py` | `schemas/user.py`, `schemas/recipe.py` | Limits of account and recipe fields, sharing rules, request filters | None | 87 |
| UNIT-08 | `schemas/test_household_schemas.py` | `schemas/household.py` | Household name limits, partial updates | None | 15 |
| UNIT-09 | `schemas/test_invitation_schemas.py` | `schemas/invitation.py` | Valid friend IDs, shown invitation data | Invitation | 11 |
| UNIT-10 | `schemas/test_recipe_ai_schemas.py` | `schemas/recipe_ai.py` | AI recipe structure; refusing unknown actions, tags, empty blocks | None | 5 |
| UNIT-11 | `services/test_household_service.py` | `services/household_service.py` | No household left without a membership | None | 1 |
| UNIT-12 | `services/test_invitation_service.py` | `services/invitation_service.py` | Creating invitations; refusing non-friends, members, duplicates; staying pending after failure | Database error | 8 |
| UNIT-13 | `services/test_friend_service.py` | `services/friend_service.py` | Mutual friendship only after acceptance | None | 3 |
| UNIT-14 | `services/test_receipt_matching.py` | `services/receipt_service.py` | Matching receipt names to items, normalizing quantities and units | None | 38 |
| UNIT-15 | `services/test_receipt_storage.py` | `services/receipt_storage.py` | Saving, loading, expiry, deletion, household separation | Folder | 8 |
| UNIT-16 | `services/test_recipe_rules.py` | `services/recipe_service.py` | Screening by diet, time, appliances, stock; normalizing tags and titles | None | 27 |
| UNIT-17 | `services/test_recipe_generator_groq.py` | `services/recipe_generator.py` | Strict answer schema, word normalization, retry, second model | Groq HTTP answers, waiting time | 4 |
| UNIT-18 | `services/test_gemini_client.py` | `services/gemini_client.py` | Setup by API key or cloud credentials, missing setup | Gemini client, settings | 6 |
| UNIT-19 | `services/test_shopping_low_stock.py` | `services/shopping_list_service.py` | Low-stock thresholds, unit conversion | None | 27 |
| UNIT-20 | `services/test_image_moderator.py` | `services/image_moderator.py` | Accepting safe photos, refusing unsafe or unchecked ones | Gemini client | 12 |
| UNIT-21 | `services/test_image_validation.py` | `services/image_validation.py` | Recognizing JPEG, PNG, WebP by content; refusing others | None | 12 |
| UNIT-22 | `services/test_post_publisher.py` | `services/post_publisher.py` | Informing each observer once, isolating failures | Observers | 3 |
| UNIT-23 | `models/test_user_model.py` | `models/user.py` | Saving, unique email | None | 2 |
| UNIT-24 | `models/test_user_pp_model.py` | `models/user_pp.py` | One photo per user, allowed types, deletion with user | None | 5 |
| UNIT-25 | `models/test_household_model.py` | `models/household.py` | Saving, creation time | None | 2 |
| UNIT-26 | `models/test_household_member_model.py` | `models/household_member.py` | Roles, unique membership, deletion with household | None | 6 |
| UNIT-27 | `models/test_invitation_model.py` | `models/invitation.py` | Default status, unique pending invitation, deletion rules | None | 11 |
| UNIT-28 | `models/test_item_model.py` | `models/item.py` | Item types, unique names, valid catalog file | None | 7 |
| UNIT-29 | `models/test_inventory_entry_model.py` | `models/inventory_entry.py` | Unique entry per household, required references, deletion rules | None | 9 |
| UNIT-30 | `models/test_recipe_model.py` | `models/recipe.py` | Saving recipes, tags, favorites, cover photos; tag index | None | 4 |
| UNIT-31 | `models/test_meal_post_model.py` | `models/meal_post.py` | Required recipe and author, photo order and types, deletion rules | None | 11 |
| UNIT-32 | `models/test_meal_post_comment_model.py` | `models/meal_post_comment.py` | Saving, deletion with post or user | None | 5 |
| UNIT-33 | `models/test_meal_post_reaction_model.py` | `models/meal_post_reaction.py` | One reaction per user and post, deletion rules | None | 7 |
| UNIT-34 | `models/test_post_notification_model.py` | `models/post_notification.py` | One notification per user and post, deletion rules | None | 3 |

**Frontend unit tests**

| Test ID | Test file | Source under test | Verified behavior | Mocks | Tests |
|---|---|---|---|---|---:|
| UNIT-35 | `App.test.jsx` | `App.jsx`, `context/AuthContext.jsx` | Navigation, protected routes, sign-in, registration, session check, logout | API | 19 |
| UNIT-36 | `UsernameRules.test.jsx` | `pages/LoginPage.jsx`, `pages/SettingsPage.jsx` | Username and password limits | Session | 11 |
| UNIT-37 | `ProfileShares.test.jsx` | `pages/ProfilePage.jsx` | Share count, waiting invitations | API, session | 5 |
| UNIT-38 | `DietsPage.test.jsx` | `pages/DietsPage.jsx` | Showing, saving, removing diets; keeping selection after failure | API | 7 |
| UNIT-39 | `PreferencesPage.test.jsx` | `pages/PreferencesPage.jsx` | Editing preferred, restricted, allergy lists without conflicts | API, catalog | 9 |
| UNIT-40 | `pwa.test.jsx` | `utils/registerSW.js`, `components/pwa/` | Manifest, service worker, install prompt, offline banner | API | 11 |
| UNIT-41 | `householdApi.test.js` | `services/api` | Household, member, invitation requests; error messages | Fetch | 15 |
| UNIT-42 | `useHouseholds.test.jsx` | `hooks/useHouseholds.js` | Loading households, remembering the active one | API, session, storage | 18 |
| UNIT-43 | `activeHousehold.test.js` | `utils/activeHousehold.js` | Remembering each user's household, blocked storage | Storage | 5 |
| UNIT-44 | `HouseholdPage.test.jsx` | `pages/HouseholdPage.jsx` | Creating, switching, leaving, deleting households; members, invitations, role-based controls | API, animations, photo URLs | 37 |
| UNIT-45 | `HouseholdBar.test.jsx` | `components/house/HouseholdBar.jsx` | Selecting the household by mouse and keyboard | Animations | 12 |
| UNIT-46 | `CreateHouseForm.test.jsx` | `components/house/CreateHouseForm.jsx` | Name check, single submission, retry | API | 7 |
| UNIT-47 | `EditHouseholdDialog.test.jsx` | `components/house/RenameHouseholdForm.jsx` | Renaming, cancelling, errors | API, animations | 8 |
| UNIT-48 | `PendingInvitations.test.jsx` | `components/house/PendingInvitations.jsx` | Listing, accepting, declining invitations | API | 8 |
| UNIT-49 | `InventoryPage.test.jsx` | `pages/InventoryPage.jsx` | Filtering, grouping, adding, editing, deleting items | Fetch, animations | 16 |
| UNIT-50 | `inventoryEditor.test.js` | `utils/inventoryEditor.js` | Quantity steps, parsing, building changes | None | 8 |
| UNIT-51 | `ReceiptScanModal.test.jsx` | `components/inventory/ReceiptScanModal.jsx` | File checks; reviewing, linking, confirming lines; retry | Fetch | 16 |
| UNIT-52 | `RecipeGeneratorPage.test.jsx` | `pages/RecipeGeneratorPage.jsx` | Request form, suggestions, approval, rejection, history, favorites, personal recipes, editing saved recipes | API, session, household, catalog, animations, photo URLs | 32 |
| UNIT-53 | `RecipeGenerationNav.test.jsx` | `context/RecipeGenerationContext.jsx`, `components/layout/` | One generation at a time, notice on other pages | API | 4 |
| UNIT-54 | `PersonalRecipeForm.test.jsx` | `components/recipes/PersonalRecipeForm.jsx` | Ingredient search, steps, tags, sharing, editing | Catalog | 18 |
| UNIT-55 | `RecipeReviewExtras.test.jsx` | `components/recipes/RecipeReviewExtras.jsx` | Editing before approval, deduction result | None | 6 |
| UNIT-56 | `RecipeCard.test.jsx` | `components/recipes/RecipeCard.jsx` | Summary, expanding, keyboard use, actions, fallbacks | None | 16 |
| UNIT-57 | `recipeAdapter.test.js` | `utils/recipeAdapter.js` | Card data, stock notes, review status | None | 10 |
| UNIT-58 | `recipeCardUtils.test.js` | `utils/recipeCard.js` | Formatting times, servings, sources, ingredients, steps | None | 11 |
| UNIT-59 | `sharedRecipeCard.test.js` | `utils/sharedRecipeCard.js` | Shared card data without private stock details | None | 3 |
| UNIT-60 | `recipesApi.test.js` | `api/recipes.js` | Recipe requests, filters, tag names | Requests | 6 |
| UNIT-61 | `ShoppingPage.test.jsx` | `pages/ShoppingPage.jsx` | Adding, copying, clearing items; completing and reusing trips | API | 10 |
| UNIT-62 | `shoppingText.test.js` | `utils/shoppingText.js` | Copied list text, copy failures | Clipboard | 10 |
| UNIT-63 | `SocialPage.test.jsx` | `pages/SocialPage.jsx` | Friend search, requests, answers, friend list | API | 25 |
| UNIT-64 | `SocialFeed.test.jsx` | `pages/SocialPage.jsx` | Global Feed loading, paging, errors; sharing a meal | API | 11 |
| UNIT-65 | `FriendsFeed.test.jsx` | `pages/SocialPage.jsx` | Friends Feed loading, refresh after friendship changes | API | 8 |
| UNIT-66 | `FriendPostsBadge.test.jsx` | `hooks/useUnseenFriendPosts.js` | New-post count, clearing, regular checks | API, timers, page visibility | 10 |
| UNIT-67 | `InfiniteFeed.test.jsx` | `components/social/MealFeed.jsx` | Loading older posts while scrolling, stopping at the end | API, IntersectionObserver | 5 |
| UNIT-68 | `LazyFeedPhotos.test.jsx` | `components/social/MealPostCard.jsx` | Loading photos only near the screen | API, IntersectionObserver, photo URLs | 4 |
| UNIT-69 | `MealPostCard.test.jsx` | `components/social/MealPostCard.jsx` | Post content, recipe details, photo carousel | API, photo URLs | 14 |
| UNIT-70 | `MealPostCrud.test.jsx` | `components/social/EditMealPostDialog.jsx`, `DeleteMealPostDialog.jsx` | Editing and deleting only by the author | API, photo URLs | 4 |
| UNIT-71 | `MyPostsPage.test.jsx` | `pages/MyPostsPage.jsx` | Listing, editing, deleting own posts | API | 10 |
| UNIT-72 | `PublishMealDialog.test.jsx` | `components/social/PublishMealDialog.jsx` | Recipe choice, photo limits, publishing, errors | API, photo URLs | 19 |
| UNIT-73 | `PhotoDrafts.test.jsx` | `hooks/usePhotoDrafts.js` | Previewing, cropping, ordering, shrinking photos | API, image processing, crop, viewer, photo URLs | 7 |
| UNIT-74 | `PhotoEditor.test.jsx` | `components/social/PhotoEditor.jsx` | Cropping, rotating, zooming, cancelling | Image processing, crop | 9 |
| UNIT-75 | `PostPhotoGestures.test.jsx` | `components/social/MealPostCard.jsx` | Double tap to like, full-screen viewer | API, viewer, photo URLs | 9 |
| UNIT-76 | `PostComments.test.jsx` | `components/social/CommentsSheet.jsx` | Reading, writing, deleting comments; correct count | API | 16 |
| UNIT-77 | `PostReactionBar.test.jsx` | `components/social/PostReactionBar.jsx` | Counts, own reaction, locked state | None | 6 |
| UNIT-78 | `PostReactions.test.jsx` | `hooks/usePostReactions.js` | Changing a reaction, restoring counts after failure | API | 6 |
| UNIT-79 | `reactions.test.js` | `utils/reactions.js` | Counts after a reaction | None | 8 |
| UNIT-80 | `SocialAvatars.test.jsx` | `components/social/SocialAvatar.jsx` | Profile photos, initials, single download per author | API, photo URLs | 6 |
| UNIT-81 | `UserProfile.test.jsx` | `components/social/UserProfileSheet.jsx` | Opening a profile, friendship actions | API | 11 |
| UNIT-82 | `feedApi.test.js` | `services/api` | Feed, post, comment, reaction requests | Fetch | 16 |
| UNIT-83 | `imageProcessing.test.js` | `utils/imageProcessing.js` | Scaling, file names, keeping the original after failure | Canvas, decoder | 12 |
| UNIT-84 | `timeAgo.test.js` | `utils/timeAgo.js` | Relative and older dates | None | 13 |
| UNIT-85 | `useEscapeKey.test.jsx` | `hooks/useEscapeKey.js` | Handling the Escape key, removing the listener | None | 5 |

There are 382 backend and 572 frontend unit tests, 954 in total. Backend services without a row mainly read and write data, so integration tests verify them.

**Mocked dependencies:**

- **AI services:** Groq and Gemini give fixed answers, because real answers change, cost money, and need a network. Failures can also be tested this way.
- **API and Fetch:** The API client or network requests return prepared answers, so a failure can only come from the frontend code.
- **Browser features:** jsdom lacks features such as IntersectionObserver, image processing, and photo URLs, so simple replacements are used.
- **Session, storage, timers, and animations:** The test controls them, so results do not depend on time or earlier tests.

Rules, schemas, and helpers depend only on their input and need no mocks. The database is not mocked: model and service tests use the PostgreSQL test database, which itself enforces unique records and deletion rules.

#### 2.4.3 Testing Tools

| Tool | Version | Purpose |
|---|---|---|
| pytest | 9.1.1 | Runs the backend unit and integration tests |
| FastAPI TestClient | 0.143.1 | Sends requests to the API without a running server |
| PostgreSQL | 16 | Test database |
| Vitest | 5.0.5 | Runs the frontend unit tests and provides mocks |
| jsdom | 30.1.3 | Simulates the browser |
| React Testing Library | 16.3.3 | Renders components and finds elements as a user would |
| user-event | 14.6.8 | Simulates clicks and typing |
| jest-dom | 7.0.1 | Checks the state of page elements |
| ESLint | 10.16.0 | Finds code problems without running the code |
| GitHub Actions | — | Repeats all checks on every pull request |

Backend tests are run with `pytest` in the `backend` folder, and frontend tests with `npm run test` in the `frontend` folder.

---

## 3. Additional Tests (Plan)

### 3.1 Security Testing

These tests check NFR-01: only the right users can reach the data, and harmful requests are refused.

| Test ID | Case | Pass criterion |
|---|---|---|
| SEC-01 | Send requests to protected endpoints without signing in | Every request is refused with 401 |
| SEC-02 | Use an expired, forged, unsigned, or malformed token | Every token is refused with 401 |
| SEC-03 | Perform Household Admin actions as a Household Member | The action is refused with 403 and nothing changes |
| SEC-04 | Open or change the household, inventory, or receipts of another household | Access is refused and the data stays unchanged |
| SEC-05 | Look for another user's preferences, private recipes, or email address | No private data is returned |
| SEC-06 | Sign in 18 times in a row within one minute | Attempts 1–15 are processed and 16–18 are refused with 429 |
| SEC-07 | Put instructions that try to override the AI rules in a recipe request | The request is refused before it reaches the AI |
| SEC-08 | Upload a file that only pretends to be an image, or one above the size limit | The file is refused and not stored |
| SEC-09 | Cause an internal error | The response does not show internal details |

**Tools:** pytest and FastAPI TestClient for all cases, and a Python script that repeats SEC-06 on a running copy of the system.  
**Setup:** A separate PostgreSQL test database with users in different roles and households. The AI services are mocked.

### 3.2 Performance Testing

These tests check NFR-02 under normal expected usage, which is taken as 25 users at the same time.

| Test ID | Case | Pass criterion |
|---|---|---|
| PERF-01 | 25 users browse the feeds, react, comment, open profiles, and manage households for 4 minutes | For every action, 95% of requests finish within 2 seconds and fewer than 1% fail |
| PERF-02 | 25 users work with the inventory, shopping list, and recipes for 4 minutes | For every action, 95% of requests finish within 2 seconds and fewer than 1% fail |
| PERF-03 | Open the Social, My Houses, Inventory, Shopping List, Recipe, and Profile pages on a simulated mid-range phone, 5 times each | The median layout shift of every page is at most 0.1. Loading times and performance scores are given in Section 4.3. |

**Tools:** Locust 2.46.0 for PERF-01 and PERF-02, and Lighthouse 13.9.1 for PERF-03.  
**Setup:** A local Docker copy of the production system with the CPU and memory limits of the real server, so the live site is not affected. It holds 50 users with a household each, 400 posts, 2,900 comments, and 13,000 reactions. Users wait 1–3 seconds between actions, and request limits are turned off.

### 3.3 Load/Stress Testing

These tests show how the system behaves above normal usage and over a longer time.

| Test ID | Case | Pass criterion |
|---|---|---|
| LOAD-01 | Stress: increase from 10 to 150 users in five steps over 5 minutes | 95% of requests finish within 2 seconds and fewer than 1% fail |
| LOAD-02 | Spike: jump from 5 to 80 users in 10 seconds, stay for one minute, then return to 5 | 95% of requests finish within 2 seconds and fewer than 1% fail |
| LOAD-03 | Soak: keep 25 users active for 30 minutes | 95% of requests finish within 2 seconds, fewer than 1% fail, and memory stays below the server limit |
| LOAD-04 | Breakpoint: add 100 users every minute until a limit is exceeded, up to 1,000 users | The highest passing number of users is found and is above the normal 25 |
| LOAD-05 | Slow AI: 10 users read the feed while 20, then 30 users publish photos and each AI check takes 10 seconds | 95% of feed requests finish within 2 seconds |

**Tools:** Locust 2.46.0, and Docker statistics for CPU and memory.  
**Setup:** The same environment and data as in Section 3.2. In LOAD-05, a stand-in service replaces the AI and answers after 10 seconds.

### 3.4 User Acceptance Testing

The scenarios follow the user stories in Section 3.2 of the Requirements Specification v1.4. Team members act as the user and check whether each story is fulfilled in the complete application.

| Test ID | User stories | Scenario | Pass criterion |
|---|---|---|---|
| UAT-01 | SC-02, SC-03 | A new user registers, signs in, and creates a household | The household opens with the user as its Admin |
| UAT-02 | SC-03 | The Admin invites a friend, who accepts the invitation | Both users see the same household and inventory |
| UAT-03 | SC-06 | A member scans a receipt, reviews the items, and confirms them | Only the confirmed items are added to the inventory |
| UAT-04 | SC-08, SC-09 | A member requests a recipe and approves it | The recipe respects the preferences of the selected members, and its ingredients are deducted from the inventory once |
| UAT-05 | SC-10, SC-18 | A member generates a shopping list and completes the shopping trip | Low-stock items are listed and the bought items are added to the inventory |
| UAT-06 | SC-11, SC-16 | A user publishes a cooked meal, and a friend likes it and comments on it | The meal, the like, and the comment are visible to both users |

**Tools:** The live website on a desktop browser and a phone, and a result sheet with the outcome and comments for each scenario.  
**Setup:** Prepared accounts, a household with sample inventory, and a sample receipt. The real AI services are used.  
**Acceptance:** Every scenario is completed without a blocking problem. Comments are recorded and reported in Section 4.3.

---

## 4. Test Results

### 4.1 Implementation Summary and Test Coverage

**Build:** Final version of 24 December 2026. The performance and load tests ran on the version of 23 December 2026.  
**Test environment:** Windows 11, Python 3.12.5, PostgreSQL 16.15 in Docker, and Node.js 24.22.0. The library versions are those in Section 2.4.3. Automated tests create their own data in a separate test database.  
**Execution period and testers:** 23–24 December 2026, Softies

| Test group | Planned | Implemented | Passed | Failed | Blocked | Not run |
|---|---:|---:|---:|---:|---:|---:|
| Integration | 29 | 29 | 29 | 0 | 0 | 0 |
| Black box | 108 | 103 | 106 | 0 | 0 | 2 |
| Unit | 85 | 85 | 85 | 0 | 0 | 0 |
| Additional tests | 23 | 17 | 23 | 0 | 0 | 0 |
| **Total** | 245 | 234 | 243 | 0 | 0 | 2 |

Each integration and unit test ID stands for one test file. The integration files contain 546 tests and the unit files 954 tests.

Of the 108 black box cases, 103 are implemented as automated tests that cover the same flow and expected result. These tests check the backend and the frontend separately and replace the AI services. Of the other five cases, three were performed by hand, and BB-040 and BB-093 are not run because they need an AI outage. Of the additional tests, 17 are automated, and the six acceptance scenarios were performed by hand.

**Coverage method:** Use case path coverage

#### Option 2 — Use Case Path Coverage

The paths are the main, alternative, and exception flows of UC-01–UC-19. Their step sequences are defined in Section 3.4 of the Requirements Specification v1.4. A path that returns to an earlier step is counted once, however often the step is repeated.

| Use case | Paths | Test cases | Exercised/defined |
|---|---|---|---:|
| UC-01 | Main, A1 | BB-001–BB-002 | 2/2 |
| UC-02 | Main, A1–A3, E1 | BB-003–BB-009 | 5/5 |
| UC-03 | Main, A1–A6, E1–E3 | BB-010–BB-020 | 10/10 |
| UC-04 | Main, A1–A3 | BB-021–BB-026 | 4/4 |
| UC-05 | Main, A1–A3 | BB-027–BB-030 | 4/4 |
| UC-06 | Main, A1–A2, E1–E2 | BB-031–BB-035 | 5/5 |
| UC-07 | Main | BB-036 | 1/1 |
| UC-08 | Main, A1–A4, E1 | BB-037–BB-043 | 5/6 |
| UC-09 | Main, A1–A3, E1 | BB-044–BB-048 | 5/5 |
| UC-10 | Main, A1–A4 | BB-049–BB-053 | 5/5 |
| UC-11 | Main, A1–A3, E1 | BB-054–BB-058 | 5/5 |
| UC-12 | Main, A1–A2 | BB-059–BB-061 | 3/3 |
| UC-13 | Main, A1–A4 | BB-062–BB-067 | 5/5 |
| UC-14 | Main, A1–A4, E1–E3 | BB-068–BB-075 | 8/8 |
| UC-15 | Main, A1–A2, E1–E3 | BB-076–BB-081 | 6/6 |
| UC-16 | Main, A1–A4, E1–E2 | BB-082–BB-089 | 7/7 |
| UC-17 | Main, A1–A2, E1–E3 | BB-090–BB-095 | 6/6 |
| UC-18 | Main, A1–A4, E1 | BB-096–BB-102 | 6/6 |
| UC-19 | Main, A1–A3 | BB-103–BB-106 | 4/4 |
| **Total** | | | **96/97** |

**Path coverage (%) = distinct paths exercised ÷ all defined paths × 100**

**Calculation:** 96 ÷ 97 × 100 = 99.0%

The only uncovered path is UC-08 A2, the switch to the backup AI service, because it needs an outage of the primary service.

### 4.2 Test Execution Results

| Run ID | Test ID | Expected result | Actual result | Status | Evidence |
|---|---|---|---|---|---|
| RUN-01 | IT-01 | The application starts and answers the health check | As expected in 3 tests | Passed | `test_main.py` |
| RUN-02 | IT-02 to IT-06 | Accounts, photos, and profiles are managed, and invalid sign-ins and files are refused | As expected in 80 tests | Passed | `test_auth.py`, `test_account_settings_api.py`, `test_user_pp_api.py`, `test_media.py`, `test_users_api.py` |
| RUN-03 | IT-07 to IT-10 | Households, members, and invitations follow the Admin and Member permissions | As expected in 104 tests | Passed | `test_households_api.py`, `test_household_members_api.py`, `test_invitations_api.py`, `test_sent_invitations_api.py` |
| RUN-04 | IT-11 to IT-12 | Catalog and inventory changes are saved inside the household | As expected in 22 tests | Passed | `test_items_api.py`, `test_inventory_api.py` |
| RUN-05 | IT-13 | Only confirmed receipt items are added, and failures change nothing | As expected in 41 tests | Passed | `test_receipts_api.py` |
| RUN-06 | IT-14 to IT-15 | Preferences, allergies, and diets are saved for their owner | As expected in 30 tests | Passed | `test_preferences_api.py`, `test_diet.py` |
| RUN-07 | IT-16 to IT-18 | Recipes are generated and managed, and approval deducts ingredients once | As expected in 65 tests | Passed | `test_recipes_api.py`, `test_recipe_review_api.py`, `test_recipe_photos_api.py` |
| RUN-08 | IT-19 | Lists are generated from low stock, and trips update the inventory | As expected in 13 tests | Passed | `test_shopping_list_api.py` |
| RUN-09 | IT-20 | Friend requests and friendships are managed | As expected in 19 tests | Passed | `test_friends_api.py` |
| RUN-10 | IT-21 to IT-28 | Posts, feeds, comments, reactions, and notifications work for the permitted users | As expected in 165 tests | Passed | `test_friends_feed_api.py`, `test_meal_feed_api.py`, `test_meal_posts_api.py`, `test_my_posts_api.py`, `test_post_comments_api.py`, `test_post_reactions_api.py`, `test_post_notifications_api.py`, `test_post_recipe_photo_api.py` |
| RUN-11 | IT-29 | Database connections are released before every AI call | As expected in 4 tests | Passed | `test_ai_calls_release_connection.py` |
| RUN-12 | UNIT-01 to UNIT-22 | Security, validation, and service rules hold | All 310 tests passed | Passed | pytest report |
| RUN-13 | UNIT-23 to UNIT-34 | Models save and delete data correctly | All 72 tests passed | Passed | pytest report |
| RUN-14 | UNIT-35 to UNIT-43 | Navigation, account, preference, and household data code works | All 100 tests passed | Passed | Vitest report |
| RUN-15 | UNIT-44 | The household page works | One of 36 tests failed | Failed | Vitest report, DEF-04 |
| RUN-16 | UNIT-44 | The household page works | All 37 tests passed after the correction | Passed | Vitest report, retest |
| RUN-17 | UNIT-45 to UNIT-51 | Household and inventory screens work | All 75 tests passed | Passed | Vitest report |
| RUN-18 | UNIT-52 to UNIT-62 | Recipe and shopping screens work | All 126 tests passed | Passed | Vitest report |
| RUN-19 | UNIT-63 to UNIT-85 | Social screens and helpers work | All 234 tests passed | Passed | Vitest report |
| RUN-20 | BB-003 to BB-036, BB-038, BB-039, BB-041 to BB-092, BB-094 to BB-108 | As listed in Section 2.3.2 | As expected | Passed | pytest and Vitest reports |
| RUN-21 | BB-001, BB-002, BB-037 | As listed in Section 2.3.2 | As expected | Passed | Manual test |
| RUN-22 | BB-040, BB-093 | As listed in Section 2.3.2 | An AI outage is needed | Not run | — |
| RUN-23 | SEC-01 to SEC-09 | Criteria of Section 3.1 | As listed in Section 4.3 | Passed | pytest report, login limit script |
| RUN-24 | PERF-01 | Criterion of Section 3.2 | p95 18 ms, no errors | Passed | Locust report |
| RUN-25 | PERF-02 | Criterion of Section 3.2 | p95 25 ms, no errors | Passed | Locust report |
| RUN-26 | PERF-03 | Criterion of Section 3.2 | Layout shift at most 0.040 | Passed | Lighthouse report |
| RUN-27 | LOAD-01 | Criterion of Section 3.3 | p95 240 ms, no errors | Passed | Locust report |
| RUN-28 | LOAD-02 | Criterion of Section 3.3 | p95 35 ms, no errors | Passed | Locust report |
| RUN-29 | LOAD-03 | Criterion of Section 3.3 | p95 18 ms, no errors | Passed | Locust report |
| RUN-30 | LOAD-04 | Criterion of Section 3.3 | 500 users passed | Passed | Locust report |
| RUN-31 | LOAD-05 | Criterion of Section 3.3 | p95 at most 0.20 s | Passed | Locust report |
| RUN-32 | UAT-01 to UAT-06 | Criteria of Section 3.4 | All criteria met | Passed | Manual test by the team |

**Failures, blockers, and retests:**

| Defect ID | Test ID | Problem and impact | Corrective action | Retest | Status |
|---|---|---|---|---|---|
| DEF-01 | LOAD-04 | The system froze at around 200 users and 8.5% of the requests failed | At most 40 requests run at the same time, pull request #113 | 23 December version, RUN-30 | Resolved |
| DEF-02 | LOAD-05 | A slow AI check delayed the feed for all users, with a p95 of 9.0 seconds | Database connections are released before AI calls, pull request #113 | 23 December version, RUN-31 | Resolved |
| DEF-03 | PERF-03 | Content moved while the Recipe and My Houses pages loaded | The content appears after its data is loaded, pull request #117 | 23 December version with #117, RUN-26 | Resolved |
| DEF-04 | UNIT-44 | One test sometimes fails because it does not wait for the invitations to load; no fault was seen in the page itself | The test now waits for the invitation section | 24 December version, RUN-16 | Resolved |

The only failed test passed after it was corrected. BB-040 and BB-093 were not run, so the switch to the backup AI service and the refusal of new photos during an AI outage while editing a post are not confirmed.

### 4.3 Additional Test Results

**Security test results**

All nine cases passed in RUN-23.

| Test ID | Observed behavior |
|---|---|
| SEC-01 | All tested endpoints returned 401 |
| SEC-02 | Expired, forged, unsigned, and malformed tokens returned 401 |
| SEC-03 | The actions returned 403 and nothing changed |
| SEC-04 | Access was refused and the data stayed unchanged |
| SEC-05 | No preference, private recipe, or email address was returned |
| SEC-06 | Attempts 1–15 were processed, and 16–18 returned 429 |
| SEC-07 | The requests were refused before reaching the AI |
| SEC-08 | The files were refused and not stored |
| SEC-09 | Only a general error message was returned |

**Performance and load test results**

Measured on 23 December 2026. The page results also include pull request #117. p95 is the time within which 95% of the requests were answered. All tests in the first table passed without errors.

| Run ID | Test ID | Users | Requests | p95 | Slowest request |
|---|---|---:|---:|---:|---:|
| RUN-24 | PERF-01 | 25 | 9,777 | 18 ms | 80 ms |
| RUN-25 | PERF-02 | 25 | 3,505 | 25 ms | 146 ms |
| RUN-27 | LOAD-01 | 10 to 150 | 36,224 | 240 ms | 640 ms |
| RUN-28 | LOAD-02 | 5 to 80 | 11,496 | 35 ms | 207 ms |
| RUN-29 | LOAD-03 | 25 | 104,678 | 18 ms | 196 ms |

PERF-03 passed in RUN-26, because no page exceeds a layout shift of 0.1. The values are the medians of 5 runs, and scores are out of 100.

| Page | Performance score | Accessibility score | Largest content shown after | Layout shift | Download size |
|---|---:|---:|---:|---:|---:|
| Social | 79 | 96 | 5.9 s | 0.000 | 2.2 MB |
| My Houses | 96 | 95 | 2.7 s | 0.000 | 0.4 MB |
| Inventory | 96 | 97 | 2.7 s | 0.000 | 0.5 MB |
| Shopping List | 95 | 100 | 2.8 s | 0.040 | 0.3 MB |
| Recipe | 96 | 96 | 2.8 s | 0.000 | 0.4 MB |
| Profile | 96 | 95 | 2.5 s | 0.000 | 0.3 MB |

Further load test results:

- **LOAD-03:** Backend memory rose from about 103 MB to 133 MB in 30 minutes, far below the limit of 2,048 MB.
- **LOAD-04, RUN-30:** Passed. The system meets the criterion with up to 500 users, where p95 is 1.8 seconds. With 600 users, p95 rises to 2.3 seconds, still without errors. The server handles about 220 requests per second, and the backend CPU is the bottleneck.
- **LOAD-05, RUN-31:** Passed. The p95 of the feed is 0.20 seconds with 20 publishing users and 0.16 seconds with 30.

**Problems found and solved**

**The system froze at around 200 users.** The first breakpoint test passed with 100 users, but at the 200-user step the system stopped answering and 8.5% of the requests failed.

- **Cause:** Requests held a database connection while waiting for a free thread, and the threads waited for a free connection, so no request could finish.
- **Solution:** At most 40 requests, the number of available threads, now run at the same time, and the others wait. This was added in pull request #113.
- **Result:** With 200 users, there are no errors and p95 is 560 ms. The highest passing number of users rose from 100 to 500.

**A slow AI check delayed the feed for everyone.** With 20 users publishing photos, the p95 of the feed was 9.0 seconds.

- **Cause:** Each publishing request held its database connection until the AI answered.
- **Solution:** The connection is now released before every AI call, also in pull request #113.
- **Result:** The p95 of the feed fell to 0.2 seconds.

**Content moved while two pages loaded.** The layout shift was 0.612 on the Recipe page and 0.124 on the My Houses page, so a user could tap the wrong button. After pull request #117, it is 0.000 on both pages.

**User acceptance test results**

The team performed UAT-01 to UAT-06 by hand in RUN-32. All six scenarios met their pass criteria without a blocking problem.

**Interpretation and next steps:** BeeChef meets NFR-02 at normal load and still meets it with 500 users. The Social page is the slowest because its feed downloads 2.2 MB of mostly photos, so smaller photos are the next improvement. About 40 AI requests at the same moment still make other users wait, and a longer soak test is needed to show whether memory stops growing. The load tests ran once on a laptop copy limited to the server's resources, so the live site may respond somewhat more slowly.
