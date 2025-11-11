# TypeScript Validator Example

**Demonstrates Sandbox SDK + Dynamic Workers through on-demand TypeScript compilation and execution.**

This example shows how to combine Sandbox SDK (for compilation with npm dependencies) and Dynamic Workers (for fast code execution) to build a TypeScript schema validator.

## What It Does

1. **Compilation (Sandbox SDK)**: Compiles user-written TypeScript schemas using esbuild with pre-installed zod in an isolated container (~300ms)
2. **Execution (Dynamic Workers)**: Loads and runs the compiled code instantly (<10ms)
3. **Caching (Durable Object)**: Stores compiled bundles to skip recompilation when schema hasn't changed

## Getting Started

### Prerequisites

- Docker running locally
- Node.js 16.17.0+
- Cloudflare account (for deployment)

### Local Development

```bash
# Install dependencies
npm install

# Start dev server
npm run dev
```

Visit http://localhost:8787 and:

1. Write a TypeScript schema using zod
2. Provide test data as JSON
3. Click "Validate" to see compilation + execution

**First validation**: ~300ms (compiles with esbuild)
**Subsequent validations** (same schema): <10ms (uses cached bundle)

### Deployment

```bash
npm run deploy
```

> **Note:** Dynamic Workers are in closed beta. [Sign up here](https://forms.gle/MoeDxE9wNiqdf8ri9)

## Architecture

```
Browser → Main Worker → Compiler DO
                           ├─ Sandbox SDK (compile)
                           └─ Dynamic Worker (execute)
```

**Key Insight**: Sandbox SDK handles work that can't run in regular Workers (bundling with dependencies), while Dynamic Workers provide instant execution with optional caching. Dependencies are pre-installed in the Docker image for faster compilation.

## Use Cases

This pattern is useful for:

- User-submitted code execution
- Dynamic API validators
- Custom business rules engines
- Edge code generators

## Learn More

- [Sandbox SDK Docs](https://developers.cloudflare.com/sandbox/)
- [Dynamic Workers Docs](https://developers.cloudflare.com/workers/runtime-apis/bindings/worker-loader/)
- [Design Doc](../../docs/plans/2025-11-11-typescript-validator-design.md)
