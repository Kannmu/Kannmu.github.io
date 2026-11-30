const english = {
  "向地性 Gravitropism": "Bend toward gravity",
  "向光性 X Phototropism X": "Bend toward light (X)",
  "向光性 Z Phototropism Z": "Bend toward light (Z)",
  "修剪 Pruning": "Pruning",
  "分叉角小 Split Angle min": "Min branch angle",
  "分叉角大 Split Angle max": "Max branch angle",
  "长度衰减 Length Decay": "Branch length falloff",
  "曲率频率 Curviness Freq": "Curve frequency",
  "曲率幅度 Curviness Amp": "Curve strength",
  "旋转小 Rotation min": "Min rotation",
  "旋转大 Rotation max": "Max rotation",
  "层数 Levels": "Branch levels",
  "分叉数小 Branch min": "Min branches",
  "分叉数大 Branch max": "Max branches",
  "叶片密度 Leafiness": "Leaf density",
  "花芽密度 Bloom": "Bud density",
  "叶色 Palette": "Leaf color",
  "云冠": "Cloud Crown",
  "风迹": "Wind Trail",
  "珊瑚": "Coral",
  "星芽": "Star Bud",
  "垂生": "Drooping",
  "向光": "Light-seeking",
  "舒展": "Spreading",
  "疏叶": "Sparse leaves",
  "繁叶": "Dense leaves",
  "轻羽": "Feathery",
  "素枝": "Bare branches",
  "盛花": "Full bloom",
  "初花": "Early blooms",
  "面板": "panel",
  "展开": "Show ",
  "折叠": "Collapse ",
  "收起": "Hide ",
  "基因面板": "plant settings",
  "植物库": "plant library",
  "种子已复制": "Seed copied",
  "复制失败，请手动选择": "Couldn't copy. Select the seed to copy it.",
  "花园中有 ": "Plants in the garden: ",
  " 株生命": "",
  "花园尚未种植": "Nothing planted yet",
  "光线：": "Light: ",
  "切换光线，当前": "Change light. Current: ",
  "风力：": "Wind: ",
  "切换风力，当前": "Change wind. Current: ",
  "更新模板": "Update template",
  "保存模板": "Save template",
  "选择模板 ": "Select template ",
  "编辑 ": "Edit ",
  "删除 ": "Delete ",
  "只能种植在圆台范围内": "Plant inside the round garden",
  "已达上限 ": "Plant limit reached (",
  " 株，删去一些再放": "). Remove a plant to add another.",
  "请先从植物库选择一个模板": "Choose a template from the plant library first",
  "模板生成失败": "Couldn't grow this template",
  "未选中植物": "No plant selected",
  "晨光": "Morning",
  "晴昼": "Daylight",
  "夕照": "Sunset",
  "静止": "Still",
  "微风": "Light breeze",
  "清风": "Breeze",
  "植物库中还没有模板": "No templates in the library yet",
  "分享链接已复制": "Share link copied",
  "复制失败，请手动复制种子": "Couldn't copy. Select the seed to copy it.",
  "请先选择一株植物": "Select a plant first",
  "没有可导出的植物": "No plants to export",
  "新的造物草稿": "New plant draft",
  "已生成一个变体": "Variation created",
  "模板已更新": "Template updated",
  "模板已保存": "Template saved",
  "圆台上没有足够的种植空间": "There isn't enough room to plant here",
  "已放置": "Planted",
  "已选择 ": "Selected ",
  " 已从植物库移除": " removed from the library",
  "花园已清空": "Garden cleared",
  "场景已恢复": "View reset",
  "初始化失败，请刷新或换用现代浏览器": "Couldn't open the garden. Reload or try another browser.",
};

export const chinese = /^zh(?:-|$)/i.test(new URLSearchParams(location.search).get('lang') || '');
export const text = key => chinese ? key : (english[key] ?? key);

document.documentElement.lang = chinese ? 'zh-CN' : 'en';
for (const el of document.querySelectorAll('[data-zh]')) {
  if (chinese) el.textContent = el.dataset.zh;
}
for (const attr of ['aria-label', 'data-tooltip', 'placeholder', 'content']) {
  for (const el of document.querySelectorAll(`[data-zh-${attr}]`)) {
    if (chinese) el.setAttribute(attr, el.getAttribute(`data-zh-${attr}`));
  }
}

const language = document.getElementById('tool-language');
if (language) {
  const url = new URL(location.href);
  url.searchParams.set('lang', chinese ? 'en' : 'zh-CN');
  language.href = url.href;
  language.lang = language.hreflang = chinese ? 'en' : 'zh-CN';
  language.querySelector('span').textContent = chinese ? 'English' : '简体中文';
}
