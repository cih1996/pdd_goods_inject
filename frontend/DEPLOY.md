# Frontend Deployment Guide

This project is a React-based frontend for the Android Injector management system.

## Prerequisites

- Docker and Docker Compose installed on your machine.
- The WebSocket server should be running on `ws://127.0.0.1:1001` (or accessible from the browser).

## Development

To run locally in development mode:

```bash
npm install
npm run dev
```

## Production Deployment

We use Docker to build and serve the application with Nginx.

### 1. Build and Run

Run the following command in this directory:

```bash
docker-compose up -d --build
```

### 2. Access the Application

Open your browser and navigate to:

[http://localhost:3000](http://localhost:3000)

## Project Structure

- `src/api`: WebSocket service communication.
- `src/components`: Reusable UI components.
- `src/pages`: Application pages (Login, Dashboard).
- `src/types`: TypeScript definitions for API data.

## Configuration

The WebSocket URL is currently configured in `src/api/ws.ts`.
