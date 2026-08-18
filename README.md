# Estimate Generator

A lightweight, privacy-conscious estimate builder that runs entirely in the browser. Create professional estimates, preview changes in real time, and export multi-page PDFs without a backend, build process, or third-party runtime dependency.

## Features

- Custom business name, license, address, phone number, and email
- Reusable business profile stored separately from estimate drafts
- Client details and reorderable line items
- Real-time estimate preview
- Dependency-free, offline PDF generation
- Automatic multi-page PDF layout for long estimates
- Responsive desktop and mobile interface
- Local draft persistence and migration from the original storage format
- Content Security Policy and safe text-only rendering of user input
- No analytics, accounts, cookies, or network requests

## Quick start

No installation or build step is required. Serve the repository over HTTP:

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) in a current browser.

## Using the app

1. Open **Business Details** and enter the information that should appear on estimates.
2. Enter the client name and optional address.
3. Add, remove, or reorder line items.
4. Enter the total estimated cost.
5. Review the live preview and select **Download PDF**.

Business details are reused across estimates. **New Estimate** clears the client, line items, total, date, and estimate number while preserving the business profile. **Clear business details** removes the saved profile from the current browser.

## Privacy and security

The application operates locally and does not transmit user data. Business settings and the active draft are stored in the browser's `localStorage` under the current site origin.

Keep the following in mind:

- Anyone with access to the same browser profile may be able to view the saved draft.
- Private or incognito sessions may discard data when the session closes.
- Clearing site data removes the business profile and active draft.
- Data does not automatically synchronize across browsers, domains, or devices.
- Browser storage should not be used for confidential or regulated information.

The source repository contains no default business identity or customer data. User-entered content is inserted into the interface as text, not executable markup. Generated PDFs contain no embedded JavaScript.

## Testing

The automated checks require Node.js 18 or newer and have no package dependencies:

```sh
npm test
```

For syntax checks and the complete test suite:

```sh
npm run check
```

Tests cover local-only script loading, PDF structure, pagination, text escaping, and the absence of embedded PDF JavaScript.

## Deployment

Deploy the following files together to any HTTPS-capable static host:

```text
index.html
styles.css
app.js
pdf-generator.js
```

No server-side application or database is required. For defense in depth, configure these HTTP response headers at the hosting layer:

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; upgrade-insecure-requests
Referrer-Policy: no-referrer
X-Content-Type-Options: nosniff
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
```

The HTML includes a Content Security Policy fallback. The `frame-ancestors` directive must be delivered as an HTTP header to prevent other sites from embedding the application.

## Project structure

| File | Purpose |
| --- | --- |
| `index.html` | Semantic application structure and security metadata |
| `styles.css` | Responsive editor, preview, print, and accessibility styles |
| `app.js` | Estimate state, persistence, validation, and safe rendering |
| `pdf-generator.js` | Local Letter-size PDF construction and pagination |
| `test/pdf-generator.test.js` | Security and PDF regression tests |

## Browser support

Use a current version of Chrome, Edge, Firefox, or Safari. The application relies on standard browser features including `localStorage`, `Intl`, `Blob`, object URLs, and Web Crypto.

The PDF generator uses the standard Windows-1252 character set. Common Western European punctuation and accented characters are supported; unsupported characters are replaced with a question mark in the downloaded PDF.
