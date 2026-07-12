## Packages
(none needed)

## Notes
Tailwind Config - extend fontFamily:
fontFamily: {
  display: ["var(--font-display)"],
  body: ["var(--font-body)"],
  gaming: ["var(--font-gaming)"],
}
Uploads: POST /api/upload multipart/form-data field name "file" → { url }
Auth: GET /api/user returns 200 User or 401 (treat as logged out)
