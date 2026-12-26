# Cape Town Stadium seat selector

Explore Green Point, choose a section and preview the rugby match from a seat. This is a procedural stadium model. Seat availability, match play and prices are simulated.

[Compare the original and revised views on desktop and phone](docs/review/README.md)

## Run locally

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) in a WebGL 2 browser. The stadium, match graphics and font are local to the build.

Set the number of seats, choose **Select seats** and pick a block. Blue chairs are available. A gold highlight previews a selection. Green markers and the action bar identify the chosen seats. **View from seats** takes you into the stand. Drag to look around, use the wheel to zoom, or press Escape to go back.

## Check a change

```sh
npm test
npm run typecheck -- --incremental false
npm run build
npm start -- -p 3000
```

See the [visual improvement guide](docs/visual-fidelity.md) for reference framing, the desktop and phone recording commands, and what to inspect before altering the scene.
