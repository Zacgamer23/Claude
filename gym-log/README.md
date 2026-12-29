# Gym Log

A list of the gym machines you use and the weight you have on each. Nothing else.

Each machine has two separate values: a **main weight** in kg and a **number of additional
plates**. Gym Log never assigns a weight to a plate and never adds the two together. Every
saved change is kept in that machine's history.

The list can be divided into days with any name you like, such as *Legs* or *Chest and triceps*.
Choose a day when adding or editing a machine, or tap the arrows on the main screen to create
days and drag machines between them.

The pencil on a machine's screen also takes an optional starting resistance: what the machine
weighs with nothing added. It is only shown there, never added to the main weight.

It is an installable web app that works offline. There is no server, account or tracking:
your data stays in the browser storage of your device.

## Run it on Windows

Install [Node.js](https://nodejs.org) 22.12 or newer (the LTS installer), then open PowerShell in this folder:

```powershell
npm install
```

```powershell
npm run dev
```

Open the address it prints. To try the production version, including offline use:

```powershell
npm run build
```

```powershell
npm run preview
```

Then open <http://localhost:4173/gym-log/>.

## Publish it for free on GitHub Pages

Pages on a free GitHub account needs a **public** repository. Only the app's code is public;
your machines and weights never leave your device.

### Option A: from the repository it is in now

The workflow is already in place at `.github/workflows/deploy-gym-log.yml`.

1. In the repository on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Merge the Gym Log branch into the repository's default branch.
3. Open **Actions → Deploy Gym Log**. When it finishes, it shows the address:
   `https://<username>.github.io/<repository>/`

### Option B: in its own repository

1. On GitHub, choose **New repository**, name it `gym-log`, make it **Public**, and leave it
   empty (no README, licence or .gitignore).
2. Copy this `gym-log` folder out of the current repository, open PowerShell in the copy, and run
   the following with your own username:

   ```powershell
   git init -b main
   git add .
   git commit -m "Gym Log"
   git remote add origin https://github.com/<username>/gym-log.git
   git push -u origin main
   ```

3. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
4. The first run may have failed because Pages was still off. If so, open it under **Actions** and
   choose **Re-run all jobs**.

The app then lives at `https://<username>.github.io/gym-log/`. All paths are relative, so any
repository name works without changing the configuration.

Later, every push to the default branch is tested, built and published. The app notices the new
version when you reopen it and offers an **Update** button.

> The address matters: browser storage belongs to `<username>.github.io`. If you change username or
> domain, export a backup first and import it at the new address.

## Install it on iPhone

1. Open the address in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. Open Gym Log from the Home Screen once while online. After that it works offline.

Do this before entering your machines. The installed app and Safari keep separate data.

## Back up and restore

Uninstalling the app or clearing browser data can erase everything, and there is no other copy.

- **Back up:** tap **Settings → Export backup**, then **Save to Files** (iCloud Drive is a good place).
- **Restore:** tap **Settings → Import backup** and choose the file. Gym Log checks it, tells you
  what it contains, and asks before replacing what is on the device. Importing replaces; it doesn't merge.

Keep backups out of this repository. `gym-log-backup*.json` is ignored by Git as a safeguard.

## Tests

```powershell
npm test
```

Runs the rules, database, migration and backup tests.

```powershell
npx playwright install chromium
npm run test:e2e
```

Builds the app and uses it in a real browser under a project path, including with the server
switched off. It emulates iPhone screens in Chromium, which is not the same as Safari on an iPhone.

## How it is built

React, TypeScript and Vite. React is the only runtime dependency.

| File | What it does |
| --- | --- |
| `src/domain.ts` | Data types, validation and formatting |
| `src/db.ts` | IndexedDB: schema, migrations and every change, each in one transaction |
| `src/days.ts` | Grouping the list into days |
| `src/haptics.ts`, `src/components/TapSurface.tsx` | Haptics, and what iOS allows |
| `src/backup.ts` | Export, and strict validation of imported files |
| `src/router.ts` | Hash navigation and the unsaved-change guard |
| `src/sw.ts`, `src/pwa.ts` | Offline cache and updates |
| `src/styles.css` | The design system, described at the top of the file |
| `vite.config.ts` | Build, content security policy and offline file list |

To change the database schema, **append** a function to `migrations` in `src/db.ts`. Never edit one
that has already been published.
