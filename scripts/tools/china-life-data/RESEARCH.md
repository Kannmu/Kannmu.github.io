# 中国生活工具：选题与数据源调研

调研截面：2026-11-29（Asia/Shanghai）。本文供维护者做选题和数据源复核，不作为面向访客的免责声明。范围为中国市场优先、非 AI、免登录、免密钥的静态工具；简体中文长尾问法优先验证，同时提供对应的英文入口。未访问或采集小红书正文；搜索结果、用户问法及媒体内容只用于判断需求，不纳入发布数据。

## 证据口径与优先级

| 层级 | 含义 |
| --- | --- |
| A / A-团队 | 本轮实际请求了公开数据端点并读取样本，或同伴提供了实际请求结果。均不等于已在 GitHub Actions runner 上验证；非 200、超时及未验证项仍明确列出。 |
| B | 官方 API 文档、许可、公告或项目维护说明。端点能响应和允许商用再发布是两回事。 |
| C | 行业报告、媒体转述、公开攻略等行为代理。媒体转述小红书的数据不是独立核算，也不代表具体关键词搜索量。 |
| D | 搜索结果标题或摘要；未把它当正文、搜索量或可靠指标值。 |

已核对[工具目录](../../../src/data/site/tools.json)和已跟踪的工具目录；本批与现有 AI 价格、闲鱼相机比价和 A 股训练不重题。首推 **拼假、旅行气候、旅行汇率**：分别有已核官方日期、可计算的多年样本、可持续更新的小体积官方汇率。日落的离线计算维护成本低，适合紧接着推出；Met 的图片策展和双语词表成本更高，但能覆盖文博长尾。冬住比较与旅行气候共用同一源，作为同工具的后续视图，不另做近似页面。

