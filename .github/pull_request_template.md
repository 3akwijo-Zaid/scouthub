## What

<!-- One paragraph: what this PR changes. -->

## Why

<!-- Link the sprint item / issue, or explain the need. -->

## How it was verified

GitHub Actions is currently unavailable on this account, so every PR must carry its own proof.
Run the checks that apply and paste the result below.

- [ ] `cd backend && ./gradlew build`
- [ ] `bash verify.sh origin/main` (if Flyway migrations changed)
- [ ] `cd web && npm ci && npm run lint && npm run build`
- [ ] `cd ml && pip install -r requirements-dev.txt && pytest -q`
- [ ] Notebook run top to bottom (ML changes), with the key numbers below
- [ ] UI change checked in a browser (screenshot or role matrix)

```
paste the commands and their output here
```

## Checklist

- [ ] Tests added or updated for the change
- [ ] `docs/api/openapi.yaml` updated if an endpoint or payload changed
- [ ] No secrets, tokens or personal data committed
- [ ] One reviewer requested
