# 8. The API description comes from the code

**Decision.** [`docs/openapi.json`](../openapi.json) is generated from the controllers. A test compares it with the running application, and CI generates the TypeScript types of the pages from it and checks that they are up to date.

**Why.** A description written by hand is wrong after a few weeks. This way, renaming a field in Java breaks the build of the pages instead of showing an empty column to a user.

The generator is only a test dependency. The running application has no page that lists its endpoints.

**Cost.** Whoever changes the API runs two commands, see [CONTRIBUTING.md](../../CONTRIBUTING.md).
