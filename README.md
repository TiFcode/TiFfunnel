# TiFfunnel

**Pâlnia liniștită** — o experiență 3D calmă din colecția [TiFgames](https://tifcode.github.io/TiFgames/), într-o singură pagină HTML autonomă.

👉 **Deschide:** [https://tifcode.github.io/TiFfunnel/](https://tifcode.github.io/TiFfunnel/)

## Despre

Înclini pâlnia, nu bila. Pâlnia se balansează fluid, ca un bol, cu un unghi maxim de 20°. Bila alunecă spre partea coborâtă și, încet, spre lumina din centru. Când ajunge acolo, se scufundă blând, apoi drumul continuă cu o bilă nouă.

Nu există obstacole, punctaj, cronometru sau stare de eșec.

Etapele **Respirație**, **Liniște**, **Armonie**, **Lumină** și **Pace** schimbă doar culorile și atmosfera.

## Controale

- **Telefon:** înclinarea telefonului înclină pâlnia. La **Începe** se cere permisiunea de orientare pe iOS, iar poziția din acel moment devine repausul. **Recalibrează** din Setări face același lucru mai târziu. Atingerea ecranului nu controlează bila.
- **Calculator:** poziția mouse-ului sau săgețile / WASD stabilesc înclinarea pâlniei, cu aceeași limită de 20°.
- **M** oprește sau pornește sunetul. **P** sau **Esc** pune pauză.

## Sunet

Doar armonie: pad-uri calde în pentatonică majoră, respirație lentă, un ton discret legat de rostogolirea bilei și un clopot blând când bila ajunge în lumină. Volum mic, cu treceri line.

## Salvare

`localStorage` păstrează doar setările (`tifFunnel_settings`: sunet, volum, sensibilitate, calitate) și etapa curentă (`tifFunnel_stage`).

## Build și teste

```bash
npm install
npm run build
npm test
```

## Structură

- `shell.html` — interfața în română
- `src/game.js` — bucla și legătura cu interfața
- `src/scene.js` — pâlnia 3D, shaderele și înclinarea vizuală
- `src/physics.js` — arc critic amortizat, limită de 20°, gravitație în cadrul înclinat
- `src/controls.js` — înclinarea telefonului, mouse și taste
- `src/audio.js` — pad-uri armonice
- `src/levels.js` — etapele de atmosferă
- `src/storage.js` — setări locale
- `build.cjs` — împachetează totul în `index.html`
- `tests/logic.test.mjs` — teste de înclinare, netezire, alunecare și sosire în centru

## Credite

- [Three.js](https://threejs.org/) r160 (licența MIT), inclus în `index.html`.
- Parte din [TiFgames](https://github.com/TiFcode/TiFgames).
