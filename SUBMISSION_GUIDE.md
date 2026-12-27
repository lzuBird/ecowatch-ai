# EcoWatch AI 参赛提交指南

AI for Humanity 2026 · AI for Sustainability  
中文项目名为**基于机器学习的土地覆盖智能分类与生态监测平台**。

官方赛程显示截止时间为 **2026 年 12 月 27 日 00:00 PST，即北京时间 12 月 27 日 16:00**。请以登录后显示的活动状态为准。官方活动页将短演示视频列为可选，截图和可运行原型可用于展示。 [赛事主页](https://ai-for-humanity.devpost.com/) · [赛事规则](https://ai-for-humanity.devpost.com/rules) · [官方赛程](https://ai-for-humanity.devpost.com/details/dates)

## Devpost 填写内容

登录赛事账号并进入提交页面。以下字段按 Devpost 通用流程及本赛事公开要求对应，实际字段以赛事表单为准。 [Devpost 提交流程](https://help.devpost.com/article/126-know-your-submission-steps)

| Devpost 字段 | 建议填写或上传 |
| --- | --- |
| Project name | EcoWatch AI。完整名称 **EcoWatch AI — Machine Learning-Based Land Cover Classification and Ecological Monitoring Platform** 已写在 Story 首行。若标题字段允许，也可以使用全称。 |
| Project tagline | Train and audit land cover models in an offline remote sensing lab. |
| Category / Track | AI for Sustainability |
| Project story / Description | 从 [PROJECT_DESCRIPTION.md](PROJECT_DESCRIPTION.md) 复制 **Inspiration** 至 **AI assistance disclosure**。如标题栏填短名，在 Story 顶部保留完整英文名。 |
| Built with | JavaScript、HTML、CSS、Canvas、Web Workers、Random Forest。若表单支持，可加 Node.js，注明用于运行测试。 |
| Technical explanation | 若单独提问，复制英文 Story 的 **AI and machine learning methodology**。详细方法见 [METHODOLOGY.md](METHODOLOGY.md)。 |
| Responsible AI / AI disclosure | 若单独提问，使用英文 Story 对应两节，并参考 [AI_DISCLOSURE.md](AI_DISCLOSURE.md) 的英文披露。仅补充您实际完成的工作。 |
| Thumbnail image | 上传 `screenshots/06-devpost-thumbnail.png`，实机运行截图，3:2，低于 5 MB。 |
| Image gallery | 上传 `screenshots/01-natural-color.png` 至 `05-mobile-ndvi.png`。它们依次展示自然色、分类图、模型评价、两期变化及中文版移动布局。 |
| Try it out / Code repository | 填您已发布且评委能够打开的真实 HTTPS 页面、仓库或可访问项目材料链接。静态站点可直接用包内的 `index.html` 作为入口。 |
| File upload | 若赛事表单提供附件入口，上传完整的 `EcoWatch-AI.zip`。 |
| Video demo | 按赛事公开说明可留空。 |
| Team / Eligibility | 填写真实队员、提交者类型、常住国家或地区、学生资格及表单所需信息。 |
| Terms / Submit | 审阅赛事条款和生成式 AI 披露后，由参赛账号确认提交。 |

## 个人需要完成的步骤

1. 解压并打开 `index.html`。切换 **Model evaluation** 查看留出集精度，切换 **Change analysis** 核对模型预测变化与模拟参考变化。
2. 核对学生资格和队伍署名。仅记录自己实际做过的工作，例如运行原型、核对方法或整理提交材料。
3. 若表单需要访问链接，使用自己的账户发布静态入口或共享代码包，然后用未登录窗口打开链接，验证评委可访问。源码发布及许可由提交者确认。
4. 按表上传封面和截图、粘贴英文 Story、填链接或提交 ZIP。在赛程截止前完成 **Submit**，回到 My Projects 核对状态为 **Submitted**。 [Devpost 官方提交说明](https://help.devpost.com/article/122-how-to-enter-a-submission)

## 约一分钟的原型展示顺序

1. 打开首页指出 **Synthetic Remote Sensing Data**，从自然色切到 **Land cover**。
2. 进入 **Model evaluation**。说明默认 T1 总体精度为 84.3%，T2 为 83.7%，两者均基于模拟场景中的 6,144 个空间留出像元。打开 **Held-out errors** 看错误分布。
3. 进入 **Change analysis**，切换 **Model predictions** 和 **Synthetic reference**。指出默认情景中模型判为变化的面积为 486.4 ha，模拟参考为 172.0 ha。该差异适合展示分类误差如何传播到变化分析。
4. 修改一项情景或模型参数，点击 **Run analysis**。结果更新后可展示 CSV、HTML 报告或 PNG 地图导出。
