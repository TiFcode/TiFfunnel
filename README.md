# TiFfunnel

**Pâlnia psihedelică 3D** — un joc din colecția [TiFgames](https://tifcode.github.io/TiFgames/), construit ca o singură pagină HTML autonomă (all-in-one, fără CDN).

👉 **Joacă online:** [https://tifcode.github.io/TiFfunnel/](https://tifcode.github.io/TiFfunnel/)

## Despre joc

Ghidează bilele de energie cu „puterea minții” pe suprafața unei pâlnii psihedelice 3D în nuanțe de magenta, violet și roz neon, până în nucleul luminos din centru.

### Caracteristici
- **Pâlnie 3D cu shadere GLSL animate:** spirale logaritmice hipnotice, inele concentrice pulsatorii, unde reactive sub bilă, aură de concentrare și 720 de particule stelare în 3D.
- **Fizică reală pe suprafață curbată:** gravitație dependentă de panta pâlniei, rotație de vortex, inerție, frecare, coliziuni elastice cu marginea, cristale orbitale și coliziuni bilă-bilă.
- **Control mental multi-platformă:**
  - **Desktop:** atracție lină către cursorul mouse-ului (nu tragere directă) + suport tastatură (`WASD` / săgeți).
  - **Mobil:** atingere / glisare, **înclinare telefon** (`DeviceOrientation`, inclusiv permisiune iOS) și **urmărire cap/ochi cu camera frontală** (opțional, procesare locală prin diferențiere de cadre, fără modele externe).
- **12 niveluri cu dificultate crescătoare:** de la *Trezirea* până la *Salvarea Finală*, introducând treptat cristale statice și orbitale, zone de respingere, curenți tangențiali, orificiu tot mai îngust și până la 3 bile simultan.
- **Sunet procedural hipnotic (Web Audio API):** dronă binaurală în unde theta, sclipire armonică legată de viteza și apropierea bilei de centru, efecte cristaline de impact și fanfară de victorie (tasta `M` pentru mute).
- **Progres salvat local (`localStorage`):** record, nivel deblocat, record pe nivel și setări (chei cu prefix `tifFunnel_`).
- **Interfață completă în limba română**, responsivă pe desktop și mobil.

## Build și teste

```bash
npm install
npm run build   # generează index.html complet autonom (Three.js r160 inclus)
npm test        # rulează testele unitare de fizică, niveluri și persistență
```

## Structura proiectului

- `shell.html` — interfața HTML/CSS în română, HUD și dialoguri
- `src/game.js` — bucla principală cu pas de timp fix și legătura cu UI
- `src/scene.js` — scena Three.js r160, shaderele GLSL ale pâlniei și efectele de particule
- `src/physics.js` — geometria pâlniei și motorul de fizică pur JS
- `src/levels.js` — cele 12 niveluri
- `src/controls.js` — mouse, touch, tastatură, giroscop și cameră frontală opțională
- `src/audio.js` — sintetizatorul procedural Web Audio
- `src/storage.js` — persistență `localStorage`
- `build.cjs` — scriptul esbuild care împachetează totul în `index.html`
- `tests/logic.test.mjs` — teste unitare Node

## Credite

- Motor 3D: [Three.js](https://threejs.org/) r160 (MIT License), inclus direct în `index.html`.
- Parte din colecția [TiFgames](https://github.com/TiFcode/TiFgames).
