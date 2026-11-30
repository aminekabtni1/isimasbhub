# Feature modules

ISIMA SBHub is organized as a modular monolith. Each future business capability
belongs in its own folder under `src/modules` and should expose a small public API.

Recommended module shape:

```text
module-name/
  application/    # use cases and orchestration
  domain/         # domain rules and types
  infrastructure/ # Supabase repositories and external adapters
  presentation/   # module-specific React components and actions
  index.ts         # explicit public API
```

Cross-cutting framework code belongs in `src/lib`, environment and application
configuration in `src/config`, and reusable shadcn/ui primitives in
`src/components/ui`. No business modules are implemented during initialization.
