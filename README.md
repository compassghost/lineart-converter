# Lineart Converter

Paste or drop a picture and download it as line art. Everything runs in your browser: nothing is uploaded, and the page's content security policy forbids outside requests.

## Credit

The method for getting line art comes from the r/Gunpla thread [Creating your own line art for dummies](https://www.reddit.com/r/Gunpla/comments/2e3wpq/creating_your_own_line_art_for_dummies/). The steps are: desaturate, duplicate the layer, invert it, set it to Color Dodge, then adjust with the Minimum filter.

## Use

- Paste (Ctrl+V or **Paste picture**), choose or drop a picture. The original appears on the left and the line art on the right (stacked on narrow screens).
- **Line thickness** is the Minimum filter radius (1 to 6, default 2).
- **Grain removal** (0 to 3, default 0) helps with grainy scans and prints. Level 2 suits visibly grainy pictures; higher levels also fade faint lines. This step, like the slight offset that turns flat black white, is an addition to the method.
- **Download PNG** saves the result at the picture's own size (up to 64 megapixels).
- **Download transparent PNG** saves only the lines: every pixel is black and its darkness becomes opacity. Put colour on a layer underneath.

Anything darker than about 12 out of 255 is treated as the same black, so invisible variation inside solid blacks leaves no marks. This is another addition to the method.

A colour edge with no ink also leaves a line, and thick dark lines can hollow out.

The page [how-it-works.html](public/how-it-works.html) explains the calculations. The image processing is entirely mathematical; no generative AI or trained model is involved.

## Develop

```
npm install
npm test
npm run build
```

The source page is `src/index.html`. The explanation page is `public/how-it-works.html`. The build writes the converter to the single file `docs/index.html`, puts the explanation page beside it and copies both to the repository root; these are committed, so GitHub Pages works from branch `main` with either folder (`/` or `/docs`). `npm run test:site` checks it in a hidden Electron window; set `IMPULSE_TRACE_FIXTURE` to try a picture of your own.

## License

MIT
