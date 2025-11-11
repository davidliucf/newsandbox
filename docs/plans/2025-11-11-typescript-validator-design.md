# Go WASM Compiler Example: Demonstrating Sandbox SDK + Dynamic Worker Loaders

**Date:** 2025-11-11
**Status:** Design Approved
**Example Name:** `typescript-validator`

## Executive Summary

This example demonstrates the complementary relationship between Sandbox SDK and Dynamic Worker Loaders by building a simple Go-to-WASM compiler service. Users write Go functions in a web UI, the Sandbox SDK compiles them to WebAssembly using TinyGo, and Dynamic Worker Loaders execute the compiled WASM on-demand.

**Key Demonstration:**

- **Sandbox SDK** = Compiler primitive (heavy work, seconds)
- **Dynamic Worker Loaders** = Execution primitive (fast, milliseconds)
- **Pattern**: Ephemeral compilation - Go source compiled to WASM, held in memory, loaded per-request

## Mental Model: When to Use What

Based on the Cloudflare platform primitives:

### Dynamic Worker Loaders

- **Speed**: Milliseconds
- **Purpose**: Execute JavaScript/TypeScript business logic
- **Use Case**: Custom logic that changes frequently
- **Pattern**: Load code per-request, execute instantly (loader caches opportunistically)
- **Example**: Custom API handlers, personalized business rules

### Sandbox SDK

- **Speed**: Seconds
- **Purpose**: Heavy computation, full Linux environment
- **Use Case**: Running compilers, data analysis, system commands
- **Pattern**: Spin up container for compilation/processing, get output, destroy
- **Example**: Compiling code, running git operations, data transformation

### Together

```
Request → Main Worker (routing)
  → Dynamic Worker (user's custom WASM logic, 1ms load)
  → (if needed) Sandbox SDK (compilation, heavy processing)
  → Response
```

**The Key Insight**: Dynamic Workers are for fast execution of code you want to run repeatedly. Sandbox SDK is when you need actual system-level capabilities like compilers, interpreters, file systems, or multiple language runtimes.

## Problem Statement

**Goal**: Create a clear, focused example that demonstrates:

1. When to use Sandbox SDK (compilation/heavy work)
2. When to use Dynamic Worker Loaders (fast execution)
3. How to use them together effectively

**Non-Goals**:

- Building a production Go-on-Workers platform (syumai/workers already exists)
- Implementing full `net/http` compatibility
- Supporting complex stream conversion
- Production-grade error handling for all edge cases

**Why This Example**:

- Simple mental model: compilation vs execution
- Clear separation of concerns
- No AI complexity to obscure the primitives
- Demonstrates "code as data" pattern
- Builds on existing knowledge (syumai/workers proves it works)

## Architecture Overview

### System Components

```
┌─────────────────────────────────────────────────────┐
│           Main Worker (Router/Entry Point)          │
│  - Serves static web UI                             │
│  - Routes requests to Compiler DO                   │
└──────────────┬──────────────────────────────────────┘
               │
               ↓
┌─────────────────────────────────────────────────────┐
│            Compiler DO (Orchestrator)               │
│  - Generates session IDs                            │
│  - In-memory Map<sessionId, wasmBinary>             │
│  - Coordinates compilation & execution              │
└──────┬───────────────────────────────┬──────────────┘
       │                               │
       ↓                               ↓
┌────────────────┐          ┌─────────────────────────┐
│  Sandbox SDK   │          │ Dynamic Worker Loader   │
│  (Compilation) │          │     (Execution)         │
│                │          │                         │
│  - TinyGo      │          │ - Loads WASM from DO    │
│  - Go → WASM   │          │ - Executes function     │
│  - 2-10s       │          │ - Returns result        │
└────────────────┘          └─────────────────────────┘
```

**Key Insight**: Everything is ephemeral and in-memory. The Compiler DO holds compiled WASM binaries in a Map. If the DO restarts, all sessions are lost (which is fine for a demo).

### Request Flows

#### Flow 1: User Compiles Go Code

```
User submits Go code via web UI
    ↓
POST /compile with Go source code
    ↓
Compiler DO receives request
    ├─ Generate session ID: crypto.randomUUID() → "a7f3k2"
    ├─ Validate Go code (basic syntax check)
    └─ Get Sandbox DO for compilation
    ↓
Sandbox SDK (TinyGo compilation)
    ├─ Write Go source to /workspace/main.go
    ├─ Run: tinygo build -target=wasi -o main.wasm main.go
    ├─ Wait for compilation (2-10 seconds)
    └─ Read compiled WASM binary
    ↓
Compiler DO receives WASM binary
    ├─ Store in memory: this.compiled.set(sessionId, wasmBinary)
    └─ Destroy Sandbox container
    ↓
Return success response to user
    └─ { sessionId: "a7f3k2", url: "/api/a7f3k2" }
```

