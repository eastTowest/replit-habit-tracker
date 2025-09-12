# Overview

This is a modern habit tracking web application built with React, TypeScript, and Express.js. The application helps users create, manage, and track their daily habits with visual progress indicators, streak tracking, and calendar visualization. It features a clean, modern UI built with shadcn/ui components and Tailwind CSS, providing users with an intuitive way to build and maintain healthy habits.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture
- **Framework**: React 18 with TypeScript for type safety and modern development
- **Routing**: Wouter for lightweight client-side routing
- **State Management**: TanStack Query (React Query) for server state management and caching
- **UI Components**: shadcn/ui component library built on Radix UI primitives
- **Styling**: Tailwind CSS with CSS custom properties for theming
- **Form Handling**: React Hook Form with Zod validation for robust form management
- **Build Tool**: Vite for fast development and optimized production builds

## Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules for modern JavaScript features
- **API Design**: RESTful API with JSON responses
- **Data Validation**: Zod schemas for request/response validation
- **Error Handling**: Centralized error middleware with proper HTTP status codes
- **Development**: Hot module replacement and automatic server restart with tsx

## Data Storage
- **Database**: PostgreSQL with Drizzle ORM for type-safe database operations
- **Schema Management**: Drizzle Kit for database migrations and schema changes
- **Connection**: Neon Database serverless PostgreSQL for cloud hosting
- **Backup Strategy**: In-memory storage fallback with MemStorage class for development

## Database Schema
- **Habits Table**: Stores habit definitions with name, description, frequency settings
- **Habit Completions Table**: Tracks daily completions with timestamps and date indexing
- **Relationships**: Foreign key relationship between habits and completions

## Authentication & Authorization
- **Session Management**: Express sessions with PostgreSQL session store
- **Security**: CORS configuration and secure cookie handling
- **State**: Currently using memory-based storage, designed for future auth integration

## Key Features
- **Habit Management**: Create, update, delete habits with flexible frequency settings
- **Progress Tracking**: Real-time streak calculation and completion statistics
- **Calendar View**: Monthly calendar visualization showing completion patterns
- **Motivational System**: Dynamic motivational messages based on user progress
- **Responsive Design**: Mobile-first design with adaptive layouts

# External Dependencies

## Database Services
- **Neon Database**: Serverless PostgreSQL hosting with connection pooling
- **Connection Pool**: @neondatabase/serverless for optimized database connections

## UI & Design System
- **Radix UI**: Comprehensive set of accessible, unstyled UI primitives
- **Tailwind CSS**: Utility-first CSS framework for rapid UI development
- **Lucide React**: Beautiful, customizable SVG icon library
- **Class Variance Authority**: Utility for creating component variants

## Development Tools
- **TypeScript**: Static type checking and enhanced developer experience
- **Drizzle ORM**: Type-safe database toolkit with automatic migrations
- **Zod**: Schema validation library for runtime type checking
- **date-fns**: Modern JavaScript date utility library

## State Management
- **TanStack Query**: Powerful data synchronization for React applications
- **React Hook Form**: Performant forms with easy validation

## Build & Development
- **Vite**: Next generation frontend tooling for fast builds
- **ESBuild**: Fast JavaScript bundler for production builds
- **PostCSS**: CSS processing with Tailwind and autoprefixer plugins

## Session & Storage
- **connect-pg-simple**: PostgreSQL session store for Express sessions
- **Express Session**: Server-side session management middleware