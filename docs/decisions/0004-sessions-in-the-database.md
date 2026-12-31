# 4. Sessions in the database instead of signed tokens

**Decision.** After sign-in the browser holds a random session id in an `HttpOnly` cookie. The session itself is in PostgreSQL (Spring Session). It contains only the account id and a number, the *epoch*. Every request reads the account again.

**Why.** Someone who leaves the company or changes role must lose the old rights at once. A signed token (JWT) stays valid until it expires, unless the server keeps a list of revoked ones and looks into it for every request. Then the server has state again, plus the tokens.

The epoch ends all sessions of an account together: changing or resetting a password and closing an account raise the number on the account, and older sessions no longer match. Nothing has to be searched for and deleted.

**Cost.** Every request starts with a few short queries for the session and the account. With one application and one database nearby that is not noticeable.