#### Flow 2: User Calls Their Custom API

```
GET /api/:sessionId?name=World
    ↓
Compiler DO receives request
    ├─ Extract sessionId from path
    ├─ Extract function args from query params
    └─ Get WASM from memory: this.compiled.get(sessionId)
    ↓
Dynamic Worker Loader
    ├─ Load WASM binary: env.LOADER.get(sessionId, () => ({
    │     modules: { "main.wasm": wasmBinary }
    │   }))
    ├─ Instantiate WASM (< 1ms, loader caches opportunistically)
    ├─ Call exported function: Handler(args)
    └─ Return result
    ↓
Compiler DO formats response
    └─ Return JSON: { result: "Hello, World!" }
```

### Data Flow Diagram

```
Go Source Code (text)
    ↓ [sent from browser]
TinyGo Compiler in Sandbox
    ↓ [2-10 seconds]
WASM Binary (ArrayBuffer)
    ↓ [stored in Compiler DO memory: Map<sessionId, wasm>]
Dynamic Worker Loader
    ↓ [reads from DO, < 1ms execution]
Result (JSON)
    ↓
User's API Response
```

**Lifecycle**: All data is ephemeral. When the Compiler DO restarts (which is rare but possible), all compiled WASM binaries are lost. Users simply recompile if needed.

## Key Components

### 1. Web UI (Simple HTML/JS)

**Location**: `examples/typescript-validator/public/index.html`

**Features**:

- Textarea for Go code
- "Compile" button
- Status indicator (compiling → ready)
- Auto-generated API endpoint URL
- "Test API" button with input field

**Example Go Code Template**:

```go
package main

func Handler(name string) string {
    return "Hello, " + name + "!"
}
```

### 2. Compiler DO (Orchestrator)

**Location**: `examples/typescript-validator/src/compiler.ts`

**State**:

```typescript
class CompilerDO {
  private compiled: Map<string, ArrayBuffer> = new Map();
  // sessionId → WASM binary
}
```

**Routes** (handled via DO fetch):

- `POST /compile` - Compile Go code to WASM, return session ID
- `GET /api/:sessionId` - Execute WASM function via Dynamic Worker
- `GET /status/:sessionId` - Check if session exists

**How It Works**:

- Single DO instance coordinates all compilations
- In-memory Map holds all compiled WASM binaries
- Uses Sandbox DO for compilation
- Uses LOADER for execution
- Ephemeral: restarts lose all state (acceptable for demo)

### 3. Main Worker (Entry Point)

**Location**: `examples/typescript-validator/src/index.ts`

**Simple router**:

- Serves static HTML/JS for web UI
- Routes all other requests to Compiler DO

**Bindings Required**:

```jsonc
{
  "durable_objects": {
    "bindings": [
      { "class_name": "Sandbox", "name": "Sandbox" },
      { "class_name": "CompilerDO", "name": "Compiler" }
    ]
  },
  "worker_loaders": [{ "binding": "LOADER" }]
}
```

### 4. Sandbox Container (Compiler)

**Location**: `examples/typescript-validator/Dockerfile`

**Extends Base Image**:

```dockerfile
FROM docker.io/cloudflare/sandbox:0.4.18

# Install TinyGo
RUN wget https://github.com/tinygo-org/tinygo/releases/download/v0.32.0/tinygo_0.32.0_amd64.deb \
    && dpkg -i tinygo_0.32.0_amd64.deb \
    && rm tinygo_0.32.0_amd64.deb

# Verify installation
RUN tinygo version

# Required for local development
EXPOSE 8080
```

**Why TinyGo**:

- Smaller binaries (~100KB-1MB vs 3-10MB with standard Go)
- Simpler WASM interface (WASI-based, no complex JS interop)
- Faster compilation times
- Still supports core Go stdlib

### 5. WASM Execution in Dynamic Worker

**Simplified Approach** (not full syumai/workers complexity):

- Use WASI imports (simpler than syscall/js)
- Limit to simple function signatures: `func Handler(string) string`
- No HTTP abstractions, no stream conversion
- Direct function invocation

**Loading Pattern**:

```typescript
// In Compiler DO
async fetch(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const sessionId = url.pathname.split('/')[2]; // /api/a7f3k2

  // Get WASM from in-memory Map
  const wasmBinary = this.compiled.get(sessionId);
  if (!wasmBinary) {
    return new Response('Session not found', { status: 404 });
  }

  // Load into Dynamic Worker
  const worker = this.env.LOADER.get(sessionId, () => {
    return {
      compatibilityDate: "2025-11-11",
      mainModule: "index.js",
      modules: {
        "index.js": `
          import wasm from './main.wasm';

          export default {
            async fetch(request) {
              const url = new URL(request.url);
              const name = url.searchParams.get('name') || 'World';

              // Instantiate WASM and call Handler
              const instance = await WebAssembly.instantiate(wasm);
              const result = instance.exports.Handler(name);

              return new Response(JSON.stringify({ result }), {
                headers: { 'content-type': 'application/json' }
              });
            }
          }
        `,
        "main.wasm": { data: wasmBinary }
      },
      globalOutbound: null  // No network access for user code
    };
  });

  return await worker.getEntrypoint().fetch(request);
}
```

