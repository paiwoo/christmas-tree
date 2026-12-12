# 粒子圣诞树

给爱的人发一页圣诞星光。

一棵可以用手势、触屏或鼠标操控的粒子圣诞树，带极光、飘雪、礼盒和圣诞倒计时。可以互动，也可以放着当氛围摆件。

**简体中文 · [English](README.en.md)**

[在线地址 1 · Cloudflare](https://christmas.paiven.ccwu.cc/wish/) · [在线地址 2 · GitHub Pages](https://paiwoo.github.io/christmas-tree/wish/) · [下载地址 1](https://v.v8l.cn/s/QKnaMPG) · [下载地址 2](https://github.com/paiwoo/christmas-tree/releases/latest) · [反馈问题](https://github.com/paiwoo/christmas-tree/issues)

![粒子圣诞树，带祝福文字与倒计时](docs/preview.jpg)

## 先选一种打开方式

| 我想做什么 | 打开方式 |
| --- | --- |
| 马上体验，或发给朋友 | 打开[在线地址 1](https://christmas.paiven.ccwu.cc/wish/) 或[在线地址 2](https://paiwoo.github.io/christmas-tree/wish/)，无需安装 |
| 下载后断网使用 | 从[下载地址 1](https://v.v8l.cn/s/QKnaMPG)下载最新版 HTML；[下载地址 2](https://github.com/paiwoo/christmas-tree/releases/latest) 提供 ZIP，解压后打开 HTML |
| 自己修改或部署 | 下载 `christmas-tree-source.zip`，见文末部署说明 |

如果下载慢，优先使用[下载地址 1](https://v.v8l.cn/s/QKnaMPG)。

打开后，先点一下页面开启音乐，再点画面上的按钮就能玩。不开摄像头也可以使用。在线访问较慢时，可以选择离线包；离线文件已包含画面、字体、音乐和运行资源，无需先访问在线版。

## 手机、平板与电脑

| 设备 | 在线使用 | 离线单 HTML |
| --- | --- | --- |
| Windows 电脑 | 用支持 WebGL 的现代浏览器打开；鼠标拖动、点击按钮 | 解压后用浏览器打开 HTML |
| 安卓手机／平板 | 用浏览器打开；触屏拖动、点击按钮 | 下载并解压，用支持运行本地 HTML 的浏览器或工具打开 |
| iPhone | 用 Safari 打开；首次轻触开启音乐 | 可安装 **HTML Local Library for Safari**，将 HTML 导入该工具后打开 |
| iPad | 建议先使用在线版，浏览器能力会因系统版本而异 | 需要支持运行本地 HTML 的工具；此离线打开方式尚未在 iPad 实测 |

**iPhone 离线打开：** 从下载地址 1 下载最新版 HTML，导入 **HTML Local Library for Safari** 后打开。使用下载地址 2 时，先解压 ZIP，再导入其中的 `christmas-tree.html`。系统「文件」App 或聊天软件的预览可能只显示静止画面，不代表文件损坏。工具的可用地区和收费情况以 App Store 为准。

手势功能需要浏览器或本地工具提供摄像头权限。在线版使用 HTTPS；离线工具不支持摄像头时，仍可用按钮和触屏。iPhone 的网页全屏能力取决于系统与浏览器，可尝试 Safari「添加到主屏幕」。

## 怎么玩

| 操作 | 效果 |
| --- | --- |
| 张开手掌 | 散成星光 |
| 握拳 | 聚回圣诞树 |
| 握拳后左右移动 | 转动圣诞树 |
| 比耶 | 变成 Merry Christmas |
| 点击礼盒 | 拆开一份祝福 |
| 点击画面按钮 | 切换形态、散开程度、音乐、重播入场及拍摄模式 |

想用手势，点击摄像头按钮并允许权限，将手放到镜头能看见的位置。摄像头画面在浏览器本地处理，不会上传。带字拍摄保留祝福和倒计时；纯树拍摄隐藏界面，方便合影或录屏。

## 使用范围

**允许个人体验、非商业 DIY；未经书面授权，不得商业售卖。**

不得将本项目、修改版、离线 HTML 或随附素材未经授权作为付费商品、付费下载或付费交付内容销售。配乐不授予商业使用、单独提取、改编或再分发许可；个人体验时可在页面中播放。需要商业使用，请先通过 [Issues](https://github.com/paiwoo/christmas-tree/issues) 联系讨论授权范围，提交需求不代表已获授权。

项目自有部分的具体条款见 [LICENSE](LICENSE)。第三方库、字体和模型按其各自许可使用，见 [THIRD_PARTY.md](THIRD_PARTY.md)，不受本项目新增限制影响。本项目是提供源码的非商业授权项目，不采用允许商业使用的标准开源许可。此前已经授予的 MIT 许可不被追溯撤销，详见 LICENSE。

## 想用 AI 做自己的圣诞树？

打开[圣诞树 DIY 指南](https://github.com/paiwoo/christmas-tree-skill)，用你熟悉的编程 Agent 从第一棵会动的粒子树开始，按自己的喜好加祝福、倒计时和手势。只在本地欣赏也可以。

## 反馈与后续更新

首次打开会显示字体和特效的加载进度，同一浏览器再次访问通常会更快。开启手势时会分别提示摄像头授权、视频准备和模型加载；需要帮助时，可点击“复制问题信息”附在反馈里。电脑端限制最高 60 帧，并在持续掉帧时自动调整渲染分辨率。

遇到打不开、布局或操作问题，欢迎在 [Issues](https://github.com/paiwoo/christmas-tree/issues) 留言，说明设备、系统、浏览器、操作步骤和现象；截图前遮住个人信息。好的玩法和改进建议也欢迎提出，后续会结合反馈继续更新。

也可以关注微信公众号 [**派温正在生成**](https://mp.weixin.qq.com/s/xBhLuxMY2CBXqh2JLOJY3g?scene=1)，在相关项目文章下留言，我会跟进。

## 自行部署与本地运行

以下内容面向需要修改或托管页面的用户，普通使用直接选择在线版或离线版即可。

### 静态网站部署

可以直接将完整源码目录上传到支持 HTTPS 的静态托管平台。需要选择构建版本时，使用 Node.js 22 或更新版本，无需安装依赖：

```sh
npm run build       # dist-public：包含“更多”入口
npm run build:pure  # dist-pure：不包含该入口及相关资源
npm run build:site  # dist-site：根目录为纯净版，wish/ 为社区版
```

将对应产物目录上传到 GitHub Pages 或 Cloudflare Pages。`dist-public`、`dist-pure` 可独立部署在任意子目录；`dist-site` 需整体部署，以便 `wish/` 复用根目录中的字体、音频和运行库。仓库的 GitHub Pages 工作流会自动构建并发布 `dist-site`，Pages 的部署来源须设为 GitHub Actions。无需后端或 AI API。

Three.js、手势运行库、WASM、模型、字体和音乐随项目提供，不依赖海外 CDN。部署的使用范围仍须遵守上述许可。

### 在电脑上运行源码

已安装 Python 时，进入项目目录运行：

```sh
python -m http.server 8000 --bind 127.0.0.1
```

浏览器打开 <http://localhost:8000/>。资源可以断网加载。源码里的 `index.html` 使用 JavaScript 模块，需要通过本地服务打开；它与 Release 中可直接打开的离线单 HTML 不同。

仓库地址：<https://github.com/paiwoo/christmas-tree>。
