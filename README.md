# CIN and LLPIN checker

Paste CINs and LLPINs, one per line, and see what each one says. Plain HTML, CSS and JavaScript, with no build step. Nothing is sent to a server.

## Run

Open `index.html`. Tests: `node test.js`.

| File | Contents |
|---|---|
| `cin.js` | Parsing and validation rules (no DOM) |
| `app.js` | Rendering, filters, CSV download |
| `styles.css` | Layout for phone and laptop |
| `test.js` | Tricky-input tests |

## Format

`L 17110 MH 1973 PLC 019786`: listing (L/U), industry code, state or Registrar code, year, company type, registration number. An LLPIN is three letters, a hyphen and four digits.

## Limits

- A valid result means the number is well formed, not that the company exists. Check MCA records for that.
- The CIN has no check digit, so a wrong but plausible digit cannot be detected.
- The code lists come from third-party guides, not an official MCA specification.
- An LLPIN does not encode state or year.
- The industry code is shown but not interpreted.

## Sources

- https://www.falconebiz.com/blogs/cin-number-meaning-format-and-state-codes-explained.html
- https://ofinlegal.com/tools-calculators/cin-llpin-lookup/
- https://legaljini.com/tools/cin-search/