## Implementation Phases

### Phase 1: Basic Compilation (MVP)

- [ ] Compiler DO with in-memory Map
- [ ] Web UI with Go code textarea
- [ ] POST /compile endpoint
- [ ] Sandbox SDK integration: TinyGo compilation
- [ ] Store WASM in DO memory
- [ ] Return session ID + success/error feedback

### Phase 2: Dynamic Execution

- [ ] Dynamic Worker Loader integration
- [ ] GET /api/:sessionId endpoint
- [ ] WASM instantiation and function invocation
- [ ] Simple function signature: `func Handler(string) string`

### Phase 3: Polish

- [ ] GET /status/:sessionId endpoint
- [ ] Better error messages (compilation failures)
- [ ] Example Go code templates in UI
- [ ] Display compilation time
- [ ] Display WASM binary size

### Phase 4: Documentation

- [ ] README with mental model explanation
- [ ] Code comments explaining why each part uses its primitive
- [ ] Comparison with syumai/workers (what's similar, what's simplified)

## Design Decisions & Trade-offs

### Decision 1: TinyGo vs Standard Go

**Choice**: TinyGo

**Rationale**:

- Smaller binaries (100KB-1MB vs 3-10MB)
- Simpler WASM interface (WASI, no wasm_exec.js complexity)
- Faster compilation (less to compile)
- Good enough for demonstration

**Trade-off**: Limited Go stdlib support (no full `net/http`, reflection, etc.)

### Decision 2: Simple Function Signatures vs Full HTTP Handlers

**Choice**: Simple `func Handler(string) string`

**Rationale**:

- Focuses on the Sandbox SDK + Dynamic Worker relationship
- Avoids complex stream conversion (syumai/workers has 208 lines just for this)
- Easier to understand the core concept
- Still demonstrates "code as data" pattern

**Trade-off**: Not production-ready for real APIs (syumai/workers is better for that)

### Decision 3: No AI, Just Compiler

**Choice**: Manual Go code writing, no AI agent

**Rationale**:

- Simplifies the example dramatically
- Keeps focus on Sandbox SDK + Dynamic Workers
- AI would obscure the core primitives
- Compilation is already impressive enough

**Trade-off**: Less "magical" than AI-generated code

### Decision 4: Synchronous Compilation Flow

**Choice**: User waits for compilation to complete

**Rationale**:

- Simpler UX (no polling, no websockets)
- Compilation is fast enough (2-10 seconds)
- Clearer demonstration of Sandbox SDK usage

**Trade-off**: User can't close tab during compilation

### Decision 5: Ephemeral vs Persistent Storage

**Choice**: Fully ephemeral (in-memory Map in Compiler DO)

**Rationale**:

- Simplest possible architecture (no storage binding needed)
- Focuses on Sandbox SDK + Dynamic Workers, not storage
- Demonstrates Dynamic Worker Loader's opportunistic caching
- DO memory is fast (no storage latency)
- Acceptable for demo (sessions lost on DO restart is fine)

**Trade-off**: Users lose sessions if DO restarts, but they can simply recompile

## Inspiration from syumai/workers

### What We're Borrowing

1. **Core Concept**: Go → WASM compilation works on Cloudflare
2. **TinyGo Choice**: Smaller binaries, simpler than standard Go
3. **Build Pipeline Pattern**: Separate compilation from execution
4. **WASM Module Loading**: Dynamic instantiation pattern

### What We're Simplifying

1. **No wasm_exec.js**: Avoid 400+ lines of Go runtime glue
2. **No Stream Conversion**: Skip the 208-line stream adapter
3. **No Full HTTP**: Just simple function signatures
4. **No syscall/js**: Use WASI instead (simpler)
5. **No Dual-Mode**: Just WASM mode (no local dev HTTP server)
6. **No Service Bindings in WASM**: Keep it isolated
7. **No Production Polish**: Focus on demonstration

### Key Differences

| Aspect      | syumai/workers                    | Our Example                               |
| ----------- | --------------------------------- | ----------------------------------------- |
| Goal        | Production Go-on-Workers platform | Demonstrate Sandbox SDK + Dynamic Workers |
| Complexity  | ~94 Go files, full ecosystem      | Single example, minimal code              |
| API         | Full `net/http.Handler` interface | Simple `func(string) string`              |
| Size        | 3-10MB binaries                   | 100KB-1MB binaries                        |
| Compilation | User's local machine              | Sandbox SDK (on-demand)                   |
| Storage     | Deployed via wrangler             | In-memory (DO Map), ephemeral             |

