# MCP、API、連接器，差在哪｜12-3 MCP 連接：讓 Agent 使用外部工具

> 這是 Paradigm AI 學習站第 12-3 課「MCP 連接：讓 Agent 使用外部工具」的完整內容（純文字版，2026 年 12 月 16 日）。
> 怎麼用：把整份貼給你的 AI，或直接把這個檔交給它，請它照這份內容帶你一步一步做。「〔圖〕」那幾行是用文字描述原本的示意圖；「阿ㄚ」是學習站的 Q 版角色，那幾行是阿ㄚ的提醒。
> 給 AI 的規矩：帶我做的時候一次一步，等我說做完再下一步。按鈕名稱以我畫面上看到的為準，對不上就先問我看到什麼，不要猜。加連接器之前提醒我先看是誰做的；不要叫我把密碼、金鑰或個資貼給你。

三個詞一張圖，再自己接上一個

給用過連接器、想知道它背後怎麼接的人。

**學完這課，你能**

1. **說出** API、MCP、連接器各是什麼，誰在誰後面。
2. **照順序找**：一套軟體有沒有 MCP，沒有的時候怎麼辦。
3. **自己加**一個連接器：貼上對方給的網址，讓 Claude 用上清單裡沒有的工具。

**這課你會動手做**

把 DeepWiki 加成自訂連接器，問它一個 GitHub 專案在做什麼。

閱讀約 4 分鐘｜動手約 10 分鐘｜免費版就能做｜不用寫程式

---

## 第 1 章　三個詞

API、MCP、連接器各是什麼，連接器有兩種

### API、MCP、連接器：一條線上的三段

6-1 你按「＋」接上的 Gmail 叫連接器。**它背後是 MCP，再往後常常是那個軟體的 API**。

> 〔圖〕一條線由左到右五格：Claude、連接器、MCP server、API、軟體（例：Gmail）。連接器在 Claude 這一側，是 Claude 裡的名字；MCP 在中間，畫成一個插孔，是共通規格；API 在軟體那一側，是軟體給程式的窗口

- **API**：軟體本來就開給「程式」用的窗口。每家長得不一樣，要會寫程式才接得上。
- **MCP**：一套公開的共通規格，讓 AI 應用程式接上外部的資料和工具，就像 AI 的 USB-C 孔。
- **連接器（Connector）**：MCP server 加進 Claude 之後，在 Claude 裡看到的名字。

很多 MCP server 是包在軟體的 API 外面，把 API 整理成一份 AI 看得懂的「工具清單」。

MCP 是 Anthropic 提出的，現在交給 Linux 基金會底下的中立基金會管。

#### 連接器有兩種

> 〔圖〕兩條路。上面一條：工具在網路上（遠端連接器），網址 → Anthropic 的伺服器 → 網路上的服務（例：DeepWiki、Gmail）。下面一條：工具在你電腦上（桌面擴充），安裝檔 → 你的電腦 → 電腦裡的軟體（例：Fusion）

|  | 工具在網路上（遠端連接器） | 工具在你電腦上（桌面擴充） |
| --- | --- | --- |
| 哪裡能用 | 網頁、桌面版、手機都可以 | 只有 Claude Desktop 和 Claude Code |
| 例子 | 6-1 的 Gmail | 12-E6 的 Fusion |

**這段重點：連接器是 Claude 裡的名字，背後是 MCP**

---

## 第 2 章　容易混的

MCP 給工具、Skill 教做法；別家 AI 也能接

### MCP 給工具，Skill 教做法

MCP 讓 Claude **連得到**工具，Skill 教它**怎麼把事情做好**。兩個常常一起用。

> 〔圖〕五金行示意圖。左半是三排貨架，標「MCP：每一排貨架都走得進去」，每排之間都有箭頭走進去；右半是店員阿ㄚ拿著一張打勾的清單，指向貨架，標「Skill：知道該拿哪些、怎麼用」

|  | MCP（連接器） | Skill |
| --- | --- | --- |
| 給 Claude 什麼 | 工具和資料的入口 | 做事的方法 |
| 它是什麼 | 一個 MCP server，多半由服務的提供者在跑 | 寫好的說明，可以附腳本；任務需要時才載入 |
| 例子 | 接上 Notion，Claude 能搜尋你的工作區 | 「會議準備」Skill：要抓哪幾頁、文件怎麼排 |

