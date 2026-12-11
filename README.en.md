<p align="right"><a href="README.md">Português</a> · <b>English</b></p>

<p align="center">
  <img src="assets/icon.png" width="104" alt="Lupa icon">
</p>

<h1 align="center">Lupa</h1>

<p align="center">
  <b>Your phone's storage manager, but for your Windows PC.</b><br>
  See what's installed, where it lives and what's taking up the most space. Then free up room without worrying about deleting the wrong thing.
</p>

<p align="center">
  <img alt="Windows 10 and 11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white">
  <img alt="Electron 44" src="https://img.shields.io/badge/Electron-44-47848F?logo=electron&logoColor=white">
  <img alt="Node.js 22.12 or newer" src="https://img.shields.io/badge/Node.js-%E2%89%A5%2022.12-5FA04E?logo=nodedotjs&logoColor=white">
  <img alt="100% local" src="https://img.shields.io/badge/data-100%25%20local-22c55e">
  <img alt="MIT license" src="https://img.shields.io/badge/license-MIT-blue">
  <a href="https://github.com/klaus-deor/lupa/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/klaus-deor/lupa?label=release&color=7c6bff"></a>
</p>

<p align="center">
  <a href="https://github.com/klaus-deor/lupa/releases/latest"><b>⬇️ Download for Windows</b></a> · portable, no install needed · <a href="README.md">Leia em português</a>
</p>

<p align="center">
  <img src="docs/images/overview.png" alt="Lupa overview: drives, the categories using the most space, largest files and folders" width="920">
</p>

