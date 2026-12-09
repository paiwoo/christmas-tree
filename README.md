# 粒子圣诞树

给爱的人发一页圣诞星光。

极光、飘雪、礼盒和一棵会随手势变化的粒子圣诞树。支持手机、平板和电脑，可用来合影、拍照或录视频。

![粒子圣诞树，带祝福文字与倒计时](docs/preview.jpg)

**[在线体验](https://paiwoo.github.io/christmas-tree/)** · **[下载离线版](https://github.com/paiwoo/christmas-tree/releases/latest)** · **[反馈使用问题](https://github.com/paiwoo/christmas-tree/issues)**

## 打开就玩

在线版用浏览器打开，点一下页面开启音乐，再用画面上的按钮操作。想用手势时，点击摄像头按钮并允许摄像头权限；不开摄像头也能玩。

离线版在 [Releases](https://github.com/paiwoo/christmas-tree/releases/latest) 下载 `christmas-tree-offline.zip`，解压后打开其中的 HTML。画面、字体和音乐都已包含在文件中，无需先访问在线版。

**iPhone 离线使用：** 在线版直接用 Safari 打开即可。离线 HTML 需要能运行本地网页的工具；可安装 **HTML Local Library for Safari**，将 HTML 导入后打开。系统「文件」App 的预览不等于浏览器运行，可能只显示静止画面。该工具的提供方、可用地区及收费情况以 App Store 为准。

Windows、安卓可以用支持本地 HTML 的浏览器或工具打开离线文件。首次轻触开启音乐；手势识别取决于打开工具是否支持摄像头权限，无法开启时仍可用按钮、鼠标或触屏操作。

使用中遇到问题，欢迎在 [Issues](https://github.com/paiwoo/christmas-tree/issues) 说明系统、浏览器、操作步骤和现象。截图前请遮住个人信息。

## 玩法

- 张开手掌：星光散开。
- 握拳：聚回圣诞树；握拳左右移动可转动树。
- 比耶：变成 Merry Christmas。
- 点击礼盒：拆开一份祝福。
- 通过画面上的按钮切换形态、音乐、散开程度，以及带字或纯树拍摄模式。

不开摄像头也可以使用鼠标、触摸和按钮操作。摄像头画面只在浏览器本地处理，不会上传。

## 在线部署

把项目目录完整上传到支持 HTTPS 的静态网站即可使用，不需要构建、后端或 AI API。

Three.js、手势识别运行库、WASM、模型、字体和音乐均随项目提供，不依赖外部 CDN，也不需要另外下载前端依赖。部署时保留目录结构。

项目仓库：<https://github.com/paiwoo/christmas-tree>。需要修改页面时，可下载源码包或克隆仓库；只想使用时选在线版或离线单文件即可。

## 本地使用

在已安装 Python 的电脑上，进入项目目录运行：

```sh
python -m http.server 8000 --bind 127.0.0.1
```

打开 <http://localhost:8000/> 即可使用，资源可在断网环境下加载。不要直接双击 `index.html`，浏览器需要通过本地服务加载 JavaScript 模块和手势模型。

手机、平板访问在线版时使用 HTTPS，并在开启手势时允许摄像头权限。首次轻触页面可开启音乐；iPhone 的全屏能力取决于浏览器，可通过“添加到主屏幕”获得更完整的显示区域。

## 许可

项目代码采用 [MIT License](LICENSE)。第三方库和素材的许可见 [THIRD_PARTY.md](THIRD_PARTY.md)。