[中国日报转述《2026小红书兴趣游趋势报告》](https://cn.chinadaily.com.cn/a/202609/24/WS6ab4fa33e4b09a165c78ca4b.html)已取到正文，报告称兴趣驱动的体验型旅游搜索环比增长 48%，举例包括景德镇三宝村制瓷。这支持规划与文博体验方向，但不能外推出“梅瓶”“日出”或任何下列查询的搜索量。

## 五个入选工具

### 1. 中国拼假日历

- **要回答什么：**“我有 2 天年假，哪两天请能连休最久？哪天周六要上班？”输入可请天数，在日历分色显示官定放假、补班、普通周末及建议请假日。SEO：`2027春节请2天休几天`、`国庆调休哪天上班`、`China public holiday leave planner 2027`。
- **需求 C：**[中国旅游协会报告转载](http://www.cntour.cn/h-nd-5351.html)引用携程称，2026 中秋国庆每十位游客约一位选择两节连休；引去哪儿称拼假日期出游同比增长 52%。是观测到的出游行为，不是搜索量。
- **数据 A + B：**[holiday-cn 2027 JSON](https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/2027.json)与[国务院 2027 通知](https://www.gov.cn/zhengce/zhengceku/202611/content_7085102.htm)均为 HTTP 200。交叉核了春节 2 月 5–13 日放假及 1 月 31 日、2 月 14 日补班。字段 `year`、`papers`、`days[{name,date,isOffDay}]`。`isOffDay=false` 能覆盖本来休息的周末，普通周末仍需日历规则；`papers` 所属年份不是所有 `date` 的自然年，跨年需合并相邻年。
- **许可与维护：**[MIT 原文](https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/LICENSE)已取到，随快照保留许可和版权所有者，另链接政府通知核对日期事实，不转载通知网页。本批在日常 Action 中每天重验当年和下一年的 JSON，往年已校验数据用缓存。未见 Raw 专属固定额度；每轮仅少量小请求，做响应校验和退避。未公布年份不生成“已确认”的放假调休日。

### 2. 中国城市旅行气候

- **要回答什么：**选两座城市和月份，比较“平均每天最冷/最热多少度”和“这个月平均有几天下降水”。后续可在同一工具增加衣物提示和过冬的低温、昼夜温差、湿度比较。SEO：`哈尔滨10月旅游穿什么`、`上海6月下雨多吗`、`攀枝花和海口过冬哪个更潮`、`what to wear in Harbin in October`。
- **需求 C + D：**[知乎哈尔滨十月衣物问法](https://www.zhihu.com/question/635531020)见于搜索摘要，正文返回 403，未绕过。[过冬旅居选城报道](https://post.smzdm.com/p/a5rxqvzl/)正文已读，记录了“北海还是海南”和湿冷、昼夜温差等具体比较需求；其小红书互动数字未独立核验。
- **数据 A + B：**本批 [NASA POWER 逐日采集](../china-trip-weather/refresh.py)覆盖 16 个城市，首份为 2016–2025。只取 `T2M_MIN`、`T2M_MAX`（°C）和 `PRECTOTCORR`（mm/day），以本地太阳时 LST 归日。按月算日最低、日最高各自的均值，以及每月平均降水日数（每日 `PRECTOTCORR ≥ 1 mm` 算一天，含雪的水当量）。日值缺失、`-999`、无效或单位不符都拒绝发布整轮更新，不用剩下的样本填补。
- **调研取数样本：**[NASA POWER 1991–2020 上海逐日 JSON](https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M_MIN,T2M_MAX,RH2M,PRECTOTCORR,ALLSKY_SFC_SW_DWN&community=AG&longitude=121.47&latitude=31.23&format=JSON&start=19910101&end=20201231)及昆明、攀枝花、海口点均为 HTTP 200，每点 10,958 日、约 0.9 MB。湿度 `RH2M`（%）和太阳辐射 `ALLSKY_SFC_SW_DWN`（MJ/m²/day）是后续候选，不在首份快照内。实测上海 climatology 的 8 月 `T2M_MAX=39.57°C` 是时段极值，不是日最高温的平均值。
- **许可与维护：**[NASA POWER 数据目录](https://registry.opendata.aws/nasa-power/)列 CC BY 4.0；[引用指南](https://power.larc.nasa.gov/docs/referencing/)要求项目、服务名、版本和访问日期，并请求对外发布/分发时通知团队。[逐日接口](https://power.larc.nasa.gov/docs/services/api/temporal/daily/)单点最多 20 参数，可能 429，无已核固定吞吐额度。每年 7 月起检查能否将窗口滚动到上一个完整自然年，始终涵盖 10 个完整自然年；日常 Action 在覆盖期已合规时跳过重抓。需要回填时每城市一请求、低并发；格点不代表景点或室内实测。

### 3. 中国旅拍日出日落

- **要回答什么：**选地点、日期，显示北京时间日出日落、太阳方向与拍照时段；日光时间线不依赖联网。SEO：`赛里木湖日落时间 北京时间`、`梅里雪山日出方向`、`Xinjiang sunset time Beijing time`。
- **需求 C + D：**[新疆旅行社常见问答](https://163.com/dy/article/L87RKMDK0556LTAY.html)的搜索摘要出现“为什么晚上九点还没日落”；中国日报所引兴趣游报告支持户外方向，但不是拍摄关键词的需求量。
- **数据 A-团队 + B：**使用[锁定提交的 SunCalc 1.9.0](https://github.com/mourner/suncalc/tree/6bc2757074c1e5eaa2389aa2ab36806f04c6d2a0)作确定性计算。Photo-dev 已核 BSD-2-Clause 和北京参考结果；保留[上游许可](https://github.com/mourner/suncalc/blob/6bc2757074c1e5eaa2389aa2ab36806f04c6d2a0/LICENSE)，构建时校验 vendored 程序和许可的哈希。城市坐标采用 [GeoNames cities5000](https://www.geonames.org/export/)（CC BY 4.0），随快照归源。输入经纬度和当地日期，输出日出日落、暮光、黄金时段和太阳高度/方位等；SunCalc 方位从南向西量起，展示时转为北为 0° 的罗盘方位。本批 Action 按北京时间月首刷新预计算样本，日常检查不需要访问外部 API；用户选择其他日期也在浏览器离线计算。
- **启动门槛：**复核地点坐标、日期归属、统一使用北京时间（UTC+08:00）、分钟舍入和空事件。基于数学地平线，不计算天气、云层、山体遮挡或金山可见概率。外部参考源见下表，只用于少量交叉校验。

### 4. 人民币旅行汇率预算与 30/90 日对比

- **要回答什么：**填预计花费和当地币种，看折合人民币，切换 30/90 日看同一币对近况。SEO：`去日本玩10万日元预算多少人民币`、`日元人民币近90天汇率`、`JPY to CNY travel budget and 90-day chart`。首批不比较银行费率、DCC 报价、关税或转运费。
- **需求 C：**[日淘购物算账案例](https://post.smzdm.com/p/am9352rv)和[境外用卡讨论报道](https://post.smzdm.com/p/avgpkwv7/)给出“外币标价折合多少人民币”的实际任务。后者核了正文，是小红书讨论的二手报道；手续费话题只辅助说明动机，不承诺工具覆盖。
- **数据 A + A-团队 + B：**[ECB 日更 XML](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml)实际 HTTP 200；读 `Cube time`、`currency`、`rate`，2026-11-27 样本中每欧元 JPY=174.81、CNY=7.2912、HKD=8.5774。人民币交叉汇率用同日 `CNY/EUR ÷ 外币/EUR`。Research-data 已实测 [完整历史 XML](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml)及 [90 日历史 XML](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml)。[本批采集器](../rmb-trip-fx/refresh.py)用日档核最新观测，从完整历史档截取 30/90 个自然日，保留实际发布日，不填造周末价格。
- **许可与维护：**[ECB 发布说明](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html)为工作日约 16:00 CET（TARGET 关闭日除外）。日常合批每轮各取一次日档和完整历史档，源日期不变不产生更新；未见固定吞吐额度。[ECB 再发布条款](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html#c)要求准确和归源，派生交叉汇率注明已计算，不用官方标志或暗示背书。展示参考日，区别交易价；缺币先不发布，补币如使用不同来源须分系列。

### 5. Met 中国器物图鉴

- **要回答什么：**选梅瓶、青瓷或青铜器，对照图像、材质和朝代，打开馆藏详情页。SEO：`纽约大都会中国瓷器梅瓶`、`景德镇清代瓷器馆藏`、`Met Chinese meiping vase`。
- **需求 C：**首节中国日报的景德镇制瓷信号加上[境外看中国文物攻略](https://post.smzdm.com/p/apqm4qn2)支持器物兴趣；后者并非 Met 搜索量，也不能说明某展品在展。
- **数据 A + A-团队 + B：**[v1.1 梅瓶查询](https://collectionapi.metmuseum.org/public/collection/v1.1/search?departmentId=6&geoLocation=China&hasImages=true&q=meiping&offset=0&limit=3)实测 HTTP 200、111 个候选；[对象 48314](https://collectionapi.metmuseum.org/public/collection/v1/objects/48314)实测 200，为公版清代景德镇梅瓶。Lead 校验的[宽口径查询](https://collectionapi.metmuseum.org/public/collection/v1.1/search?departmentId=6&hasImages=true&geoLocation=China&limit=8)返回 12,674 个匹配，不是已授权图片数、发布精选数或用户搜索量。旧 `/v1/search` 实测 410；[新版文档](https://metmuseum.github.io/#search-v11)规定分页 `limit≤500`、`offset+limit≤10000`。展示以 `objectID`、`culture`、`period`、`objectDate`、`medium`、`objectURL`、`isPublicDomain`、`primaryImageSmall` 为主。不能只用 `country` 或从 `hasImages` 推断图像有授权。
- **许可与维护：**[Open Access CSV 与指引](https://github.com/metmuseum/openaccess)元数据 CC0，图像不在 CSV 内。只发布对象明确标为公版且图像可用的图片，保留馆名、藏品编号、原链接，区分翻译与馆方原字段。不暗示馆方背书。本批在同一个日常 Action 中于周一（UTC）及手动触发时检查精选与图片，低并发，不依赖未核吞吐额度。若以后要批量扩容，走 [MetObjects.csv](https://github.com/metmuseum/openaccess/blob/master/MetObjects.csv)（Git LFS），不要用搜索窗枚举全馆。启动主要成本是公版核验、器物中英词表、图像体积及缺字段处理。

## 后备与淘汰

下表的“月查/日查”是建议本站动作，不等同于官方承诺。未找到明文吞吐额度的源按小批量、低并发、缓存和退避处理，不做压测。

| 方向 / 问法 | 数据、证据和权利 | 频率、发布障碍及结论 |
| --- | --- | --- |
| **香港口岸客流**：看哪个口岸上个长周末人多；`深圳去香港哪口岸周末人少` / `Hong Kong border passenger counts by crossing` | A-团队：[入境处逐日 CSV](https://www.immd.gov.hk/opendata/eng/transport/immigration_clearance/statistics_on_daily_passenger_traffic.csv) 200；日期、管制站、入/出境、居民/内地访客/其他访客及总人数。[数据港条款](https://data.gov.hk/en/terms-and-conditions)适用于明确列入的开放数据，发布注明来源和修改，不挪用标志。 | 每日取 1 份整表；可做口岸和日型对比。日期修订、长表增长和节日匹配需测试。只有每日通关量，不是实时排队分钟；优先后备。 |
| **人民币历史购买力**：`2010年的100元相当于2025年多少钱` / `China inflation calculator 2010 to 2025` | A：[WDI 中国 CPI JSON](https://api.worldbank.org/v2/country/CHN/indicator/FP.CPI.TOTL?format=json&date=2015:2025&per_page=25) 200；`date`、`value`、`lastupdated`，2025=132.5965，基期 2010=100。[该指标页](https://data.worldbank.org/indicator/FP.CPI.TOTL?locations=CN)明确 CC BY 4.0，源为 IMF IFS，经 World Bank WDI 发布。[人民网](http://finance.people.com.cn/n/2013/1112/c1004-23508341.html)曾报道同类购买力问题。 | 年序列，月查 1 次足够；输入旧金额乘指数比。不是菜价、房租或个人实际通胀，复访频率比汇率低。 |
| **跨经济体物价尺**：`去日本当地物价比中国高多少` / `Japan vs China price level comparison` | A-团队 + B：[World Bank ICP 2021](https://datacatalog.worldbank.org/search/dataset/0066092/international-comparison-program-2021) CC BY 4.0；经济体、参考年、支出类别、购买力平价/价格水平指数。Research-data 已测[中日韩泰越 2021 年 API 样本](https://api.worldbank.org/v2/sources/90/country/CHN;JPN;THA;VNM;KOR/series/9100000/time/YR2021/classification/PX.WL?format=json)，未解析附件。 | 基准轮次更新，季度查元数据即可；样本年份及口径不代表今天预算，更无城市或单品价格。产品定位只做跨国总体物价量级。 |
| **中国访日游客预算样本**：`中国游客去日本人均花多少钱` / `average spending of Chinese visitors in Japan` | B-团队：[日本观光厅调查](https://www.mlit.go.jp/kankocho/tokei_hakusyo/gaikokujinshohidoko.html)有国籍/地区及分类消费表；默认适用日本政府 [PDL 1.0](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0)，上线前核各附件和第三方例外，注明来源及加工。此轮未独立解析工作簿。 | 季/年，单轮下载少量表；版式、日语字段与调查口径会变。给分项预算参考，不把样本均值当报价。 |
| **Cleveland 中国艺术**：`克利夫兰博物馆中国青铜器` / `Cleveland Museum Chinese bronzes` | A-团队：[Chinese Art API 样本](https://openaccess-api.clevelandart.org/api/artworks/?department=Chinese%20Art&has_image=1&limit=3)实测；对象 ID、部门、文化、年代、材质、图片与权利状态。[馆方 Open Access](https://www.clevelandart.org/open-access)说明 CC0 范围；样本只提供机读起点，图片逐件核。 | 月查精选。分页第 1 页成功不是额度认证，谨慎取图；适合第二馆扩容，不另做重题。 |
| **补足小币种**：`旅行去越南人民币预算` / `CNY travel budget for more currencies` | A-团队：[Frankfurter v2 CNY](https://api.frankfurter.dev/v2/rates?base=CNY)可补 ECB 缺的 5 个币种（不在这里推定币种名单）；[文档](https://frankfurter.dev/)有 `date/base/quote/rate` 与提供方信息。服务开源与上游数值的再发布权需分核。 | 日查；汇率可能来自不同中央银行/提供方及混合参考口径，不并入 ECB 同一连续历史序列。等逐币核来源、时间与权利后再接。 |
| **香港、日本官方公众假期**：`国庆去香港撞红日吗` / `Japan public holidays during my China leave` | B-团队：[香港公众假期数据](https://data.gov.hk/en-data/dataset/hk-dpo-statistic-cal)及[英文 JSON](https://www.1823.gov.hk/common/ical/en.json)，用数据港条款；[日本内阁府节日 CSV](https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv)为日期、名称，按对应政府 PDL 和来源标示处理。未复查 CSV 解析和时区。 | 年度变更、周查 1–2 个小文件；验证日本文件编码、地点、全年边界和补休日。不拿其他地区节日套用中国大陆补班逻辑。 |
| **独立天文参考**：`北京几点天亮` / `Beijing sunrise time cross-check` | B：[MET Norway Sunrise](https://api.met.no/weatherapi/sunrise/3.0/documentation)按地点、单日给日出日落时刻与方位等，数据 CC BY 4.0；[服务条款](https://api.met.no/doc/TermsOfService)要求负责人接受、可联系 UA、缓存并低于 20 req/s。其数据响应未测。A 失败：[USNO 上海样例](https://aa.usno.navy.mil/api/rstt/oneday?date=2026-11-29&coords=31.23,121.47&tz=8)请求超时。 | SunCalc 不需云请求；外部源只做人工抽样核时刻，不作定时全量依赖，也不把超时说成服务不可用。 |
| **食品标签比较**：`无糖饮料怎么看每100毫升含糖` / `compare sugar per 100 mL Chinese drinks` | B：[Open Food Facts 数据与政策](https://world.openfoodfacts.org/data)批量导出 ODbL，单条内容 DbCL，图片另有 CC BY-SA 和第三方权利；[API 文档](https://raw.githubusercontent.com/openfoodfacts/openfoodfacts-server/main/docs/api/index.md)给出商品读 15 次/分/IP、搜索 10 次/分/IP，并要求识别 UA。字段条码、每百克/毫升营养值、配料、销售地区。 | 导出日更，按周读批量文件比用 API 枚举合规；全量大，且中国商品覆盖、糖字段和标签日期都未抽样核准。暂缓。 |
| **中国世界遗产筛选**：`各省世界文化遗产有哪些` / `UNESCO heritage sites in China by province` | B：[UNESCO 官方 XML 与 syndication](https://whc.unesco.org/en/syndication/)有遗产编号、国别、入选年、经纬度等；官方规则明确再发布须授权。 | 名录年度更新，页面能下载不等于能商用再发布。原 XML 淘汰；如另立项，只评估独立 CC0 结构化来源并核名称完整性，不复制 UNESCO 正文、图像或地图。 |
| **ArtIC 扩充器物**：`芝加哥艺术博物馆中国瓷器` / `Art Institute of Chicago Chinese ceramics` | A-团队失败：[ArtIC 检索样例](https://api.artic.edu/api/v1/artworks/search?q=Chinese%20porcelain&limit=3)在本环境返回 403，未绕过；[官方 API 文档](https://api.artic.edu/docs/)另区分馆藏元数据和 `is_public_domain` 图片。 | 可设想月查；未确认实际取数和机器可用性，不做本批上游依赖。 |
| **天气预报免费 API**：`下周三亚会不会下雨` / `Sanya weather next week` | B：[Open-Meteo 条款](https://open-meteo.com/en/terms)规定免费 API 非商用，广告站属于商用。免费额度 600/分、5,000/小时、10,000/日，不改变服务授权；数据 CC BY 4.0 与服务使用是不同层。 | 实时预报本要频繁抓取；当前站有广告，免费端点淘汰，不通过 Actions 中转规避条款。 |

赶海潮汐、即时租金、车票余量也有直观需求，但本轮未找到同时满足中国覆盖、免登录、公开机器读取和可署名再发布的源。不要用平台正文、非公开接口、租赁挂牌或用户评论补齐数据缺口。

## 上线维护约定

沿用[站点合批更新流程](../../../.github/workflows/refresh-tool-data.yml)：采集在 CI，访客只读静态快照；一次提交合并已变化且校验通过的工具数据。气候只在覆盖期滚动时重新采集，天文样本按月刷新；其余工具也不因抓取时间变化而产生空更新。各工具至少记录来源 URL、数据或算法版本、实际生效日/基准区间、单位、转换及许可。首次 runner 冒烟确认 GitHub Raw、NASA、ECB、Met 的响应格式和超时；遇到 403 或 429 降频或保留上个有效快照，不换代理绕过。

SEO 用上述问题做少量有独立答案的英/中文场景入口，不为每个城市、金额或日期生成空壳。首屏直接给计算器、季节答案或图鉴；静态标题、简短方法、来源和日期对应机器可读 JSON 与 `llms.txt`。广告适配仍以站点公共设施为准，不以访客请求换取上游流量。
