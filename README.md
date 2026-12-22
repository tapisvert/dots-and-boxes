# dots-and-boxes

Dots and boxes for two to four people, each on a phone, with an optional
tablet or TV as the table. It runs on the
[tapis](https://github.com/tapisvert/tapis) engine.

![Two of three phones and a tablet in the middle of a game](docs/screenshot.png)

Take turns drawing a line between two dots. Whoever draws the fourth side of a
box owns it and draws again. When every box is taken, the most boxes win.

## Play

One computer runs the game. It needs [Node.js](https://nodejs.org) 22.18 or
later and [git](https://git-scm.com). In a terminal:

```
git clone https://github.com/tapisvert/dots-and-boxes.git
cd dots-and-boxes
npm install
npm start
```

It prints a QR code and an address like `http://192.168.1.20:8080/`, and stops
with Ctrl-C. Each player scans the code, or types the address into the phone's
browser, and enters a name. When everybody is in, anyone taps Start. Everybody
has to be on the same network as the computer.

Touch the paper near a line to see it, slide to another one, and lift the
finger to draw it. Sliding away from the lines draws nothing.

- To show the board on a tablet or a TV, open the menu there and choose "Use
  this device as the table".
- A phone that locks or loses the wifi gets its seat back when the page is
  opened again.
- If the computer is stopped in the middle of a game, `npm start` goes on with
  it. `npm start -- --new` does not.
- To try it alone, open `/?as=1` and `/?as=2` in two tabs.
- `npm start -- --web-port 9000` picks another port, for a computer that is
  already running a game.

## The code

[`src/game.ts`](src/game.ts) has the rules. Whose turn it is comes out of the
`draw` action there, because closing a box keeps the turn. The page is
[`src/web.ts`](src/web.ts).

`npm test` checks the rules. `npx playwright install chromium` once, then
`npm run test:browser`, plays whole games in real browsers.

MIT licensed.
