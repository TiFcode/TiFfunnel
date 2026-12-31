# TiFfunnel

**Pâlnia psihedelică 3D** — un joc din colecția [TiFgames](https://tifcode.github.io/TiFgames/), într-o singură pagină HTML autonomă (Three.js r160 inclus, fără CDN).

👉 **Deschide:** [https://tifcode.github.io/TiFfunnel/](https://tifcode.github.io/TiFfunnel/)

## Moduri de joc (selectabile din Setări)

Atinge sau fă click oriunde pe ecran în timpul jocului pentru a afișa discret butonul de **Setări (⚙️)**, de unde poți alege între cele trei moduri (alegerea se salvează în `localStorage`):

1. **Zbor** *(implicit)* — Bila pornește dinspre tine și zboară grațios spre pâlnia 3D cu coadă ascuțită prelungită în jos, aterizează pe suprafață și alunecă spre lumina din centru. Pâlnia se înclină fluid (cel mult 20°). Fără obstacole, fără punctaj, fără stres; doar armonie sonoră.
2. **BallRoll** — Aceeași experiență calmă cu pâlnia înclinată fluid (≤20°) și coadă ascuțită, dar bila pornește direct pe pâlnie.
3. **Parallax** — Exact prima versiune publicată a jocului: 12 niveluri cu dificultate crescătoare, obstacole orbitale, zone de respingere și curenți, inele de combo, scor, cronometru, control mental (cursor / touch / înclinare / cameră opțională) și sintetizatorul audio hipnotic original.

## Controale

- **Zbor & BallRoll:**
  - **Telefon:** înclinarea telefonului înclină pâlnia (permisiune iOS la *Începe*, calibrare automată + *Recalibrează* în Setări). Atingerea ecranului nu controlează bila — doar dezvăluie butonul **⚙️**.
  - **Calculator:** mouse sau săgeți / WASD pentru înclinarea pâlniei (limită 20°).
- **Parallax:** mouse / touch / WASD / înclinare / cameră opțională pentru punctul de atracție mentală.
- **Scurtături:** `M` oprește/pornește sunetul · `P` / `Esc` pauză.

## Build și teste

```bash
npm install
npm run build
npm test
```

## Credite

- [Three.js](https://threejs.org/) r160 (licența MIT), inclus direct în `index.html`.
- Parte din colecția [TiFgames](https://github.com/TiFcode/TiFgames).
