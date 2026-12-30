# 🛡️ SafePath AI

### Your Journey. Your Safety. Our Priority.

\<p align="center">
&#x20; \<strong>An AI-powered personal safety and intelligent route-planning platform designed to help people make safer travel decisions.\</strong>
\</p>

\<p align="center">
&#x20; 🌐 \<a href="[https://safepath-ai-platform-development.vercel.app/](https://safepath-ai-platform-development.vercel.app/)">Live Demo\</a> •
&#x20; 💻 \<a href="[https://github.com/Anubhavtiwari254/safepath-ai-platform-development](https://github.com/Anubhavtiwari254/safepath-ai-platform-development)">GitHub Repository\</a>
\</p>

---

## 🚀 Live Deployment

**Try SafePath AI here:**

🔗 [https://safepath-ai-platform-development.vercel.app/](https://safepath-ai-platform-development.vercel.app/)

---

## 📌 About the Project

SafePath AI is a worldwide personal safety and intelligent navigation platform that helps users make informed travel decisions through route alternatives, community safety reports, hazard mapping, and emergency assistance features.

The platform combines intelligent routing, explainable safety indicators, and community-powered reporting to improve travel awareness and personal safety.

**Our mission:** Make everyday journeys safer through technology, awareness, and community participation.

> ⚠️ Safety scores are estimated indicators, not guarantees of personal safety or crime probabilities. SafePath AI is not a replacement for emergency services.

---

## ✨ Key Features

### 🗺️ 1. Intelligent Route Planning

- Find alternative routes to your destination.
- Compare available travel routes.
- Access mode-aware routing.
- Explore geographical information through interactive maps.

### 🛡️ 2. Safety & Hazard Mapping

- Explore reported safety hazards.
- View hazard locations on an interactive map.
- Access report-weighted safety indicators.
- Discover potential risk areas along your journey.

### 👥 3. Community-Based Reporting

- Submit safety and hazard reports.
- Upload supporting images.
- Confirm existing hazard reports.
- Support community-driven safety awareness.
- Include moderation to help maintain report quality.

### 🚨 4. Emergency SOS Assistance

- Generate temporary emergency location-sharing links.
- Share your location with trusted contacts.
- Update or revoke emergency sharing.
- Use expiring SOS links for privacy protection.

### 📍 5. Trusted Contacts

- Add and manage trusted contacts.
- Keep important contacts accessible.
- Support emergency communication workflows.

### 🔐 6. Authentication & Privacy

- Secure user registration and login.
- Password hashing using scrypt.
- Cryptographically random session tokens.
- Privacy-conscious location sharing.
- Protection of sensitive image metadata.

---

## 🛠️ Technology Stack

| Technology         | Purpose                   |
| ------------------ | ------------------------- |
| Next.js            | Full-stack web framework  |
| React              | User interface            |
| TypeScript         | Type-safe development     |
| Tailwind CSS       | Styling foundation        |
| PostgreSQL         | Database                  |
| Drizzle ORM        | Database management       |
| Leaflet            | Interactive maps          |
| FastAPI            | Python safety engine      |
| Redis              | Caching and rate limiting |
| Valhalla / OSRM    | Route planning            |
| Photon / Nominatim | Geocoding                 |
| Docker             | Containerization          |
| Vercel             | Deployment                |

---

## 🏗️ Project Architecture

The application follows a modular architecture:

- **Frontend:** Next.js App Router, React, TypeScript.
- **Backend:** Next.js API routes.
- **Database:** PostgreSQL with Drizzle ORM.
- **Mapping:** Leaflet and configurable map tile providers.
- **Routing:** Valhalla, OSRM, and optional OpenRouteService.
- **Geocoding:** Photon and Nominatim.
- **Safety Engine:** Independent FastAPI service with a deterministic TypeScript fallback.
- **Caching:** Redis with a process-local fallback.

The safety engine uses explainable, rule-based scoring rather than claiming to use a trained predictive AI model.

---

## 📂 Project Structure

```text
safepath-ai-platform-development/
│
├── python_engine/
│   ├── main.py
│   └── requirements.txt
│
├── src/
│   ├── app/
│   ├── components/
│   └── ...
│
├── .env.example
├── Dockerfile
├── docker-compose.yml
├── drizzle.config.ts
├── next.config.ts
├── package.json
├── vercel.json
├── LICENSE
└── README.md
```

---

## ⚙️ Installation & Setup

Follow these steps to run SafePath AI locally.

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- Python 3.10+
- PostgreSQL (optional for demo mode; recommended for full functionality)
- Git

### Step 1: Clone the Repository

```bash
git clone https://github.com/Anubhavtiwari254/safepath-ai-platform-development.git
```

### Step 2: Navigate to the Project

```bash
cd safepath-ai-platform-development
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Configure Environment Variables

Copy the example environment file:

```bash
cp .env.example .env
```

Configure the required environment variables in `.env`.

Example:

```env
DATABASE_URL=your_postgresql_connection_string
REDIS_URL=
SAFETY_ENGINE_URL=
OPENROUTE_SERVICE_API_KEY=
```

Add optional map provider credentials if required.

### Step 5: Set Up the Database

```bash
npm run db:push
```

Database tables can also be initialized automatically on the first application request.

### Step 6: Start the Development Server

```bash
npm run dev
```

Open your browser:

```text
http://localhost:3000
```

---

## 🐍 Python Safety Engine (Optional)

SafePath AI includes an independent FastAPI-based Python service.

Navigate to the Python engine:

```bash
cd python_engine
```

Create a virtual environment:

```bash
python -m venv .venv
```

Activate it:

**Windows:**

```bash
.venv\Scripts\activate
```

**Linux / macOS:**

```bash
source .venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Run tests:

```bash
pytest -q
```

Start the FastAPI server:

```bash
uvicorn main:app --port 8100
```

Configure the application:

```env
SAFETY_ENGINE_URL=http://127.0.0.1:8100
```

---

## 🐳 Docker Deployment

SafePath AI also supports Docker Compose.

Run:

```bash
docker compose up --build
```

This starts the application services, including:

- Next.js application
- PostgreSQL / PostGIS
- Redis
- FastAPI safety engine

The web application runs on port `3000`.

---

## ☁️ Deployment on Vercel

SafePath AI is configured for Vercel deployment.

### Deployment Steps

1. Visit [Vercel](https://vercel.com/).
2. Import the GitHub repository.
3. Select Next.js as the framework.
4. Configure the required environment variables.
5. Connect a PostgreSQL database for persistent application functionality.
6. Deploy the project.

### Environment Variables

Configure the following variables according to your deployment requirements:

| Variable                    | Description                |
| --------------------------- | -------------------------- |
| `DATABASE_URL`              | PostgreSQL connection      |
| `REDIS_URL`                 | Redis connection           |
| `SAFETY_ENGINE_URL`         | Python safety engine URL   |
| `OPENROUTE_SERVICE_API_KEY` | Optional routing API key   |
| `TILE_PROVIDER`             | Map tile provider          |
| `CARTO_API_KEY`             | Optional CARTO credentials |

After deployment, verify the application health endpoint:

```text
https://safepath-ai-platform-development.vercel.app/api/health
```

---

## 🔗 Main API Endpoints

| Method | Endpoint                   | Description               |
| ------ | -------------------------- | ------------------------- |
| GET    | `/api/geocode/search`      | Search locations          |
| GET    | `/api/geocode/reverse`     | Reverse geocoding         |
| POST   | `/api/routes/plan`         | Plan routes               |
| POST   | `/api/routes/saved`        | Save routes               |
| GET    | `/api/hazards`             | Retrieve hazard reports   |
| POST   | `/api/hazards`             | Submit hazard reports     |
| POST   | `/api/hazards/:id/confirm` | Confirm a hazard          |
| POST   | `/api/auth/register`       | User registration         |
| POST   | `/api/auth/login`          | User login                |
| POST   | `/api/auth/logout`         | User logout               |
| GET    | `/api/contacts`            | Retrieve trusted contacts |
| POST   | `/api/contacts`            | Add trusted contacts      |
| POST   | `/api/emergency/share`     | Create SOS sharing link   |
| POST   | `/api/emergency/update`    | Update shared location    |
| POST   | `/api/emergency/revoke`    | Revoke SOS sharing        |
| GET    | `/api/emergency/numbers`   | Emergency numbers         |
| GET    | `/api/health`              | Application health check  |

---

## 🔒 Security & Privacy

SafePath AI prioritizes user privacy and responsible handling of personal information.

- Passwords are secured using salted scrypt hashing.
- Session and SOS tokens use cryptographically secure randomness.
- Only SHA-256 hashes of tokens are stored.
- Emergency sharing links expire after 15–60 minutes.
- Users can revoke emergency sharing.
- Uploaded images are processed to remove EXIF and GPS metadata.
- Public hazard reports do not expose reporter identities or private contact details.
- Location information in public reports is rounded to approximately 100 metres.
- Emergency notifications require explicit user action.

**Privacy is a priority, not an optional feature.**

---

## 🧪 Validation & Testing

Run the following commands to validate the application:

```bash
npx next typegen
```

```bash
npm exec tsc -- --noEmit --pretty false
```

```bash
npm run lint
```

```bash
npm run build
```

For Python engine tests:

```bash
cd python_engine
pytest -q
```

---

## 🔮 Future Enhancements

Potential future improvements include:

- More advanced personalized safety recommendations.
- Expanded real-time community safety updates.
- Improved route risk visualization.
- Additional emergency communication integrations.
- Enhanced analytics and reporting.
- More map and routing provider integrations.

---

## 🤝 Contributing

Contributions, suggestions, and feedback are welcome!

1. Fork the repository.
2. Create a new branch.

```bash
git checkout -b feature/your-feature-name
```

3. Commit your changes.

```bash
git commit -m "Add: your feature description"
```

4. Push your branch.

```bash
git push origin feature/your-feature-name
```

5. Open a Pull Request.

---

## 📜 License

This project is licensed under the **GNU General Public License v3.0 (GPL-3.0)**.

See the [LICENSE](LICENSE) file for details.

---

## 👨‍💻 Project Information

**Project Name:** SafePath AI

**Repository:** [Anubhavtiwari254/safepath-ai-platform-development](https://github.com/Anubhavtiwari254/safepath-ai-platform-development)

**Live Application:** [https://safepath-ai-platform-development.vercel.app/](https://safepath-ai-platform-development.vercel.app/)

**Upstream Project:** [The Foss Club – SafePath](https://github.com/thefossclub/SafePath)

---

\<p align="center">   \<strong>🛡️ SafePath AI — Your Journey. Your Safety. Our Priority.\</strong>   \<br/>   Built to make journeys smarter, safer, and more informed. \</p>
