# TiFfunnel

**Pâlnia psihedelică 3D** — un joc din colecția [TiFgames](https://tifcode.github.io/TiFgames/), într-o singură pagină HTML autonomă (Three.js r160 inclus, fără CDN).

👉 **Deschide:** [https://tifcode.github.io/TiFfunnel/](https://tifcode.github.io/TiFfunnel/)

## Moduri de joc (selectabile din Setări)

Atinge sau fă click oriunde pe ecran în timpul jocului pentru a afișa discret butonul de **Setări (⚙️)**, de unde poți alege între cele trei moduri (alegerea se salvează în `localStorage`):

1. **Zbor** *(implicit)* — Bila pornește mare, în prim-plan, dinspre tine, și zboară circa 18 secunde direct spre lumina din centrul pâlniei, micșorându-se firesc cu perspectiva. Nu mai aterizează și nu se mai rostogolește pe suprafață: intră în centrul luminos, coboară lin, apoi urmează o pauză calmă și bila următoare. Înclinarea telefonului (sau mouse-ul și săgețile) schimbă doar zborul bilei, printr-o derivă blândă care revine mereu în centru; pâlnia nu se mai înclină în acest mod. Bolul și coada ascuțită se unduiesc continuu, organic, iar spre sosire gura pâlniei se deschide, se întinde spre bilă și o atrage ușor. Fără obstacole, fără punctaj, fără stres; doar armonie sonoră.
2. **BallRoll** — Aceeași experiență calmă cu pâlnia înclinată fluid (≤15°) și coadă ascuțită, dar bila pornește direct pe pâlnie.
3. **Parallax** — Prima versiune publicată, cu 12 niveluri, obstacole, inele de combo, scor, cronometru și control mental. La start apare mesajul „Atinge ecranul”. Sunetul de intrare în pâlnie este un acord luminos, iar atingerile de obstacole, margine și inele sunt suave. Obstacolele resping bila lin, ca o pernă. Pâlnia se înclină după telefon (sau săgeți / WASD pe calculator, cel mult 40° pe toate axele) și rămâne întreagă în ecran, inclusiv coada, pe telefon vertical, orizontal și pe desktop. Cursorul rămâne atracția mentală. După captură jocul nu se oprește: celelalte bile, cronometrul și fizica continuă, iar rezultatul nivelului apare după secvența picture-in-picture. Bila intră în spirală lină, fără salt, și coboară prin gaură spre coadă. Captura coboară câteva secunde printr-un tunel transwarp care se îngustează, se unduiește și are valuri pe suprafață, apoi urmează fluxul de nivel ca înainte.

## Controale

- **Zbor:**
  - **Telefon:** înclinarea telefonului deviază blând doar traiectoria bilei în zbor (permisiune iOS la *Începe*, calibrare automată + *Recalibrează* în Setări). Pâlnia rămâne dreaptă. Atingerea ecranului nu controlează bila — doar dezvăluie butonul **⚙️**.
  - **Calculator:** mouse sau săgeți / WASD deviază blând doar zborul bilei.
- **BallRoll:**
  - **Telefon:** înclinarea telefonului înclină pâlnia (cel mult 15°), cu aceeași calibrare. Răspunsul este proporțional: 30° pe telefon înseamnă 15° pentru pâlnie la sensibilitatea implicită. Citirile senzorului sunt filtrate în două trepte, iar pâlnia urmează ținta cu un arc critic amortizat.
  - **Calculator:** mouse sau săgeți / WASD pentru înclinarea pâlniei (limită 15°), cu aceeași mișcare lină.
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


## v6

- În toate modurile, bila este o marmură de sticlă transparentă cu un helix animat în nuanțe deschise de magenta, violet și roz, plus o aură animată.
- **Zbor:** bila pornește de la marginea de jos a ecranului, foarte mare, apoi se micșorează spre centrul pâlniei în circa 6 secunde. Urma albă a fost eliminată. Telefonul influențează doar zborul.
- **BallRoll:** la v6 înclinarea pâlniei putea ajunge la 40°; din v8 limita este 15°.
- **Parallax:** la captură, vederea principală rămâne din exterior, iar un cadru picture-in-picture arată apropierea din spatele bilei prin tunelul transwarp.
- Unghiul maxim implicit de înclinare este 40°, cu excepția BallRoll (15°). În Zbor, pâlnia nu se înclină după telefon; mișcarea ei organică și aplecarea de atracție rămân sub 40°. Parallax nu înclină pâlnia după control, deci limita de 40° se aplică acolo unde pâlnia chiar se înclină.


## v7

Bila este o marmură de sticlă cu o nebuloasă calmă, roz-lavandă-perlă, fără helix. Aura pulsează mai lent și mai discret. Zborul durează circa 18 secunde.

## v8 — BallRoll

În BallRoll, unghiul maxim al pâlniei este 15° pe toate axele și în combinațiile lor. Telefonul, mouse-ul și tastatura folosesc același filtru și aceeași mișcare lină, fără depășirea țintei. Zbor și Parallax rămân neschimbate.
