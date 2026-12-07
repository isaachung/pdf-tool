# Security

Parch opens files from untrusted sources, so it is built to assume every PDF may be hostile.

## How it is designed

- **No server.** There is no account, API or database. Documents are processed on the computer and are never uploaded. The only network request the app makes is to GitHub, to check for a newer version.
- **Locked-down window.** The page that handles documents runs sandboxed, without Node, under a content policy that allows only the app's own scripts: no `eval`, no inline script, no remote requests.
- **Narrow bridge.** The page can ask the desktop shell for four things: files opened by the user, a save dialog, the printer list, and a print job. Each request is checked in `guards.js`.
- **Redaction removes content.** A redacted page is rebuilt as an image in a fresh file, so its original text is not carried over.

## Known limits

- Installers are not code-signed. Updates are verified by checksum against the release on GitHub, so the security of updates rests on the security of this repository and its owner's GitHub account.
- PDF rendering uses pdf.js 3.11 with document-supplied code evaluation switched off. Moving to the current pdf.js major is planned.
- Crop and Whiteout hide content; they do not remove it. Use Redact for anything confidential.
- Password protection is only as strong as the password chosen.

## Tests

```bash
npm test
```

runs the input checks (`test/guards.test.js`) and the security regression tests inside the real app (`test/renderer.js`).

## Reporting a problem

Please report vulnerabilities privately through **Security → Report a vulnerability** on this repository, not in a public issue.
