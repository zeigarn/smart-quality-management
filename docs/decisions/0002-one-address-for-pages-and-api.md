# 2. The pages and the API share one address

**Decision.** The built React pages are packed into the application, which serves them and the API.

**Why.** The browser sees one address. So no CORS rules are needed, and the session can use a cookie that scripts cannot read. In development, the Vite server passes API requests on to the backend, which has the same effect.

**Cost.** A change to a page needs a new release of the whole application.
