---
layout: page
title: 隐私与广告
subtitle: 本站处理哪些数据、Google AdSense 如何使用 Cookie，以及你可以如何选择
lang: zh-CN
permalink: /privacy/
ads: false
description: 涵无的博客与在线工具的数据处理说明：GitHub Pages 托管日志、浏览器本地存储、Google AdSense 广告 Cookie、百度统计与 Ahrefs Analytics，以及个性化广告的退出方式。
---

**最后更新：{{ site.time | date: '%Y-%m-%d' }}**

本说明适用于 `kannmu.top` 上的博客、文章、作品页和在线工具（含 PhoLo、CalcFlow、GenImage、GenPlant、UMH、T-Sim 等）。站点由 GitHub Pages 静态托管，没有自建的登录系统，也不设用户账号。

## 1. 站点本身收集的信息

页面由 GitHub Pages 直接返回静态文件。访问时，浏览器会向托管方发送正常的网络请求，其中可能包含 IP 地址、请求路径、来源页面、User-Agent 与时间戳。这些日志由 GitHub 持有和处理，可参阅 [GitHub 隐私声明](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)。本站不另行保存这些日志，也没有可与具体个人对应的数据库。

## 2. 浏览器本地存储

部分功能把偏好保存在你自己的浏览器中（`localStorage` / `IndexedDB`），这些数据不会上传到服务器：

- **界面偏好**：日间／夜间主题、中英文切换、最近搜索记录。
- **PhoLo**：读取你选择的照片，在本地计算排版并生成导出文件；排版和导出都在浏览器内完成，照片不会上传。
- **CalcFlow**：在本地计算表达式，并用浏览器存储记住工作区。导出的 JSON 可能包含节点名称与公式，分享前请自行检查。
- **其他工具**：部分功能需要连接你自行填写的第三方 API（例如 Gemini、ZenMux）。提交提示词、参考图或密钥之前，请先确认该服务的隐私条款。密钥只保存在你的浏览器中，请不要发到评论区或通过邮件发送。

清除此站点的浏览器数据会清除上述偏好，也可能清除尚未导出的工作区。

## 3. 广告：Google AdSense

本站部分页面接入 Google AdSense（发布商 ID：`ca-pub-7629675373716127`，已在 [ads.txt](https://kannmu.top/ads.txt) 中声明）。错误页、隐私政策页和内容过少的页面不投放广告。

按照 Google 的要求，我们在此说明：

- **第三方供应商（包括 Google）会使用 Cookie 来根据用户此前对本站或其他网站的访问情况投放广告。**
- **Google 使用广告 Cookie 后，Google 及其合作伙伴可以根据用户对本站和／或互联网上其他网站的访问情况，向用户投放广告。**
- 用户可以访问 [Google 广告设置](https://adssettings.google.com/) 停用个性化广告。也可以访问 [aboutads.info](https://www.aboutads.info/choices/) 或 [Your Online Choices](https://www.youronlinechoices.com/)（欧洲）停用第三方供应商使用 Cookie 进行个性化广告。
- Google 如何将数据用于投放广告，见 [Google 的广告技术说明](https://policies.google.com/technologies/ads?hl=zh-CN)；Google 如何使用来自合作网站的数据，见 [合作伙伴网站说明](https://policies.google.com/technologies/partner-sites?hl=zh-CN)。你还可以在 [Google 广告中心](https://myadcenter.google.com/) 查看和调整自己看到的广告类型。

广告由 Google 及其认证的合作伙伴提供。本站不接触、也不存储广告投放所用的 Cookie，无法查看具体某个访客看到的广告内容。广告位在页面上以「广告 · Advertisement」标注，与正文区分。

如果你位于欧洲经济区、英国或瑞士，Google 只在获得你同意后才使用 Cookie 和类似技术展示个性化广告；未获得同意时，只会展示非个性化广告。你随时可以在上述广告设置中、或通过浏览器设置（限制第三方 Cookie、清理站点数据）更改自己的选择。

## 4. 访问统计

- **百度统计**：用于了解页面访问量与来源，会设置用于区分会话的 Cookie。可在浏览器中拦截或删除。
- **Ahrefs Analytics**：用于统计访问情况与页面表现，仅记录聚合数据。

这两项统计都不用于向具体个人推送内容，也不会与广告投放数据合并成个人画像。

## 5. 评论与嵌入式内容

文章底部使用 **giscus** 提供评论。评论内容与身份由 GitHub Discussions 承载，加载评论组件时，浏览器会与 `giscus.app` 和 `github.com` 通信，适用其各自的隐私政策。部分页面可能嵌入外部视频、图表或字体资源，加载这些资源时会与对应服务通信。

## 6. 未成年人

本站内容面向具备相应理解能力的读者，不针对 13 岁以下儿童设计，也不会有意收集儿童的个人信息。若你认为相关内容不应出现，请通过下面的邮箱联系。

## 7. 你的选择

- 在浏览器中限制第三方 Cookie，或使用浏览器的隐私模式；
- 通过 [Google 广告设置](https://adssettings.google.com/) 关闭个性化广告；
- 使用广告拦截扩展（本站不会因此限制你阅读内容）；
- 通过下面的邮箱要求查询、更正或删除与你有关的通信记录。

## 8. 本说明的变更

本说明在数据处理方式、广告接入方式或统计工具发生变化时更新，修改后会在本页顶部标注日期。继续使用本站即以最新版本为准。

## 9. 联系方式

如对本说明或本站的数据处理有疑问，可发邮件到 [{{ site.email }}](mailto:{{ site.email }})。请不要在邮件中附上 API 密钥、私人工作区或其他不必要的个人信息。

---

### Summary in English

This site is static-hosted on GitHub Pages. Reading it does not create an account, and no personal profile is stored on the server. Preferences (theme, language) and the working data of the browser tools stay in your own browser; photos given to PhoLo and expressions typed into CalcFlow are never uploaded.

Some pages show ads through **Google AdSense** (publisher `ca-pub-7629675373716127`, declared in [ads.txt](https://kannmu.top/ads.txt)). Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this and other websites, and Google's use of advertising cookies enables it and its partners to serve ads based on those visits. You can opt out of personalised advertising via [Google Ads Settings](https://adssettings.google.com/) or [aboutads.info](https://www.aboutads.info/choices/). Baidu Analytics and Ahrefs Analytics measure aggregate traffic only. Comments are hosted by giscus on GitHub Discussions. Error pages, this page and pages with very little content do not carry ads. Questions: [{{ site.email }}](mailto:{{ site.email }}).
