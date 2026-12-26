# Verify Before Handoff

Before reporting any feature, bugfix, or refactor as complete in LockIn:

1. **Run the full verification gate:**
   ```bash
   npm run check:all
   ```
   This executes TypeScript type checking, pure unit tests (`src/lib/*.test.ts`), React UI integration tests (`src/test/*.test.tsx`), Rust backend tests (`cargo test`), production Vite build (`vite build`), and real-browser Playwright E2E tests (`e2e/*.spec.ts`).
2. **Never skip UI or visual rechecks:**
   - Whenever UI, styling, layout, or interactive flows change, inspect the Playwright screenshots in both Dark and Light themes and verify zero console errors and zero horizontal overflow.
3. **Self-critique before handoff:**
   - Explicitly audit edge cases (idle vs running timer state, deleted-task references, keyboard accessibility, error visibility on every screen, PDF canvas stability) and fix any real issues spotted before handing off to the user.
