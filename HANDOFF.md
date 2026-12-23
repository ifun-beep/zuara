# Zuara: AURORA 18 launch site

Front end only. Vite, vanilla ES modules, Three.js. No external 3D models.

- Run: `npm run dev` · Build: `npm run build` · Visual check: `npm run qa` (needs the ui-designer kit script on this PC)

## Files
- `src/main.js`: scroll timeline (`KEYS`), camera, callouts, configurator, form
- `src/yacht.js`: the five yacht assemblies and their materials
- `src/environment.js`: sky, sea, stars, mist
- `src/style.css`: design tokens in `:root`, all layout

To change a scene, edit its row in `KEYS`. Each row lists only what changes from the row above.

## Left for the next agent
1. Booking form (`#book-form`, `data-todo`): connect an endpoint, with sending and error states. It currently shows the confirmation without sending anything.
2. Send the chosen hull and sail with the booking (`build` in `main.js`).
3. Add privacy/legal links, social share image and analytics, if wanted.
4. Test on real phones and Safari. Only Chrome on an RTX 4060 has been checked.
5. Deploy.