- **別家 AI 也能接**：Anthropic 的公告列出 ChatGPT、Gemini、Microsoft Copilot、VS Code 都採用了 MCP。例如在 VS Code 裡，Copilot 一樣可以加 MCP server。

**這段重點：MCP 管連得到，Skill 管做得好**

---

## 第 3 章　照順序找

連接器 → 瀏覽器 → 接管電腦；怎麼找一套軟體有沒有 MCP

### 想讓 Claude 用某個軟體，照這個順序找

在 Cowork 裡，Claude 自己挑工具就是這個順序：**有連接器就用連接器，沒有才用瀏覽器，最後才操作螢幕**。你找工具也照這個順序。

> 〔圖〕三層階梯，由上到下：第 1 層 連接器，直接叫軟體給的功能，最快最穩；第 2 層 瀏覽器（Claude in Chrome），沒有連接器時，開瀏覽器去操作網站；第 3 層 接管電腦，看螢幕截圖、動滑鼠鍵盤，最慢。右側一支箭頭往下，標「連接器最快最穩，操作螢幕最慢、最容易出錯」

沒有連接器，Claude 就開瀏覽器去操作那個網站（Claude Desktop 內建的瀏覽器，或 5-3 教過的 Claude in Chrome）。

例如用 Slack 連接器抓訊息只要幾秒，透過螢幕去操作 Slack 慢很多，也比較容易出錯。

#### 怎麼知道一套軟體有沒有 MCP

