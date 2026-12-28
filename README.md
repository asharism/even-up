# Even Up

Split shared costs with people you know and see who owes whom. It runs on your own computer, for
one person, in US dollars.

Needs Node.js 22 or newer.

```sh
npm install
npm run dev        # http://localhost:3000, reachable from this computer only
```

For everyday use, the production build is faster:

```sh
npm run build
npm start
```

## Checks

```sh
npm run lint
npm run typecheck
npm test
```

## Your data

Everything is in one SQLite file, `data/even-up.db`, created on first run and ignored by git. To use
another file, set `EVEN_UP_DB=/path/to/file.db`.

To back it up, stop the app and copy the file. To restore, stop the app and copy it back.

Where data is stored is under review; see `implementation-notes.md`.
