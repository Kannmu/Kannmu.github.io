export default function renderPagesZhPrivacyMd({ site } = {}) {
  return `
这份政策适用于 kannmu.com 上的博客和浏览器工具。

如有疑问，请[发邮件至 ${site.email ?? ''}](mailto:${site.email ?? ''})，或[查看联系方式](/zh/about/#contact)。

<details>
<summary class="panel-key">托管与浏览器存储</summary>

- GitHub Pages 和内容分发网络负责提供网页。出于交付和安全需要，服务商可能收到 IP 地址、请求地址、浏览器信息、访问来源和时间。参阅[GitHub 隐私声明](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)和[Cloudflare 隐私政策](https://www.cloudflare.com/privacypolicy/)。本站不设账号。
- 部分工具在浏览器中保存偏好、API 设置或草稿。PhoLo 在你的设备上处理所选照片，CalcFlow 在你的设备上计算。清除站点数据时可能一并清除已保存的工作；分享导出文件前请先检查。
- 你选择的语言保存在当前浏览器。未手动选择时，网站根据 Cloudflare 识别的访问地区设置默认语言。

</details>

<details>
<summary class="panel-key">外部服务</summary>

- **工具请求。** 使用 Image Studio、ZenMux 用量监控等工具发起请求时，你选择的服务商可能收到提示词、参考图、蒙版或 API 凭证。分享敏感信息前请查看该服务商的政策。不要通过邮件发送 API 密钥。
- **评论与嵌入内容。** 加载 [giscus](https://giscus.app/) 评论或外部媒体时，浏览器会连接相应服务。评论使用 GitHub Discussions。
- **访问统计。** 较早或独立发布的工具可能使用访问统计，服务商可能处理浏览量和访问来源。百度统计还可能使用 Cookie。

</details>

<details>
<summary class="panel-key">Google AdSense 与广告选择</summary>

启用 Google AdSense 自动广告后，符合条件的页面可能展示广告。Google 等供应商可能放置或读取 Cookie，并使用网络信标、IP 地址及其他标识符来投放和衡量广告，包括依据你在本站及其他网站上的访问记录投放广告。参阅 [Google 如何使用来自合作网站的数据](https://policies.google.com/technologies/partner-sites?hl=zh-CN)。

如果页面显示隐私选项，可以接受、拒绝或撤回同意。拒绝后，广告可能受限或停止展示，具体取决于地区、适用要求和设置。非个性化广告仍可能使用 Cookie 来控制展示次数、防止欺诈和汇总报告；如有适用要求，仍需征求同意。

- 通过 [Google 广告中心](https://myadcenter.google.com/) 或 [YourAdChoices](https://optout.aboutads.info/) 管理广告个性化。
- 在浏览器设置中拦截第三方 Cookie 或清除本站数据。
- 前往 [<code>ads.txt</code>](/ads.txt) 查看发布商信息。

</details>

`;
}
