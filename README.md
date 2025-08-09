# DNS Checker Application

A modern full-stack DNS checker application that manages server configurations and verifies if domains resolve to expected server IPs.

## Features

- **Server Management**: Add, edit, and delete server configurations (name + IP pairs)
- **DNS Resolution**: Check domains against expected server IPs
- **Mismatch Detection**: Highlight discrepancies between expected and actual IPs
- **Modern UI**: Dark-themed interface with glass morphism effects
- **Real-time Validation**: Input validation for domains and IP addresses
- **Export Functionality**: Export DNS check results as JSON
- **Rate Limiting**: Built-in protection against excessive DNS queries

## Tech Stack

### Backend
- Node.js with Express
- Native DNS resolution using `dns.promises`
- In-memory storage for servers
- Rate limiting and input validation
- CORS configuration

### Frontend
- React 18 with TypeScript
- Tailwind CSS for styling
- Vite for development and building
- React Hot Toast for notifications
- Heroicons for UI icons

### Infrastructure
- Docker & Docker Compose
- Nginx for production serving
- Health checks and auto-restart

## Quick Start

### Prerequisites
- Docker Desktop
- Git

### Development Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd dns-checker
   ```

2. **Start with Docker Compose**
   ```bash
   docker-compose up --build
   ```

3. **Access the application**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:3001
   - Health check: http://localhost:3001/health

### Production Deployment

```bash
# Build and run production containers
docker-compose -f docker-compose.prod.yml up --build -d
```

- Application: http://localhost
- Backend API: http://localhost:3001

## API Endpoints

### Servers
- `GET /api/servers` - List all servers
- `POST /api/servers` - Add new server
- `PUT /api/servers/:id` - Update server
- `DELETE /api/servers/:id` - Delete server

### DNS
- `POST /api/dns/check` - Check domain against servers
- `DELETE /api/dns/cache` - Clear DNS cache

### Utility
- `GET /health` - Health check endpoint
- `GET /api` - API information

## Project Structure

```
dns-checker/
├── backend/                 # Node.js Express API
│   ├── src/
│   │   ├── controllers/     # Request handlers
│   │   ├── services/        # Business logic
│   │   ├── middleware/      # Express middleware
│   │   ├── routes/          # API routes
│   │   ├── storage/         # In-memory storage
│   │   └── utils/           # Utilities
│   └── Dockerfile
├── frontend/                # React TypeScript app
│   ├── src/
│   │   ├── components/      # React components
│   │   ├── services/        # API client
│   │   ├── types/           # TypeScript types
│   │   └── App.tsx
│   ├── Dockerfile
│   └── Dockerfile.prod      # Production build
├── docker-compose.yml       # Development
├── docker-compose.prod.yml  # Production
└── README.md
```

## Usage

### Adding Servers

1. In the "Server Management" section, enter:
   - **Server Name**: A descriptive name (1-50 characters)
   - **IP Address**: Valid IPv4 address (e.g., 192.168.1.1)
2. Click "Add Server"
3. Server appears in the grid below

### Checking DNS

1. In the "DNS Checker" section, enter a domain name
2. Select servers to check against using checkboxes
3. Click "Check DNS"
4. Results appear in the "DNS Check Results" section

### Understanding Results

- **Green badges**: Domain resolves to expected IP (match)
- **Red badges**: Domain doesn't resolve to expected IP (mismatch)
- **Copy button**: Click to copy IP addresses to clipboard
- **Export button**: Download results as JSON file

## Development Commands

### Backend
```bash
cd backend
npm install
npm run dev        # Development with auto-restart
npm start          # Production start
```

### Frontend
```bash
cd frontend
npm install
npm run dev        # Development server
npm run build      # Production build
npm run preview    # Preview production build
```

### Docker Commands
```bash
# Development
docker-compose up --build
docker-compose logs -f backend
docker-compose logs -f frontend

# Production
docker-compose -f docker-compose.prod.yml up --build -d
docker-compose -f docker-compose.prod.yml logs

# Cleanup
docker-compose down
docker system prune
```

## Configuration

### Environment Variables

#### Backend
- `NODE_ENV`: Environment (development/production)
- `PORT`: Server port (default: 3001)

#### Frontend
- `VITE_API_URL`: Backend API URL (default: http://localhost:3001)

### Rate Limiting

DNS check requests are limited to 10 requests per minute per IP address to prevent abuse.

## Security Features

- Input sanitization and validation
- CORS protection
- Rate limiting on DNS endpoints
- No sensitive data logging
- Secure headers in production

## Performance Optimizations

- DNS response caching (5-minute TTL)
- Gzip compression in production
- Static asset caching
- Debounced user inputs
- Efficient memory cleanup

## Troubleshooting

### Common Issues

1. **Port conflicts**: Change ports in docker-compose.yml
2. **CORS errors**: Verify VITE_API_URL matches backend port
3. **DNS resolution fails**: Check network connectivity
4. **Docker build fails**: Ensure Docker Desktop is running

### Logs
```bash
# View application logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f backend
docker-compose logs -f frontend
```

### Health Checks
```bash
# Backend health
curl http://localhost:3001/health

# API info
curl http://localhost:3001/api
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License.