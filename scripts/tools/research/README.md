# 科研工具选型与维护 / Research Tools: Sources & Maintenance

本批次覆盖五个科研任务：查找开放获取期刊、比较文章处理费（APC）、查会议论文集、看期刊发文量、查论文出版后公告。核心依据是可批量获取、可追溯的官方元数据。来源与公开请求核对日期：2026-11-29。站点快照的时间、覆盖范围和记录数以各工具的 JSON 为准。

## 本批次定项 / Selected tools

| 工具 ID | 主要使用者与问题 | 来源、字段和口径 |
| --- | --- | --- |
| `oa-journal-finder` | 作者、图书馆员：按主题、地区或语种查 OA 期刊 | [DOAJ Journal CSV 文档](https://doaj.org/docs/journal-csv)与[公开 CSV](https://doaj.org/csv)。期刊名及别名、印刷／电子 ISSN、出版者及其所在国家或地区、主题、接受稿件的语言、期刊页及 APC 状态。覆盖的是 DOAJ 的期刊目录；OA 指读者的开放获取，APC 是作者侧的费用字段。 |
| `journal-apc-compare` | 作者、科研管理人员：把候选刊的 APC 并列比较 | 与 Finder 共用同一份 DOAJ 期刊快照；比较目录中登记的最高 APC 和原币种，另保留减免、其他收费及政策链接。来源明确标为无 APC、标为有 APC、费用未知是独立状态；计算与排序保留原币种。历史实付、混合期刊标价是不同数据集。 |
| `conference-proceedings` | 计算机科研人员：按会议系列和年份找出版卷、跳转目录 | [DBLP SPARQL](https://sparql.dblp.org/)，以受维护的会议系列、真实论文集卷与目录链接为主体。卷属于出版记录；同一年度可有多个卷、主会、workshop 或 companion，卷数是 DBLP 收录口径。录用数和录用率使用主办方发布的同赛道统计及明确分母。 |
| `journal-output-trends` | 作者、编辑和科研分析者：看同一本期刊的年度登记量 | [Crossref REST API](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) 的 `/journals/{ISSN}/works`，每刊固定一个主查询 ISSN，最近六个已完整结束的 UTC 日历年，按 `published` 年汇总上游分类 `journal-article`。计量单位是符合条件的 Crossref 登记记录，该类型是上游书目分类。 |
| `paper-status-lookup` | 读者、作者、编辑：用原文或公告标识找出版后公告 | [Crossref Retraction Watch 数据说明](https://www.crossref.org/documentation/retrieve-metadata/retraction-watch/)与[官方 CSV 仓库](https://gitlab.com/crossref/retraction-watch-data)。保留标题、期刊、公告类型与日期、原文和公告的 DOI／PMID；区分撤稿（Retraction）、更正（Correction）、关注声明（Expression of concern）、恢复（Reinstatement）。查询结果对应所匹配的公告记录，同一论文可关联多个公告。 |

### 官方接口与验证样例

- **DOAJ：**[Metadata 条款](https://doaj.org/terms/#metadata)把期刊级和文章级两类元数据均列为 **CC0**；本批次取期刊级。公开 CSV 无需登录或 key，官方称最多落后系统数据 30 天；Premium 帐号对应更新至一小时内的版本。实测对 `/csv` 发 `GET` 会跳转到可下载对象，预签名目标的 `HEAD` 则返回 403。批量采集用一个完整 CSV；[DOAJ API](https://doaj.org/docs/api/)更适合按条件查少量记录。保留纸本与电子 ISSN 的身份区别，按稳定记录身份关联同一来源的期刊与费用。
- **DBLP：**[官方 SPARQL 接口说明](https://blog.dblp.org/2024/09/09/introducing-our-public-sparql-query-service/)确认 `/sparql` 支持 `application/sparql-results+json`，日同步、公开且限频；实测匿名 `GET` 的 SPARQL 有 JSON 响应，经典 [Search API 样例](https://dblp.org/search/venue/api?q=NeurIPS&format=json&h=2) 进入 Anubis challenge。DBLP 元数据为 **CC0 1.0**。当前批量查询以 `publishedInStream` 关联系列，以卷的 `yearOfPublication` 划入含当前年的六年窗口；卷取 `Editorship` 和 `listedOnTocPage`，同卷且同目录的 `Inproceedings` 通过 `publishedAsPartOf` 关联，按论文 URI 去重计数。NeurIPS 2025 的卷实体 `conf/nips/2025` 指向真实目录 `db/conf/nips/neurips2025`。批量重跑或固定口径回溯可取 [DBLP 持久 RDF 导出](https://dblp.org/rdf/release/)或 [Dagstuhl DBLP XML 归档](https://drops.dagstuhl.de/entities/artifact/10.4230/dblp.xml.2026-11-01)，代价是下载和本地索引体积。
- **Crossref：**[Nature（采集器主 ISSN 1476-4687）可复跑请求](https://api.crossref.org/journals/1476-4687/works?filter=from-pub-date%3A2020-01-01%2Cuntil-pub-date%3A2025-12-31%2Ctype%3Ajournal-article&rows=0&facet=published%3A%2A)实测 `message.facets.published.values["2024"] = 4387`。`rows=0` 只取分面与汇总；`from-pub-date` 和 `until-pub-date` 框定年份，`facet=published:*` 返回各年桶。以 2026 年运行举例，窗口是 2020–2025；补登或更正会改变历史桶。每刊选一个 Crossref 主 ISSN，不把印刷和电子 ISSN 的计数叠加。[Crossref 查询与认证](https://www.crossref.org/documentation/retrieve-metadata/rest-api/access-and-authentication/)给出公开池的 filters/query 限 1 次/秒、并发 1，Polite 池以 `mailto` 标识、限 3 次/秒及并发 3，实际可查看响应的 `x-rate-limit-*` 与 `x-concurrency-limit`。该批次用聚合分面，许可适用 Crossref 产生的汇总（CC0）；出版商摘要是单独的版权层。
- **Retraction Watch：**[Crossref Licensing 表](https://www.crossref.org/documentation/retrieve-metadata/#73020)明确将 **Retraction Watch database** 列为 **CC0**，并在同页说明完整数据库以 CSV 下载；[Crossref 公告](https://www.crossref.org/blog/retraction-watch-retractions-now-in-the-crossref-api/)请求发表时引用 Retraction Watch 来源。CSV 公开、每工作日更新；汇总器取 `RetractionNature`、`RetractionDate`、`OriginalPaperDOI`／`OriginalPaperPubMedID` 与 `RetractionDOI`／`RetractionPubMedID`，原文标识与公告标识分别存储。浏览器在站内静态快照中按标识或标题查找。原始 CSV 的理由、备注或外部叙述字段不进入该查询数据契约。

## 候选来源 / Alternatives by use case

### 期刊身份、开放获取与费用

| 来源与主要人群 | 覆盖／字段 | 获取、更新、许可与取舍 |
| --- | --- | --- |
| [OpenAPC](https://raw.githubusercontent.com/OpenAPC/openapc-de/refs/heads/master/README.md) · 图书馆、经费管理和 OA 成本研究 | [核心 APC 表](https://github.com/OpenAPC/openapc-de/wiki/schema#apc-data-set)收录参与机构独立支付的项目；`period` 是支付年，`euro` 含 VAT 和折扣，另有 DOI、ISSN、`is_hybrid`。转型协议、单列附加费用、图书收费各有数据表。 | 公开 CSV，按 [release tag 或 DOI](https://github.com/OpenAPC/openapc-de/releases)固化版本，随机构报送与汇编版本更新；数据库 **ODbL**、单条内容 **DbCL**，发布衍生数据库时评估 ODbL 共享与归属条件。适合展示历史实付分布；本批次比较的是期刊层 APC 标示值，二者不混为一个价格。 |
| [OpenAlex Sources](https://help.openalex.org/data/sources/) · 跨学科检索、图书馆和文献计量 | `/sources` 提供 `issn_l`、ISSN、出版机构、`is_in_doaj`、`is_oa`、`apc_prices`、`apc_usd` 和 `apc_usd_by_year`；含混合刊。历史标价的一路来源是 [ScholCommLab CC0 数据](https://doi.org/10.7910/DVN/AZ985C)：14 家出版商，2019–2025；只列观察到的年份。OpenAlex 的 `diamond` 也包含没有记录标价的 fully-OA 刊。 | 数据 **CC0**，[API 鉴权](https://help.openalex.org/api/authentication/)当前明确区分**无 key**基本查询（10 次/秒，折合 `$0.10/日`额度）和**免费 key**（需验证邮箱，30 次/秒及 `$1/日`额度；cursor 第二页起需 key）；重查询另有限额。[Snapshot](https://help.openalex.org/access/snapshot/)免费匿名按季更新，API 持续更新，每日快照属付费服务；可只取 `sources` 分区。适合扩展混合刊或提供按年标价；本批次直接取 DOAJ 的标示值及其政策字段，避免把经过不同时间和价格定义的多个来源合并成一个值。 |
| [ISSN ROAD](https://portal.issn.org/road) · 图书馆编目、按 ISSN 交叉核对 | ISSN 注册库的 OA 子集，涵盖期刊、丛书、会议录、学术博客和机构库；另有公开 [ISSN-L 映射](https://portal.issn.org/issnl-table)，用于关联载体版本。 | ROAD 免费搜索，匿名 MARCXML/KBART 每日更新；完整注册库的 SRU 和 OAI-PMH 自动接入属于付费选项。[ISSN 公告](https://www.issn.org/newsletter_issn/road-dataset-now-available-in-kbart-version/)明确 BACON 发布的 ROAD KBART 为 **CC0**；普通 MARCXML 下载件与整个 ISSN Portal 不套用该许可，单独的商用再发布条件待核实。适合补辨期刊身份与 OA 资源类型，APC 首选具备明确标价字段的来源。 |
| [Unpaywall](https://help.openalex.org/access/unpaywall/) · 读者、图书馆链接解析器 | Crossref DOI → `is_oa`、`oa_status`、`best_oa_location` 等论文级可读副本与链接。 | 旧版 REST 接口 `/v2/{DOI}` 要 `email`；订阅变更 feed 提供日更，公开版与服务容量分开看。自 2025 年末与 OpenAlex 共用同一数据库，基础数据按 OpenAlex CC0 口径，链接所指版本各有许可；两接口不是独立证据。适合整理文章开放副本，不提供期刊 APC 或出版后公告。 |

### 会议卷、投稿日期与录用统计

| 来源与主要人群 | 覆盖／字段 | 获取、更新、许可与取舍 |
| --- | --- | --- |
| [ACL Anthology 数据访问](https://aclanthology.org/faq/api/) · NLP／计算语言学读者、作者 | GitHub XML/JSON 和 Python 包提供 event、volume、paper、作者、Anthology ID、DOI；适合区分主会、Findings、workshop 等卷并核对收录。 | 公开仓库、Python 包与论文 RSS，无必需 key；按收录更新，元数据更正常见 1–2 周。[ACL 材料版权](https://aclanthology.org/faq/copyright/)规定 2016 年前为 **CC BY-NC-SA 3.0**，2016 年及以后为 **CC BY 4.0**，第三方材料另行授权；未把全文许可外推为整库的统一授权。适合 NLP 补充，本批次以跨计算机子领域的 DBLP 为主。 |
| [OpenReview Notes v2](https://docs.openreview.net/how-to-guides/data-retrieval-and-modification/how-to-get-all-notes-for-submissions-reviews-rebuttals-etc.md) · 投稿者、研究开放评审者 | `content.venueid` 区分接受与其他投稿状态，`invitation`、`forum` 关联投稿、评审、决议；按 venue 流程陆续公开。 | [Note 与字段可见性](https://docs.openreview.net/getting-started/objects-in-openreview/introduction-to-notes.md)由各自 `readers` 控制，Note 可带独立许可；未核实跨 venue 统一转发许可或不限频匿名拉取。对 ICLR 2025 `api2.openreview.net/notes?content.venueid=ICLR.cc%2F2025%2FConference&limit=1` 匿名实测 403 challenge。适合链接公开讨论；录用率需要主办方发布完整分母，不能使用“可见 Notes 总数”。 |
| 主办方会议日历 · 准备投稿、参会的研究人员 | [NeurIPS 2026 Dates](https://neurips.cc/Conferences/2026/Dates)将主会摘要、全文、分会场会期分别列出，截止采用 AoE 而 Atlanta、Paris、Sydney 会期分开。[ICLR 2026 Dates](https://iclr.cc/Conferences/2026/Dates)还展示了会议年份与投稿年份不同。 | 公开日期页无登录，日程随主办方调整，格式与发布时间因届次而异；站点文本及 feed 的再发布授权逐会核实。适合为少量会议维护 `edition/track/location/kind/source_time_zone/source_url/last_verified`，同时保留 UTC 转换值；与已出版论文集保持独立。 |
| [CSRankings](https://csrankings.org/faq.html) · 研究机构或项目比较 | 以精选会议集与作者归属计算机构指标，公开代码、数据与方法；更新随项目维护。 | 官方 FAQ 对代码与数据注明 **CC BY-NC-ND 4.0**。仅作方法参考，不将其选表、排名或派生数据用作本批次来源；会议系列独立选择，出版卷查询走 DBLP。 |

### 文献身份、收录与出版后更新

| 来源与主要人群 | 覆盖／字段 | 获取、更新、许可与取舍 |
| --- | --- | --- |
| [Crossmark](https://www.crossref.org/services/crossmark/) · 引用者、编辑、图书馆员 | 参与发布者登记更正、撤稿、其他更新与政策。Crossref REST 中 `update-to` 记录关联及 `source=publisher` 或 `retraction-watch`；同一公告可能有两条来源记录。 | 由上游注册持续更新，公共 API 的认证及速率同 Crossref；元数据分层许可见前文。适合按 DOI 补充出版商通知、识别重复证据；本批次采用可离线重现的 Retraction Watch CSV，未接实时 Crossmark。 |
| [Europe PMC REST](https://europepmc.org/RestfulWebService) · 生命科学读者、文献分析 | 提供 PMID、PMCID、DOI、文献类型、发表信息与 OA 链接，含 PubMed 数据、全文馆藏和预印本等分层范围。 | [EMBL-EBI JSON 样例](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID%3A19717156%20AND%20SRC%3AMED&format=json&resultType=core)无 key 实测 200。增量依上游索引和来源，未核实数值级限额或统一保证；[EMBL-EBI 条款](https://www.ebi.ac.uk/about/terms-of-use/)要求归属，保留原数据所有者的权利条件。适合生医 DOI/PMID 对照与补查，来自 PubMed 的记录不算独立复核。 |
| [PubMed / NLM](https://pubmed.ncbi.nlm.nih.gov/help/#download-pubmed-data) · 生医读者、索引人员 | PubMed 是书目索引，NLM Catalog 是连续出版物身份目录，[PMC Journal List](https://pmc.ncbi.nlm.nih.gov/journals/) 是全文馆藏，分整刊、选择性纳入和 embargo 等情况。[NLM 公告关系](https://www.nlm.nih.gov/bsd/policy/errata.html)区分 Retracted Publication、Retraction Notice、Erratum 与 Expression of Concern。 | 年度基线 XML 加每日更新；[NCBI E-utilities 指南](https://www.ncbi.nlm.nih.gov/books/NBK25497/#_chapter2_Usage_Guidelines_and_Requiremen_)通常为无 key 3 次/秒、有 key 10 次/秒，提供 `tool`／`email`。按 [NCBI 数据使用政策](https://www.ncbi.nlm.nih.gov/home/about/policies/)区分 NLM 公共领域材料、第三方摘要与全文的权利。适合生医交叉核对；学科范围决定其作为跨学科趋势或公告查询的补充来源。 |

## 更新与交接 / Runbook

共用的 `scripts/tools/research/doaj/` 采集器一次生成两项期刊工具的数据；另外三项采集器分别位于 `scripts/tools/conference-proceedings/`、`scripts/tools/journal-output-trends/` 和 `scripts/tools/paper-status-lookup/`。完整快照供浏览器和 Agent 使用：站点 `/tools/<id>/data.json` 由 Astro 静态生成（两个 DOAJ 工具和论文公告从 `src/data/site/research/<id>.json.gz` 无损解压），其余工具沿用 `public/tools/<id>/data.json`；`src/data/site/research/<id>.json` 为 Astro 渲染的小型预览。两者的 `updated_at`（UTC）、`record_count` 和 `sources` 一致；完整快照另有 `schema_version: 1`、`tool_id` 和正文数据，`sources` 提供来源名、链接与许可。引用可从每个工具的 `/tools/<id>/llms.txt` 或页面 `Dataset` JSON-LD 进入完整 JSON，再按上文核对原始来源和计数口径。DOI、PMID 和期刊检索输入在浏览器内匹配本站快照，本批次不发起实时跨库联查。

[Refresh tool data workflow](../../../.github/workflows/refresh-tool-data.yml)在默认分支的每周一 **05:41 UTC（Asia/Shanghai 13:41）**，或 `workflow_dispatch` 时触发科研采集。各采集器独立运行刷新、其 `--check` 以及公共快照校验；通过的产物归入同一批快照提交，失败的保留上一份已验证数据。上游内容未变时保留原快照时间戳。[Check tools workflow](../../../.github/workflows/tools-check.yml)另外运行 Python 与 Node 单元测试及离线快照核验。

在仓库根目录运行，使用工作流同版本的 Python 3.12。下列四条执行下载与更新；只读核验时在对应命令末尾加 `--check`。

```sh
python -B scripts/tools/research/doaj/refresh.py
python -B scripts/tools/conference-proceedings/refresh.py
python -B scripts/tools/journal-output-trends/refresh.py
python -B scripts/tools/paper-status-lookup/refresh.py
```

- **复现 DOAJ：**`python -B scripts/tools/research/doaj/refresh.py --csv /path/to/doaj.csv` 读取本地完整公开 CSV 并生成两份工具数据；`--check` 只验证已生成的快照与预览，不联网、不写入。
- **核对趋势：**无可用 Polite 联系邮箱时，`python -B scripts/tools/journal-output-trends/refresh.py --public` 用公开池限速运行。年份换档时核对完整的六年窗口、单刊主查询 ISSN 和 Nature 示例，实际源数据以当期返回值为准。
- **定位刷新差异：**分别核对上游 HTTP 响应、源字段与时间，再比对生成 JSON 的覆盖和 Astro 预览；DOAJ 查总 CSV 跳转和列名，DBLP 查系列与实际 TOC，Crossref 查 `facets.published.values`，Retraction Watch 查原文／公告两套标识与类型。对 `429` 按源的响应头退避，使用各数据源明确的官方下载回退。
- **静态部署预算：**[GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits#usage-limits)规定发布站点上限 1 GB、每月 100 GB 为软带宽上限，且 Pages 的用途不包括运行在线商业业务、电商服务或主要用于促成商业交易／提供商业 SaaS 的站点。这是托管条款；源数据许可仍分别按上文核对。扩容时用上线快照总字节及单位访问下载量做预算，保留轻量 HTML 预览，浏览器按需取大快照。

## 后续机会 / Not implemented

| 方向 | 可验证信号与第一步 |
| --- | --- |
| 混合期刊 APC 年表 | 以 ScholCommLab 发布版或 OpenAlex `apc_usd_by_year` 做 ISSN-L 对照样本；把历史标示价、DOAJ 标示价、OpenAPC 含税实付分开列，先验证币种、年份和交集。 |
| 会议截止日与 ICS | 从少量稳定的官方日期页记录主会、workshop、摘要和全文，测试 AoE 跨日、夏令时和多会场；提供每个日期的原始来源与最近核对时间。 |
| DOI 开放版本查找 | 先用 OpenAlex／Unpaywall 验证 Crossref DOI 与版本链接的小批样本，分别展示出版版、接受稿、预印本及版本许可；按需要测试非 Crossref DOI 的 OpenAlex 路径。 |
| 出版后公告交叉核对 | 用已知 DOI、PMID 样本比较 Retraction Watch、Crossmark 的 `publisher` 记录和 NLM 公告关系，验证重复公告归并及多次公告的时间序列。 |

上述四项只有选型和验证方向；当前快照、页面和自动刷新范围为前文的五个工具 ID。
