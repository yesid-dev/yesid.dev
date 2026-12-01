// Minimal setup for the "data" Vitest project (Node environment, no DOM).

import { vi } from 'vitest';

// Keep runtime environment imports deterministic and prevent weather requests.
// Tests that exercise a configured key can override this mock locally.
vi.mock('$app/env/private', () => ({ OPENWEATHER_API_KEY: '' }));
vi.mock('$app/env/public', () => ({ PUBLIC_DIRECTUS_URL: '' }));