## Success Metrics

**A successful example will**:

1. Clearly demonstrate when to use Sandbox SDK vs Dynamic Workers
2. Take <5 minutes to understand the architecture
3. Compile simple Go code in <10 seconds
4. Execute WASM functions in <100ms (after first load)
5. Require <300 lines of code (excluding UI)
6. Have clear inline comments explaining each primitive choice

**User should understand**:

- Sandbox SDK = for heavy work (compilation, analysis, transforms)
- Dynamic Workers = for fast execution (user logic, API handlers)
- "Code as data" pattern = store code, compile once, execute many times
- When to combine them vs use separately

## Future Extensions (Out of Scope)

**Could be added later but not for initial example**:

- Multiple function signatures (int, float, struct types)
- Imported packages beyond stdlib
- Caching compiled WASM across users (deduplication)
- Hot-reload during development
- Performance metrics dashboard
- Gallery of user-created functions
- More complex WASM interactions (memory, tables)

## Security Considerations

### Compilation Sandbox

- User Go code runs in isolated Sandbox container
- No network access during compilation
- Limited filesystem access
- Time limits on compilation (60s max)

### WASM Execution

- Dynamic Worker has `globalOutbound: null` (no network)
- Each session isolated (no cross-session access)
- Function execution timeout (10s max)
- Memory limits enforced by Workers runtime

### Input Validation

- Go source code size limit (10KB)
- Check for dangerous patterns (basic validation)
- Rate limiting on compilation endpoint
- Session ID validation and sanitization

## Technical Requirements

### Sandbox SDK Requirements

- Docker with TinyGo installed
- Minimum 512MB memory for compilation
- TinyGo version: v0.32.0 or later

### Dynamic Worker Loader Requirements

- Worker must have `worker_loaders` binding
- WASM binary must be <10MB (TinyGo typically <1MB)
- Compatible with Workers runtime WASM support

### Durable Object Requirements

- Compiler DO holds in-memory Map
- No persistence beyond DO lifetime (ephemeral)
- Single DO instance coordinates all operations

## Testing Strategy

### Unit Tests

- Go code validation logic
- WASM binary validation
- Error handling paths

### Integration Tests

- Full compilation flow (Go → WASM → DO storage)
- Dynamic Worker loading and execution
- Compiler DO state management
- Error cases (invalid Go, compilation failures)

### E2E Tests

- Complete journey: write → compile → execute
- Multiple sessions with different code
- Concurrent compilations
- Large Go programs (near size limits)
- DO restart scenario (sessions lost, can recompile)

## Open Questions

**Resolved**:

- ✅ Use Sandbox SDK or Dynamic Workers for React app? → Neither, pivoted to Go compiler
- ✅ How to handle static assets in Dynamic Workers? → Not needed with new approach
- ✅ Use AI agent or manual coding? → Manual, keeps focus on primitives
- ✅ Full Go stdlib or simplified? → Simplified with TinyGo

**Still To Decide**:

- Exact Go function signature format (how to pass multiple args?)
- Error reporting format (JSON structure)
- Compilation progress updates (polling vs one-shot?)
- Example Go templates to ship with (how many, which patterns?)

## References

- [syumai/workers GitHub](https://github.com/syumai/workers) - Production Go-on-Workers
- [TinyGo Documentation](https://tinygo.org/docs/) - Compiler we're using
- [Dynamic Worker Loaders Docs](https://developers.cloudflare.com/workers/runtime-apis/bindings/worker-loader)
- [Sandbox SDK Docs](https://developers.cloudflare.com/sandbox/)
- [Dynamic Workers Mental Model](/Users/naresh/Documents/notes/Cloudflare/Brain dump/dynamic-workers.md) - Key concepts

## Conclusion

This example demonstrates the complementary relationship between Sandbox SDK and Dynamic Worker Loaders through a simple, focused use case: on-demand Go compilation and execution.

**Key Takeaway**: Sandbox SDK handles heavy lifting (compilation, seconds), Dynamic Workers handle fast execution (milliseconds). A Durable Object orchestrates both, holding compiled WASM in memory for fast access.

**Architecture Benefits**:

- **Simplest possible design**: No external storage, no user management
- **Clear separation**: Compilation (Sandbox) vs Execution (Dynamic Worker)
- **Ephemeral by design**: Demonstrates that not everything needs persistence
- **Focuses on primitives**: No complexity to obscure the core concepts

The design intentionally avoids complexity to keep the focus on understanding when and how to use each primitive effectively.
