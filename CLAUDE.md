# PaperLineage

Research tool that traces a paper's direct citation neighborhood, maps likely GitHub implementations, and scores repository runnability using Spring Boot, Neo4j, pgvector, and a single Groq call per chat message.

## Hard constraints
- Zero cost. All APIs free. No GPU. Deploys to Render free tier.
- No LLM during ingestion. Pipeline is deterministic Java services only.
- Java 21 + Spring Boot 3.3.x. Maven. No Kotlin, no Quarkus, no Gradle.
- Single Groq API call per chat message. Model: llama-3.3-70b-versatile. Never call LLM during ingestion.
- No LangChain4j. No Ollama. No Docker Compose locally.

## Architecture
Frontend  →  React 18 + Vite + TypeScript + D3.js  →  Vercel
Backend   →  Spring Boot 3.3                        →  Render
Graph DB  →  Neo4j AuraDB free tier
Vector DB →  pgvector on Supabase free tier
Embed API →  Cohere embed-english-light-v3.0 (384 dimensions)
Chat LLM  →  Groq (llama-3.3-70b-versatile, free tier, only on user chat messages)
Data APIs →  arXiv, Semantic Scholar, GitHub, Papers With Code, HuggingFace Hub

## Package structure
com.paperlineage.ingestion   — IngestionService, CitationFetcher, RepoSearcher, FidelityScorer
com.paperlineage.chat        — ChatService, HybridQueryEngine
com.paperlineage.graph       — Neo4j repositories and domain nodes
com.paperlineage.vector      — pgvector client and EmbeddingClient
com.paperlineage.api         — REST controllers and WebSocket handler
com.paperlineage.config      — Spring config, beans, properties

## Data flows

### Ingestion (zero LLM)
POST /api/ingest?arxivId=... →
  1. arXiv API → fetch metadata
  2. PDFBox → parse abstract + methods section text
  3. Semantic Scholar → fetch forward + backward citations
  4. GitHub Search API → find repos implementing the paper
  5. Cohere → embed paper sections + repository descriptions
  6. Explicit heuristics → compute runnability score per repo (no LLM)
  7. Neo4j → write (:Paper), (:Repo), (:Author) nodes with [:CITES], [:IMPLEMENTED_BY] edges
  8. pgvector → store embeddings
  9. Cache result by arXiv ID for the process lifetime

### Chat (one LLM call)
WebSocket message →
  1. pgvector similarity search → top-k relevant chunks
  2. Neo4j graph traversal → structurally related entities
  3. Merge + rank results → 800-word context window
  4. Single Groq LLaMA API call → stream answer back via WebSocket

## Conventions
- Java 21 records for all DTOs. No Lombok. No setters. Immutable only.
- Wrap all API responses in: record ApiResponse<T>(T data, String error, Map<String,Object> meta)
- @Cacheable on IngestionService.ingest() keyed by arXiv ID
- All secrets via env vars only. application.yml uses ${VAR_NAME:} placeholders.
- Tests: JUnit 5 + AssertJ. Keep unit tests deterministic; gate live integration tests on explicit environment variables.
- Logging: SLF4J structured only. Zero System.out.

## Env vars required
GROQ_API_KEY
COHERE_API_KEY
GITHUB_TOKEN
SEMANTIC_SCHOLAR_API_KEY
NEO4J_URI
NEO4J_USERNAME
NEO4J_PASSWORD
SUPABASE_URL
SUPABASE_SERVICE_KEY

## Current priorities
1. Keep the documented setup, API routes, and deployment configuration synchronized.
2. Return real forward/backward citation nodes to the frontend, not only counts.
3. Make ingestion bounded, observable, and idempotent before expanding provider coverage.
4. Ground repository analysis and run guides in fetched repository files before presenting them as authoritative.
5. Require backend verification and frontend production builds in CI.
