# GenPlant

通用要求见[工具开发与发布](../../../scripts/tools/README.md#构建与维护)。英文入口与简体中文入口使用 `localized-app`，共用同一套 Vite 资源，保留旧 `?lang=zh-CN` 链接。

本地工程位于 `tool-workspace/apps/genplant/`。运行 `npm ci` 安装依赖，使用 `npm run dev` 开发，构建输出先放到系统临时目录。更新发布资源时同步更新[本工具的外壳](../../_includes/static-tools/shells/genplant.html)中的资源引用，并预览两种语言入口。CLI 批量发布须跳过这个受管外壳。
该应用保有独立的 Git 历史和远程地址，已从站点仓库的子模块中解除。