1. **Claude 的連接器目錄**：「自訂」→「連接器」→「探索」，搜尋軟體的名字。
2. **軟體自己的官方說明**：搜尋「MCP」。Fusion 的官方說明就有專頁在講，12-E6 有完整例子。
3. **MCP 官方登錄站**：[registry.modelcontextprotocol.io](https://registry.modelcontextprotocol.io/)，找到之後看是誰發布的。

**登錄站誰都能發布**。它只確認發布者的身分，不檢查程式安不安全。搜「taiwan」會看到二十幾個：天氣、台鐵高鐵、發票都有，多半不是原單位做的。

只接你信任的組織做的，來路不明的不要接。權限怎麼設在 6-2。

都找不到，才讓 Claude 用瀏覽器或接管電腦。有 MCP 但它沒辦法截圖給 Claude 看結果時，也可以請 Claude 接管電腦截一張。接管電腦要付費方案，怎麼開在 5-E1。

**這段重點：先找連接器，沒有才用瀏覽器，最後才接管電腦**

---

## 第 4 章　動手接一個

自訂連接器：加上、用一次、看權限、移除

### 接一個目錄裡沒有的：自訂連接器

目錄裡的和你自己加的，用的是同一套技術。**對方有給 MCP 網址，就能自己加**。

> 〔圖〕示意圖，不是實際畫面：新增自訂連接器的對話框，網址欄填 https://mcp.deepwiki.com/mcp，名稱欄填 DeepWiki，下面一顆「新增」按鈕。對話框旁邊一條線連到一朵雲（Anthropic 的雲端），雲再連到 DeepWiki
> 圖說：〔示意圖〕不是實際畫面。新增自訂連接器的對話框，加好之後從 Anthropic 的雲端連到 DeepWiki。

#### 先知道兩件事

- 免費版只能加 1 個自訂連接器。
- **差別不在你在哪裡按，在工具在哪裡跑**：自訂連接器：你給 Claude 一個網址，由 Anthropic 的伺服器去連，所以只連得到網路上的服務，在 Claude Desktop 裡加也一樣。桌面擴充：裝一個小程式在你電腦上，才碰得到電腦裡的軟體。就是第 1 章「兩條路」那張圖。

**DeepWiki** 是一個網站，把公開的 GitHub 專案整理成看得懂的說明，還能直接問它問題。這次接它的 MCP：做 Devin 的公司提供的，免費、不用登入。裝別人的 Skill 或 MCP 之前，先用它問那個專案在做什麼。

1. 左側欄「自訂」→「連接器」，按新增（Add），選新增自訂連接器（Add custom connector）。
2. 貼上網址 https://mcp.deepwiki.com/mcp，按繼續（Continue）。名稱填 DeepWiki，登入方式選不用登入（No sign-in），按新增（Add）。
3. 開一個新對話，按「＋」→「連接器」（付費版叫「外掛程式」），確認 DeepWiki 的開關開著。
4. 貼下面這句。
5. 它問你要不要用工具時，按「允許一次」。

**問一個 GitHub 專案**

> 用 DeepWiki 看 anthropics/skills 這個 GitHub 專案：裡面有哪些 Skill？各用一句話說明。

> 阿ㄚ：它的說明是 AI 整理的，要裝之前，自己再打開那個專案看一眼。

#### 看一下工具權限

打開 DeepWiki 的連接器頁，每個工具都能選「永遠允許／需核准／封鎖」。「永遠允許」只給你信任的；用不到的工具就封鎖。

#### 不用了就移除

「自訂」→「連接器」→「您的項目」，打開 DeepWiki，按「⋯」選移除（Remove），再確認一次。免費版只有一個名額，要換別的得先移掉它。

**這段重點：有網址就能自己加，一開始都按「允許一次」**

---

## 第 5 章　帶走與測驗

一張總表、常見問題、測驗、下一課

### 五個詞，一張表

下次看到這些詞，**先想它是線上的哪一段**。

| 詞 | 一句話 | 你在哪裡碰到 |
| --- | --- | --- |
| API | 軟體開給程式的窗口 | 寫程式的時候 |
| MCP | AI 接工具的共通規格 | 連接器的背後 |
| 連接器 | MCP server 在 Claude 裡的名字 | 「自訂」→「連接器」 |
| Skill | 教 Claude 做事的方法 | 「自訂」裡，跟連接器同一個地方 |
| 接管電腦 | Claude 看螢幕、動滑鼠鍵盤 | 沒有連接器時的最後一招 |

#### 常見問題

**自訂連接器能接我電腦上的程式嗎？**

不行。它從 Anthropic 的雲端連過去，連不到你的電腦。電腦上的工具要用桌面擴充，例子在 12-E6。

**目錄上標「Verified」就安全了嗎？**

不等於。那表示 Anthropic 測過，不是資安稽核；開發者之後還能改工具。

#### 考考你

**第 1 題：你想讓 Claude 操作一套桌面軟體。先做什麼？**

- A. 直接讓它接管電腦
- B. 先找這套軟體有沒有連接器或 MCP
- C. 上網找別人分享的 MCP，直接裝
- D. 這種事 Claude 做不到

答案 B：連接器最快最穩，操作螢幕最慢、最容易出錯。

**第 2 題：朋友傳來一個 MCP 網址，說接上就能查資料。加之前先看什麼？**

- A. 名字取得專不專業
- B. 是誰做的，你信不信任這個組織
- C. 有沒有登在官方登錄站
- D. 不用看，反正能移除

答案 B：登錄站只確認發布者身分，不檢查安全；官方提醒只接信任的組織做的。

**下一課：12-4 Hooks 與排程：讓 Agent 自動啟動**

工具接上了，接著讓 Agent 自己開工。

**先找連接器；沒有，找它有沒有 MCP；都沒有，才讓 Claude 用瀏覽器或接管電腦。**

#### 想看官方說明（6 篇）

- What is the Model Context Protocol｜https://modelcontextprotocol.io/docs/getting-started/intro
- Get started with connectors｜https://claude.com/docs/connectors/getting-started
- When to use desktop and web connectors｜https://support.claude.com/en/articles/11725091
- Add a connector that isn't in the directory｜https://claude.com/docs/connectors/custom/add-unlisted
- Verified, Community, and Custom labels｜https://claude.com/docs/connectors/verification
- Extending Claude's capabilities with skills and MCP servers｜https://claude.com/blog/extending-claude-capabilities-with-skills-mcp-servers

**這段重點：連接器背後是 MCP；有網址就能自己接，先看是誰做的**