<p align="center"><sub>The screenshots come from a fictional demo computer (see <a href="#about-the-screenshots">how they're made</a>). No real data appears here.</sub></p>

> [!NOTE]
> For now the app's interface is in **Brazilian Portuguese**, so the screenshots are too. This page translates the labels you'll see where it helps. "Lupa" means "magnifying glass".

---

## Contents

- [Why Lupa exists](#why-lupa-exists)
- [A tour of the app](#a-tour-of-the-app)
- [Deleting safely](#deleting-safely)
- [Privacy](#privacy)
- [Getting started](#getting-started)
- [Under the hood](#under-the-hood)
- [Development](#development)
- [About the screenshots](#about-the-screenshots)
- [Known limitations](#known-limitations)
- [License](#license)

## Why Lupa exists

On a phone, one screen answers "what's eating my storage?". On Windows, that answer is scattered around. The installed apps list shows incomplete sizes, every game store keeps its own library and File Explorer doesn't add up folder sizes. Meanwhile AI models, caches, forgotten installers and duplicate copies keep piling up unnoticed.

Lupa puts it all in one window:

- **what's installed:** desktop programs, Microsoft Store apps and games from nine platforms, with the real size measured on disk;
- **what's stored:** every file on the drives you choose, sorted into 14 categories and totaled by folder, type and extension;
- **what can go:** cleanup suggestions, duplicates confirmed by content and shortcuts to uninstall the official way.

## A tour of the app

### Overview (Visão geral)

Each drive gets a bar colored by category. Below it you'll find a ranking of what takes the most space, the largest files, the heaviest folders, the biggest programs and games, and a set of **cleanup suggestions**.

<p align="center">
  <img src="docs/images/cleanup.png" alt="Cleanup suggestions: temporary files and cache, Recycle Bin, installers, Downloads, large forgotten files and duplicates" width="920">
</p>

The suggestions never delete anything on their own. Each one opens the matching filtered list:

| Suggestion | What it shows |
| --- | --- |
| Temporary files and cache | `Temp`, browser, GPU, pip and npm caches, crash dumps |
| Recycle Bin | files you already deleted that still take up space |
| Installers | `.msi`, downloaded `.exe` files, `.apk`, `.msix` |
| Downloads folder | everything you've downloaded, largest first |
| Large and forgotten | personal files over 500 MB that haven't changed in more than a year |
| Duplicates | an on-demand search for identical copies |

### Programs (Programas)

Everything Windows lists as installed: the registry (64-bit and 32-bit, machine-wide and per-user) plus the Microsoft Store. Sizes are **measured in the install folder**, in the background, because the value reported by installers is often wrong or missing. System components (runtimes, redistributables, updates) stay hidden until you ask for them.

<p align="center">
  <img src="docs/images/apps.png" alt="Program list with publisher, location, install date, measured size and an uninstall button" width="920">
</p>

### Games (Jogos)

Steam, Epic Games, Xbox / Game Pass, EA, GOG, Ubisoft, Riot, Battle.net and Rockstar, with cover art (when the platform keeps one), size and location. If Lupa gets something wrong, the `⋯` menu can mark any program as a game, or the other way around. Your choice is saved.

<p align="center">
  <img src="docs/images/games.png" alt="Game grid with cover art, platform, size and an uninstall button" width="920">
</p>

### Files (Arquivos)

A list of every scanned file, with filters you can combine: category, **personal files only** (no games, programs, code or cache), minimum size, last modified date, extension, and search by name or folder. The list loads as you scroll, so it works the same with millions of files.

<p align="center">
  <img src="docs/images/files.png" alt="Personal files over 1 GB sorted by size" width="920">
</p>

### Folders (Pastas)

Browse the drive tree from largest to smallest, with each folder's share of the total and its breakdown by category. From here you can open the folder in File Explorer, list its files, see its file types or look for duplicates inside it.

<p align="center">
  <img src="docs/images/folders.png" alt="Folder browser showing the contents of a user folder by size" width="920">
</p>

### File types (Tipos de arquivo)

How much space each category uses and, inside it, which extensions weigh the most. Clicking an extension takes you to the list of those files.

<p align="center">
  <img src="docs/images/types.png" alt="Categories with proportion bars and the extensions inside AI models" width="920">
</p>

<details>
<summary><b>The 14 categories and how each file is classified</b></summary>

<br>

Classification uses two clues. The first is **the folder the file is in**: everything inside `steamapps` is a game, everything inside `node_modules` is development, everything in the Recycle Bin is Recycle Bin. The second is the **extension**, used when the folder doesn't decide. The folders of the programs and games found in the inventory are used as clues too.

| Category | Examples |
| --- | --- |
| Videos | `mp4`, `mkv`, `mov`, `webm`, `m2ts` |
| Images | `jpg`, `png`, `heic`, `webp`, RAW (`cr3`, `nef`, `dng`…) |
| Audio | `mp3`, `flac`, `wav`, `m4a`, `opus` |
| Documents | `pdf`, `docx`, `xlsx`, `pptx`, `epub`, `csv` |
| Design and 3D | `psd`, `ai`, `blend`, `fbx`, `aep`, `prproj` |
| Archives and ISOs | `zip`, `7z`, `rar`, `iso`, `vhdx` |
| Installers | `msi`, `msix`, `apk`, and `.exe` files inside Downloads |
| Games | game platform folders and the folders of detected games |
| Programs and system | `Program Files`, `AppData\Local\Programs`, `Windows`, `exe`/`dll` |
| AI models | `safetensors`, `gguf`, `onnx`, `ckpt`, `pt`, plus the Ollama, LM Studio, Hugging Face and ComfyUI folders |
| Development | `node_modules`, `.git`, `.venv`, `site-packages`, source code |
| Temporary files and cache | `Temp`, `Cache`, `DXCache`, `CrashDumps`, pip and npm caches, `.tmp`, `.crdownload` |
| Recycle Bin | `$Recycle.Bin` |
| Other | anything that doesn't fit above |

</details>

### Duplicates (Duplicados)

Lupa finds copies that are **identical byte for byte**. Files that only share a name or look alike don't count. By default it only looks at personal files (videos, photos, documents, archives, models…), because repeated files across programs and games are normal and needed. One button selects every extra copy and keeps the oldest one in each group.

<p align="center">
  <img src="docs/images/duplicates.png" alt="Groups of duplicate files with the extra copies selected" width="920">
</p>

```mermaid
flowchart LR
    A[Files above the<br/>minimum size] --> B{Same<br/>size?}
    B -- no --> X[discard]
    B -- yes --> C{Same file via<br/>a hard link?}
    C -- yes --> X
    C -- no --> D{Same samples?<br/>start, middle, end}
    D -- no --> X
    D -- yes --> E{Same hash of<br/>the whole content?}
    E -- no --> X
    E -- yes --> F[Confirmed duplicate]
```

## Deleting safely

Lupa helps you decide, but you make the call. Every destructive action goes through a confirmation that shows exactly what will happen.

<table>
  <tr>
    <td width="50%"><img src="docs/images/trash.png" alt="Confirmation before moving 13 items to the Recycle Bin"></td>
    <td width="50%"><img src="docs/images/uninstall.png" alt="Confirmation before uninstalling a game through its platform"></td>
  </tr>
  <tr>
    <td align="center"><sub>Move to Recycle Bin: lists what will be moved and the total size</sub></td>
    <td align="center"><sub>Uninstall: always the official way</sub></td>
  </tr>
</table>

- **Nothing is permanently deleted.** Files go to the Windows Recycle Bin and can be restored. If Windows can't recycle something (because it's too large, for example), the operation is cancelled and nothing disappears.
- **Essential folders are locked:** drive roots, `C:\Windows`, the recovery and boot areas, and base folders (`Users`, `Documents`, `Downloads`, `Program Files`…). You can delete what's inside them, never the folder itself.
- **Sensitive areas ask for an extra confirmation:** folders of installed programs and games, `ProgramData` and `AppData`. The warning explains why and suggests the right path, which is usually uninstalling.
- **Programs are removed by their official uninstaller.** MSI packages use `MsiExec /X`, Store apps use `Remove-AppxPackage`, Steam games use `steam://uninstall` and other games open their own platform. Lupa never deletes a program's folder by itself, and it updates the list once the uninstaller finishes.
- **In destructive confirmations, focus starts on "Cancel"** (Cancelar), so a hasty Enter key won't delete anything.

## Privacy

- **Everything runs on your computer.** Lupa has no server, no account, no telemetry and no auto-update. The interface runs under a content security policy (`connect-src 'none'`) that blocks every network connection.
- **Scanning reads metadata only:** name, size, date and attributes. File contents are only read when searching for duplicates, and only for the candidates, to compute their hash.
- **The index lives in memory only** and is gone when you close the app. The only thing saved to disk is your preferences (`%APPDATA%\Lupa\settings.json`): the drives you picked, your program/game corrections and whether system components are shown.

<p align="center">
  <img src="docs/images/scan.png" alt="Dialog to pick drives and folders before scanning" width="760">
</p>

## Getting started

1. Download `Lupa-<version>.exe` from the [Releases](https://github.com/klaus-deor/lupa/releases/latest) page. It's portable: no install, just open it. You can also run it from source (see [Development](#development)).
2. Open **Lupa**. The **Programas** (Programs) and **Jogos** (Games) tabs load right away.
3. To see your files, click **Escanear agora** (Scan now) to scan every fixed drive, or pick specific drives and folders.
4. Explore from the **Visão geral** (Overview) or the sidebar tabs. Select items and use **Mover para a Lixeira** (Move to Recycle Bin) or the <kbd>Delete</kbd> key.

| Shortcut | Action |
| --- | --- |
| <kbd>Delete</kbd> | moves the selected items to the Recycle Bin (with confirmation) |
| <kbd>Esc</kbd> | closes menus and dialogs and clears the selection |
| <kbd>Backspace</kbd> | goes up one folder in the Folders tab |

> [!NOTE]
> The executable isn't digitally signed, so Windows SmartScreen may show a warning the first time. Click **More info → Run anyway**, or run Lupa from source.

## Under the hood

```mermaid
flowchart LR
    subgraph Interface["Interface (renderer)"]
        UI["HTML, CSS and JS modules<br/>no framework"]
    end
    subgraph Main["Main process (Electron)"]
        IPC["IPC + safety rules<br/>Recycle Bin and uninstall"]
    end
    subgraph Workers["worker_threads"]
        IDX["File index<br/>scan, queries, duplicates"]
        MEA["Folder measuring<br/>for programs and games"]
    end
    UI -- "preload (contextIsolation)" --> IPC
    IPC --> IDX
    IPC --> MEA
    IPC -- PowerShell --> INV["Inventory<br/>Registry, Store, Steam, Epic, GOG…"]
    IDX -- "koffi → FindFirstFileExW" --> DISK[("Drives")]
    MEA -- "koffi → FindFirstFileExW" --> DISK
```

**Fast scanning.** Lupa lists folders by calling `FindFirstFileExW` straight from `kernel32.dll` (through [koffi](https://koffi.dev)) with `FIND_FIRST_EX_LARGE_FETCH`. Each call already returns name, size, date and attributes, so there's no `stat` per file. If the native module can't load, it falls back to `fs.readdirSync` + `lstat`. Junctions and symbolic links aren't followed (so nothing is counted twice). Cloud-only files, such as OneDrive Files On-Demand, show up in the list but don't count toward used space.

**Columnar index.** Files are stored in *typed arrays* (size, date, category, extension, folder) instead of millions of objects. Folders are numbered in pre-order, so "everything inside folder X" is one contiguous range of indexes. Summing, filtering or listing a subtree never has to walk the tree.

**Inventory.** A PowerShell script reads the registry `Uninstall` keys (64-bit, `WOW6432Node` and per-user) and the Appx packages, using the friendly name from each manifest. Store manifests fill in the rest: Steam's `libraryfolders.vdf` and `appmanifest_*.acf`, Epic's `*.item` files, and the GOG and Ubisoft registry entries. Then publisher and path heuristics recognize EA, Riot, Battle.net and the like, and filter out helper launchers.

**Numbers.** On a test PC with about 2.1 million files (680 GB), a full scan of `C:\` took ~56 s the first time and ~20 s afterwards, using ~175 MB of memory for the index. Filters over the whole drive answer in milliseconds.

## Development

**Requirements:** Windows 10 or 11 (x64) and Node.js 22.12 or newer.

```powershell
git clone https://github.com/klaus-deor/lupa.git
cd lupa
npm install
npm start
```

| Command | What it does |
| --- | --- |
| `npm start` | opens the app in development mode |
| `npm test` | core tests with `node:test` (index, categories, duplicates, inventory, safety rules) |
| `npm run smoke` | end-to-end test inside Electron: creates a test folder, scans it, filters, finds duplicates, opens every screen and moves a 1 KB file (`lupa-teste-lixeira.txt`) to the real Recycle Bin |
| `npm run build` | builds `dist/Lupa-<version>.exe`, portable with no install |
| `npm run pack` | builds the unpacked version in `dist/win-unpacked` |
| `npm run icon` | redraws `assets/icon.png` and `assets/icon.ico` with no external dependencies |
| `npm run capture -- "C:\"` | scans a folder and screenshots every screen into `artifacts/captures` |
| `npm run demo:screens` | regenerates this README's images using the demo computer |

<details>
<summary><b>Project structure</b></summary>

```
src/
  main.js              main process: window, IPC, uninstall, Recycle Bin
  preload.js           safe bridge (contextIsolation) between the UI and the main process
  demo.js              demo mode (fictional inventory and drives)
  smoke.js             end-to-end test and screenshots
  core/
    fastdir.js         fast folder listing (FindFirstFileExW via koffi; fs fallback)
    file-index.js      columnar index with queries, filters and removal
    categories.js      categories by extension and by folder type
    duplicates.js      duplicates: size → samples → full hash
    inventory.js       programs and games (registry, Store, Steam, Epic, GOG, Ubisoft…)
    safety.js          protection rules before moving anything to the Recycle Bin
    scan-worker.js     worker that holds the index and answers queries
    worker-client.js   worker client (calls, cancellation)
    powershell.js      runs encoded PowerShell scripts
    vdf.js             parser for Steam's VDF format
    settings.js        user preferences
  renderer/
    index.html         main window (with a strict CSP)
    styles.css         dark theme and components
    js/                UI as ES modules, no framework
      views/           Overview, Programs, Games, Files, Folders, Types, Duplicates
scripts/
  make-icon.js         draws the icon (custom rasterizer + PNG/ICO encoder)
  capture.js           screenshots with real data
  demo/                the demo computer used in the README
tests/                 node:test tests
```

</details>

## About the screenshots

The images in this README come from `npm run demo:screens`, which builds a **fictional computer** and screenshots the real app running on top of it:

1. `scripts/demo/build.js` creates about 8,600 files for a made-up user named "Ana": videos, photos, AI models, projects, games, backups and some deliberate duplicates. The large files are NTFS **sparse files**, so they add up to ~1.1 TB logically while using only a few hundred MB on disk.
2. The covers of the eight games (all made up) are drawn by code in `scripts/demo/covers.js`.
3. The script maps the folders to drive letters `D:` and `E:` with `subst`, opens Lupa with `LUPA_DEMO` (fictional inventory and drives, nothing is uninstalled or deleted), scans, follows the script in `scripts/demo/steps.json` and removes the `subst` mappings at the end.

## Known limitations

- Windows only: scanning, the inventory and uninstalling all rely on system APIs.
- The interface is only available in Brazilian Portuguese for now.
- Folders you can't read are skipped and counted as denied. Running as administrator shows more inside `C:\Windows` and `ProgramData`.
- Programs that don't report their install folder show the size declared by the installer, marked with `≈`.
- Games from platforms without a local manifest may show up as programs. Use `⋯ → Marcar como jogo` (Mark as game).
- The executable isn't digitally signed.

## License

Released under the [MIT](LICENSE) license.
