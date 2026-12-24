# Project Charter: BeeChef

## 1. Project Purpose and Objectives
This project aims to develop a web-based smart household management system designed to track food inventory, minimize food waste, and streamline meal planning.
The application allows users to manage shared households with role-based access, update inventory via receipt scanning or manual entry,
and generate dynamic AI-driven recipes based on available ingredients, kitchen appliances, and specific dietary preferences.
Approved meals automatically deduct used ingredients from the inventory, while cooking history and current stock are used to generate smart shopping lists for low-stock items.
Users can also create their own recipes, save their favorite meals, and share what they cook with their friends.

## 2. Stakeholders & Roles
* **Product Owner:** Eren Söylemez
* **Software Engineering Team:**
	* Eren Söylemez			: Product Owner / Full Stack Developer
    * Erdem Toruk			: Scrum Master / Full Stack Developer
    * Ahmet Yasir Göktepe	: DevOps Manager / Full Stack Developer
    * Mehmet Akif Ögrenir	: Test Manager / Full Stack Developer
    * Celal Gündoğdu 		: UX Manager / Full Stack Developer
* **GH Repo/Project URL:** [BeeChef](https://github.com/S0fties/BeeChef)

## 3. Project Scope

### Project domain
**Food-Tech & Smart Household Management.** The primary customers and key users include families, shared student apartments, and households with domestic helpers
who want to collaboratively manage kitchen inventory, reduce daily decision fatigue regarding meals, and prevent food waste.

### In-Scope 
* **Web application + PWA integration:** responsive, cross-platform web app optimized for desktop and mobile use, with installable PWA capabilities.
* **Authentication & Household Management:** Creating and leaving homes, inviting friends as members, and managing role-based permissions.
* **Inventory Management:** Adding/removing household items (ingredients, appliances) manually and automatically extracting items from uploaded receipt images using Vision AI. 
* **Personal Preferences Section:** Users can manage dietary preferences and restrictions such as veganism, vegetarianism, allergies, preferred and restricted ingredients, and other personal food-related preferences from a dedicated personal preferences tab.
* **Stock Update System:** Reviewing, approving, or rejecting AI-generated recipes, which triggers the automatic deduction of used ingredients from the stock.
* **Smart Shopping List:** Automatically identifying depleted or low-stock items, generating an interactive shopping list, and adding purchased items to the inventory.
* **Social Media Feed:** Global and Friends timelines where users can share meals, like or dislike posts, comment on them, add friends, and see how many new posts their friends have shared.

### Out-of-Scope 
* **Real-time Grocery Market Integration:** Automated direct purchasing or API checkout with delivery services.
* **IoT Hardware Integration:** Connecting directly to smart fridges or physical kitchen sensors.
* **Medical & Caloric Tracking:** Professional medical diet planning, macro/micro nutrient counting, or health data integration.
* **Subscription System:** No paid subscription model, premium tiers, or recurring membership features will be included in this project.
* **Expiration Date Tracking:** Manual or automated monitoring of ingredient shelf life, spoilage predictions, and expiration alerts for items.

## 4. Technology Stack

### 4.1. Backend Stack
- **Framework:** Python (FastAPI)
- **Database:** PostgreSQL (SQLAlchemy & Alembic)
- **Authentication:** JWT (JSON Web Tokens)
- **Media Storage:** PostgreSQL for photos, temporary private server storage for receipt images
- **DevOps:** Docker, GitHub Actions (CI/CD), Caddy

### 4.2. Frontend Stack
- **Framework:** React.js (Vite)
- **PWA:** Service Workers (Offline support & installability)
- **Styling:** Tailwind CSS

### 4.3. AI Stack
- **Vision API:** Google Gemini API for receipt text and item extraction, and photo moderation
- **Recipe Generation API:** Groq API (primary) and Google Gemini API (backup) for personalized recipe recommendations
- **Orchestration:** Direct API integration with automatic provider fallback and structured output validation (Pydantic)

## 5. Project Milestones
| Deliverable                       | Deadline          |
|---                                |---                |
| Project Charter                   | 05.10.2026 23:59  |
| Project Plan                      | 19.10.2026 23:59  |
| Requirement Specification Report  | 02.11.2026 23:59  |
| Requirement Analysis Report       | 23.11.2026 23:59  |
| Software Design Report            | 21.12.2026 23:59  |
| Software Test Report              | 28.12.2026 23:59  |
| Codebase                          | 24.12.2026 23:59  |
| Demo                              | 25.12.2026 23:59  |
| Presentation                      | 28.12.2026 23:59  |