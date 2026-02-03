# Contour

An open-source LaTeX editor with AI assistance for researchers and academics.

## Features

- **AI-Powered Assistance** - Chat interface, tab autocomplete, and Cmd+K quick actions for writing, proofreading, and formatting
- **Smart Citations** - Integrates with Mendeley, Zotero, and EndNote reference managers
- **Collaboration** - Built-in Git integration and collaborative comments
- **Live PDF Preview** - Instant rendering of your LaTeX documents
- **Professional Editor** - Full-featured code editing with syntax highlighting and auto-completion
- **Project Management** - Organize multiple LaTeX projects with file tree navigation
- **Customizable** - Themes, layouts, and keyboard shortcuts
- **Self-Hostable** - Choose from leading AI providers (OpenAI, Anthropic, Google) and maintain full control of your documents

## Table of Contents

- [Quick Start](#quick-start)
- [Self-Hosting](#self-hosting)
- [Development](#development)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Tech Stack](#tech-stack)
- [Contributing](#contributing)
- [License](#license)

## Quick Start

### Prerequisites

- Node.js 18+ and npm
- Docker (for LaTeX compilation)
- Anthropic API key ([get one here](https://console.anthropic.com/))

### Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/contour.git
cd contour
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cd backend
cp .env.example .env
```

Edit `backend/.env` and add your Anthropic API key:
```env
ANTHROPIC_API_KEY=your-api-key-here
```

4. Build the LaTeX worker Docker image:
```bash
cd latex-worker
docker build -t latex-worker .
cd ..
```

5. Start the development servers:
```bash
npm run dev
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3001

## Self-Hosting

### Docker Deployment (Recommended)

Coming soon - Docker Compose configuration for easy deployment.

### Manual Deployment

#### 1. Build the Application

```bash
# Install dependencies
npm install

# Build frontend and backend
npm run build
```

#### 2. Set Up Environment Variables

Create a `backend/.env` file with the following variables:

```env
# Required: Anthropic API key for AI features
ANTHROPIC_API_KEY=your-api-key-here

# Optional: Configure server ports
PORT=3001
```

#### 3. Set Up LaTeX Worker

Build the Docker image for LaTeX compilation:

```bash
cd latex-worker
docker build -t latex-worker .
```

Ensure Docker is running on your host machine.

#### 4. Start the Services

```bash
# Start backend server
cd backend
npm start

# Serve frontend (use a web server like nginx or serve)
cd frontend
npx serve -s dist -p 5173
```

#### 5. Configure Reverse Proxy (Optional)

For production deployments, configure a reverse proxy (nginx, Caddy, etc.) to:
- Serve the frontend static files
- Proxy API requests to the backend
- Enable HTTPS with SSL certificates

Example nginx configuration:

```nginx
server {
    listen 80;
    server_name your-domain.com;

    # Frontend
    location / {
        root /path/to/contour/frontend/dist;
        try_files $uri $uri/ /index.html;
    }

    # Backend API
    location /api {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

## Development

### Project Structure

```
contour/
├── frontend/          # React + TypeScript frontend (Vite)
│   ├── src/
│   │   ├── components/    # React components
│   │   ├── contexts/      # React context providers
│   │   ├── hooks/         # Custom React hooks
│   │   ├── services/      # API services
│   │   └── utils/         # Utility functions
│   └── package.json
├── backend/           # Node.js + Express API server
│   ├── src/
│   │   ├── llm/          # AI/LLM integration
│   │   └── server.ts     # Express server
│   └── package.json
├── latex-worker/      # Docker-based LaTeX compilation service
│   ├── Dockerfile
│   └── compile.sh
└── package.json       # Root workspace configuration
```

### Development Workflow

#### Running Development Servers

**Option 1: Run all services together**
```bash
npm run dev
```

**Option 2: Run services individually**
```bash
# Terminal 1 - Frontend (port 5173)
npm run dev:frontend

# Terminal 2 - Backend (port 3001)
npm run dev:backend
```

#### Building for Production

```bash
# Build all
npm run build

# Build individually
npm run build:frontend
npm run build:backend
```

#### Linting

```bash
npm run lint:frontend
```

### Testing

```bash
# Frontend tests (when available)
npm run test:frontend

# Backend tests (when available)
npm run test:backend
```

## Configuration

### Environment Variables

All environment variables are configured in the `backend/.env` file. Use `backend/.env.example` as a template.

#### Required Variables

- `ANTHROPIC_API_KEY` - Your Anthropic API key for AI features. Get one at [Anthropic Console](https://console.anthropic.com/)

#### Optional Variables

- `PORT` - Backend server port (default: 3001)
- `NODE_ENV` - Environment mode (`development`, `production`, `test`)

### Frontend Configuration

Frontend configuration is handled through Vite. See `frontend/vite.config.ts` for build and development settings.

## Tech Stack

### Frontend
- **React 18** - UI library
- **TypeScript** - Type-safe JavaScript
- **Vite** - Fast build tool and dev server
- **Monaco Editor** - VS Code's editor component
- **PDF.js** - PDF rendering
- **Tailwind CSS** - Utility-first CSS framework
- **React Router** - Client-side routing
- **Lucide React** - Icon library

### Backend
- **Node.js** - JavaScript runtime
- **Express** - Web framework
- **Anthropic Claude API** - AI integration
- **TypeScript** - Type-safe JavaScript
- **CORS** - Cross-origin resource sharing

### LaTeX Worker
- **Docker** - Containerization
- **TeX Live** - LaTeX distribution
- **pdflatex** - PDF generation

## Contributing

We welcome contributions from the community! Here's how you can help:

### Getting Started

1. **Fork the repository** on GitHub
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/your-username/contour.git
   cd contour
   ```
3. **Create a feature branch**:
   ```bash
   git checkout -b feature/your-feature-name
   ```
4. **Make your changes** and commit them with clear, descriptive messages
5. **Push to your fork**:
   ```bash
   git push origin feature/your-feature-name
   ```
6. **Open a Pull Request** against the `main` branch

### Development Guidelines

- **Code Style**: Follow the existing code style. Run linters before committing.
- **TypeScript**: Maintain type safety - avoid `any` types when possible.
- **Testing**: Add tests for new features (when test infrastructure is available).
- **Documentation**: Update documentation for any user-facing changes.
- **Commits**: Write clear, concise commit messages. Use conventional commits format:
  - `feat:` for new features
  - `fix:` for bug fixes
  - `docs:` for documentation changes
  - `refactor:` for code refactoring
  - `test:` for adding tests
  - `chore:` for maintenance tasks

### What to Contribute

- **Bug Fixes** - Found a bug? We'd love a fix!
- **Features** - Have an idea? Open an issue first to discuss it.
- **Documentation** - Improvements to docs are always welcome.
- **Tests** - Help us improve code coverage.
- **UI/UX** - Design improvements and user experience enhancements.

### Reporting Issues

- Use the GitHub issue tracker
- Check if the issue already exists before creating a new one
- Include clear steps to reproduce the issue
- Add screenshots or error messages when relevant
- Specify your environment (OS, Node version, browser, etc.)

### Questions?

- Open a GitHub Discussion for questions
- Check existing issues and discussions first

## License

This project is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0)**.

This means:
- You can use, modify, and distribute this software freely
- You can use it for commercial purposes
- Source code must be made available when you distribute the software
- If you run a modified version on a server, you must make the source available to users

See the [LICENSE](LICENSE) file for the full license text.

**Important**: If you modify Contour and run it as a network service, the AGPL requires you to make your modified source code available to users of that service.

## Acknowledgments

- Built with [React](https://react.dev/)
- Editor powered by [Monaco Editor](https://microsoft.github.io/monaco-editor/)
- PDF rendering by [PDF.js](https://mozilla.github.io/pdf.js/)
- AI features powered by [Anthropic Claude](https://www.anthropic.com/)

## Support

If you find Contour useful, please consider:
- Starring the repository
- Reporting bugs
- Suggesting new features
- Contributing code or documentation

---

Made by the Contour community
