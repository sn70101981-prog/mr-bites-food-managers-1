# Deployment notes
- Set `NODE_ENV=production`
- Set a long random `SESSION_SECRET`
- Mount persistent storage and set `DB_FILE` to a path on that disk.
- Run `npm install` and `npm start`.
- Do not expose the seeded admin password publicly. Before production, implement a password-change flow and change it.
- SQLite is suitable for a single small deployment. For multi-location / high-concurrency production, migrate to PostgreSQL and add tenant isolation, backups, monitoring, and security review.
