# Store only a hash of the Session token

The Session token lives in an httpOnly cookie; the database stores only its SHA-256 hash, never the token itself. A leaked database or backup then cannot be used to hijack active Sessions. The token is 32 random bytes, so a fast hash is enough (no salt or slow hash needed). Consequence: a token cannot be recovered from the database, only looked up by hashing the one a client presents.
