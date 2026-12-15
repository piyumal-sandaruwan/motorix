# Motorix — Phase 2
A local React/TypeScript storefront prototype with a lazy-loaded, procedural Three.js vehicle explorer and a mock AI support adapter. All inventory, fitments and support responses are fictional. Not for real vehicle fitment decisions.

## Run on Windows
Install Node.js 22 LTS (or compatible newer version). In PowerShell, enter this frontend folder:

```powershell
npm install
npm run dev
```
Open the local address Vite prints (normally http://localhost:5173).

```powershell
npm run typecheck
npm run lint
npm run build
npm run preview
```

Dependencies are deliberately not installed or bundled. No lockfile is included; npm install will create one. Commit it after verifying the install.

## Architecture
- `components/`: reusable header, accessible native-dialog drawer, animation wrapper.
- `features/catalog/`: ProductCard and CategoryCard, filtering service.
- `features/vehicle/`: vehicle selector, animated hero, lazy-loaded 3D scene.
- `features/cart/`: Zustand store with local persistence, cart panel.
- `features/support/`: typed support service adapter and chat panel; replace mock adapter with authenticated backend API in future.
- `data/` and `types/`: fictional catalogue and domain interfaces.
- `styles/`: responsive CSS and design tokens. Native CSS instead of Tailwind to simplify manual setup.

## Verify manually
1. Resize to phone width, open mobile navigation and use filters.
2. Explore 3D vehicle, drag, zoom, select a hotspot, then switch back to image.
3. Filter by category, search by part number and select a complete vehicle; try no-result filters.
4. Add products, change quantities and toggle wishlist; reload to check persistence.
5. Open AI support and try compatibility, order, warranty and refund prompts.
6. Enable OS reduced-motion preference; verify animations are reduced.

## Limitations / next phase
The illustration assets are temporary crops from the generated Motorix reference mockup, not licensed product photography or verified product representations. The hero photo may retain reference callout labels; only the procedural WebGL scene has functional hotspots. Replace with clean licensed photos and a licensed GLB model later. The procedural model is not an exact vehicle. WebGL scene loads on demand to avoid unnecessary GPU usage. No backend, MongoDB, auth, real checkout, real AI or payments are connected. No install/build/browser verification was performed in the delivery environment. For production, verify accessibility, browser compatibility, asset licensing, fitment data, security and API integration.
