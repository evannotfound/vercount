<div align="right">
  <a title="en" href="README.en.md"><img src="https://img.shields.io/badge/-English-545759?style=for-the-badge" alt="english"></a>
  <img src="https://img.shields.io/badge/-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-4A628A?style=for-the-badge" alt="简体中文">
</div>

![vercount banner@3x](https://github.com/user-attachments/assets/e41667c9-f5f3-426f-b9f0-ece87d404840)

# Vercount 网站计数器

> Powered by: 🚀 Go + ✨ Redis + ▲ Next.js

Vercount 是不蒜子的替代方案，用来统计单页浏览量、全站浏览量和访客数。

不蒜子加载慢？又遇到 502？那就试试 Vercount。

- **一行脚本就能接入**：不用自己搭后端
- **从不蒜子切换**：保留原来的计数标签，首次计数时导入已有数据
- **页面不刷新也能计数**：React、Vue 和 Astro 都有对应的包，切换页面时照样计数
- **计数可以修改**：在 [vercount.one](https://www.vercount.one) 验证域名后，在后台修改浏览量和访客数
- **开源，支持自托管**：可以自己部署计数服务和后台

## 快速上手

如果你的网站每次打开新页面都会重新加载，添加这行脚本就能开始计数：

```html
<script defer src="https://events.vercount.one/js"></script>
```

想显示哪项统计，就加上对应的标签：

```html
本文阅读量：<span id="vercount_value_page_pv">加载中</span> 次
全站浏览量：<span id="vercount_value_site_pv">加载中</span> 次
全站访客数：<span id="vercount_value_site_uv">加载中</span> 人
```

### 支持框架

- React 和 Next.js：[ `@vercount/react` ](packages/react/README.md)
- Vue：[ `@vercount/vue` ](packages/vue/README.md)
- Astro：[ `@vercount/astro` ](packages/astro/README.md)
- 原生 JavaScript 和 Vite：[ `@vercount/core` ](packages/core/README.md)

## 从不蒜子切换到 Vercount

把原来的不蒜子脚本换成上面的 Vercount 脚本，页面里的 `busuanzi_*` 计数标签不用改。

某项计数在 Vercount 里还没有记录时，Vercount 会用不蒜子返回的旧数据（如果不蒜子在正常运行的话）作为起点。已有的计数不会被覆盖，也不会再跟不蒜子同步。

## 统计方式

每次访问计入当前页面和全站的浏览量。访客数用浏览器 Cookie 去重，同一浏览器访问同一网站的不同页面不会重复计为新访客。

**注意，不要用脚本刷访问量。**要调整计数，登录 [vercount.one](https://vercount.one) 验证域名，再到后台修改。

## 自托管

- [`apps/api`](apps/api)：计数服务，提供 `/js` 脚本并把计数存入 Redis
- [`apps/web`](apps/web)：官网和管理后台

## 💗 支持我

Vercount 是一个公益项目，诚挚希望能得到你的支持。哪怕是小额捐助，也能帮助我维持它的长期运行。

目前 Vercount 的运营费用由我个人承担，开销主要来自 Vercel、云服务器和 CDN。赞助请前往 [evannotfound.com/sponsor](https://evannotfound.com/sponsor)，非常感谢。

你也可以支持我的其他项目：

🎉 **ChatGPT Plus 会员，每月仅需 23.9 元！省下官网 20 美元/月**\
👉 [立即体验 GPT Plus 共享站](https://www.gptplus.ca/home)

- ✅ **官方正版账号池**，支持 GPT-6 等最新模型生成
- ✅ **国内直接访问**，无需梯子，即开即用
- ✅ **免费试用一天**，满意再付款，零风险体验
- ✅ 高级语音对话 + 超高对话上限，随便问不心疼
- ✅ 运营两年老站，售后有保障，Evan 亲自维护

[![gpt-billboard](https://github.com/user-attachments/assets/e4b142ad-b48f-4ea1-828e-57a743f54d90)](https://www.gptplus.ca/home)

👨‍💻 **Lumon Code 一站式编程平台，让效率翻倍！**\
💰 注册即送 $5 美元额度！\
👉 [立即体验 Lumon Code](https://www.lumoncode.com)

- ✅ 支持 GPT-6 等最新编程模型，代码生成更精准
- ✅ 每日额度自动重置
- ✅ Evan 运营保障，不满意包退，无后顾之忧

[![lumoncode-billboard](https://github.com/user-attachments/assets/f00bd10a-d6ed-4a6d-bfcb-a29aba0993f1)](https://www.lumoncode.com)

## Disclaimer

最终解释权归 EvanNotFound 所有。
