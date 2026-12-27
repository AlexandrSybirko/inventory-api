# Authentication is required by default

A global auth middleware protects every route registered after the explicit Public endpoint list (`GET /health`, login). New endpoints are therefore protected automatically; forgetting to add auth is impossible, while making an endpoint public requires a deliberate change to the list. Unknown paths also return 401 rather than 404 for unauthenticated clients, so the API shape is not revealed. A test walks all registered routes and checks that, without a Session cookie, only the Public endpoints are reachable.
