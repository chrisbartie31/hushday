# Contributing to Hushday

Thanks for helping. Small fixes can go straight to a pull request. For anything bigger, open an issue first so we can agree on the idea before you spend time on it.

## Set up

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install and no build step.

1. Fork and download the repository.
2. Run `node server.js` and open http://localhost:2027
3. Choose **Try it with sample data** to work with made-up entries.

To keep test entries away from your own, set `DASHBOARD_DATA` to another folder and `PORT` to another number before starting the server.

## What every change must keep

- **Private.** Entries stay on the user's computer. No accounts, tracking or cloud.
- **This computer only.** The server listens on `127.0.0.1` and is not opened to the local network.
- **Offline.** Nothing loads from the internet.
- **No packages.** Plain HTML, CSS, JavaScript and Node's built-in modules.
- **Free.** No paid services.

## Before you open a pull request

- Run `node --test`. The same tests run on GitHub.
- Add a test if you change how entries are saved, locked or restored.
- Check your change on a wide window and a narrow one.
- If the look changed, run `node scripts/screenshots.js` to retake the README pictures.
- Leave your own entries out of screenshots and files.

Changes are accepted under the project's [MIT license](LICENSE).
