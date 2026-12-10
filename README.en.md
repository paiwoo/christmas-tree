# Particle Christmas Tree

Send someone you love a page of Christmas starlight.

An interactive particle tree with aurora, snow, gift boxes, and a Christmas countdown. Control it with gestures, touch, or a mouse, or leave it on as an ambient display.

**[简体中文](README.md) · English**

[Live demo 1 · Cloudflare](https://christmas.paiven.ccwu.cc/wish/) · [Live demo 2 · GitHub Pages](https://paiwoo.github.io/christmas-tree/wish/) · [Download 1](https://v.v8l.cn/s/QKnaMPG) · [Download 2](https://github.com/paiwoo/christmas-tree/releases/latest) · [Report an issue](https://github.com/paiwoo/christmas-tree/issues)

![Particle Christmas tree with greeting and countdown](docs/preview.jpg)

## Choose how to open it

| What you want | Where to start |
| --- | --- |
| Try it or share it with a friend | Open [live demo 1](https://christmas.paiven.ccwu.cc/wish/) or [live demo 2](https://paiwoo.github.io/christmas-tree/wish/); no installation required |
| Use it without a connection | Download the latest HTML from [Download 1](https://v.v8l.cn/s/QKnaMPG). Get the ZIP from [Download 2](https://github.com/paiwoo/christmas-tree/releases/latest) and extract it |
| Modify or host it yourself | Download `christmas-tree-source.zip`; see deployment below |

If downloads are slow, try [Download 1](https://v.v8l.cn/s/QKnaMPG) first.

Tap or click the page once to enable music, then use the on-screen buttons. A camera is optional. If the live page loads slowly, use the offline package. Its HTML includes the visuals, fonts, music, and runtime resources; you do not need to visit the live page first.

## Phones, tablets, and computers

| Device | Online | Offline HTML |
| --- | --- | --- |
| Windows | Open in a modern WebGL-capable browser; drag with the mouse or use the buttons | Extract the ZIP and open the HTML in a browser |
| Android phone / tablet | Open in a browser; drag with touch or use the buttons | Extract the ZIP and open the HTML in a browser or app that runs local HTML |
| iPhone | Open in Safari; tap once to enable music | Import the HTML into **HTML Local Library for Safari**, then open it there |
| iPad | Start with the live page; browser capabilities vary by OS version | Requires an app that runs local HTML; this offline workflow has not been tested on an iPad |

**iPhone offline steps:** Download the latest HTML from Download 1, import it into **HTML Local Library for Safari**, and open it there. If using Download 2, extract the ZIP first and import `christmas-tree.html`. Files or chat-app previews may show a still image instead of running the page. App availability and pricing depend on the App Store.

Gestures require camera permission in the browser or local HTML app. The live page uses HTTPS. If your offline app does not support camera access, buttons and touch remain available. Fullscreen support on iPhone depends on the OS and browser; try Safari’s **Add to Home Screen** option.

## Controls

| Action | Result |
| --- | --- |
| Open your palm | Scatter into starlight |
| Make a fist | Reassemble the tree |
| Move your fist left or right | Rotate the tree |
| Make a peace sign | Show “Merry Christmas” |
| Click a gift | Open a greeting |
| Use the on-screen buttons | Change shape, spread, music, replay the entrance, or switch capture modes |

For gestures, enable the camera button, grant permission, and place your hand in view. Camera frames are processed locally in your browser and are not uploaded. The text capture mode keeps the greeting and countdown; tree-only capture hides the interface.

## Permitted use

**Personal use and non-commercial DIY are allowed. Commercial sale requires prior written permission.**

Do not sell this project, modified versions, the offline HTML, or bundled assets as paid products, paid downloads, or paid deliverables without authorization. No license is granted for commercial use, extraction, adaptation, or redistribution of the music; it may be played within the page for personal enjoyment. For commercial requests, contact the maintainer through [Issues](https://github.com/paiwoo/christmas-tree/issues). A request is not authorization.

See [LICENSE](LICENSE) for terms covering project-owned material. Third-party libraries, fonts, and models retain their own licenses; see [THIRD_PARTY.md](THIRD_PARTY.md). These restrictions do not override those licenses. This is source-available software under non-commercial terms, rather than a standard open-source license that permits commercial use. Previously granted MIT rights are not retroactively revoked; see LICENSE.

## Feedback and updates

On first visit, a progress indicator shows font and visual preparation. Repeat visits in the same browser are usually faster. Gesture startup reports camera permission, video preparation, and model loading separately; use “Copy issue details” (复制问题信息) when reporting a problem. Rendering is capped at 60 fps, with adaptive desktop resolution when frame rates remain low.

Report loading, layout, or interaction problems in [Issues](https://github.com/paiwoo/christmas-tree/issues), including your device, OS, browser, steps, and what happened. Remove personal information from screenshots. Suggestions for new interactions are welcome; future updates will build on feedback.

You can also follow the Chinese WeChat publication [**派温正在生成**](https://mp.weixin.qq.com/s/xBhLuxMY2CBXqh2JLOJY3g?scene=1) and leave a comment under a related project article. I will follow up there.

## Hosting and local development

These steps are for people who want to modify or host the project. For everyday use, choose the live page or offline package above.

### Static hosting

The complete source directory can be served directly by an HTTPS static host. To select a build, use Node.js 22 or newer; no dependency installation is required:

```sh
npm run build       # dist-public: includes the optional creator entry
npm run build:pure  # dist-pure: excludes the entry and its resources
npm run build:site  # dist-site: pure root, community version in wish/
```

Upload the selected output directory to GitHub Pages or Cloudflare Pages. `dist-public` and `dist-pure` each support deployment under any subdirectory. Deploy `dist-site` as a whole: `wish/` shares fonts, audio, and runtime files with its parent. The included GitHub Pages workflow builds and publishes `dist-site`; set the Pages deployment source to GitHub Actions. No backend or AI API is required.

Three.js, the hand-tracking runtime, WASM, model, fonts, and music are included. There are no external CDN dependencies. Deployments must still comply with the applicable licenses.

### Run the source locally

With Python installed, run this from the project directory:

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open <http://localhost:8000/>. Resources can load without an internet connection. The source `index.html` uses JavaScript modules and needs a local server; it is different from the standalone offline HTML distributed in Releases.

Repository: <https://github.com/paiwoo/christmas-tree>.
