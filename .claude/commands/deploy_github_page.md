---
description: 安全檢查並經確認後，將專案推送到 GitHub 並部署到 GitHub Pages
argument-hint: "[repo 名稱，預設為資料夾名稱]"
disable-model-invocation: true
---

# 推送到 GitHub 並部署 GitHub Pages

指定的 Repo 名稱：`$ARGUMENTS`（空白時使用 `origin` 的 Repo；沒有 `origin` 時使用專案資料夾名稱）

依序執行以下步驟。全程使用繁體中文回報。

## 必須遵守

- 使用者在步驟 5 同意之前，不得 commit、建立 Repo、push 或變更 Pages 設定。
- 禁止 `--force`、`--force-with-lease`、`git add -f`、`--no-verify`，也不得刪除 Repo 或改寫歷史。
- 未經使用者明確同意，不得執行 `gh auth setup-git`、`gh auth login`、`gh auth refresh`、`git config --global`，或其他會修改全域 Git 設定或憑證的指令。詢問時要說明會改動什麼。
- 不得顯示 token、密碼或私鑰內容；發現敏感資訊時只回報檔名。
- 任何步驟失敗就停止，回報原因和目前狀態，不要跳過檢查繼續執行。
- Repo 名稱只能包含英數字、`.`、`_`、`-`，不符合就停止並請使用者更正。

## 1. 環境檢查

1. 執行 `gh --version`。未安裝時，說明可從 https://github.com/cli/cli/releases 下載官方版本，徵得同意後再協助安裝，並以官方 checksums 檔驗證 SHA-256。
2. 執行 `gh auth status --hostname github.com`。未登入時，說明登入過程可能在全域 Git 設定加入 GitHub 專用的 credential helper，再請使用者自行在一般終端機執行下列指令，完成後再重新執行本指令：

   ```bash
   gh auth login --hostname github.com --git-protocol https --web --scopes workflow
   ```

3. 確認權限包含 `repo` 和 `workflow`。缺少 `workflow` 時，請使用者執行 `gh auth refresh --hostname github.com --scopes workflow`。
4. 執行 `git config --get-urlmatch credential.helper https://github.com`，查看是否使用 gh。不是的話先停止，說明目前的設定，以及 `gh auth setup-git` 會修改 `~/.gitconfig` 中 GitHub 的 credential helper，再詢問要執行、沿用目前設定或取消。使用者沒有同意就不執行。

## 2. 判斷 Repo 狀態

1. 確認目前位於專案根目錄（有 `package.json`、`package-lock.json` 和 `vite.config.*`）。
2. 專案根目錄沒有 `.git` 時，執行 `git init -b main`。若專案位於另一個 git repo 內，停止並詢問。
3. 確認目前分支是 `main`，而且沒有進行中的 merge 或 rebase；否則停止並詢問。
4. 以 `gh api user --jq .login` 取得帳號，再決定目標 `<帳號>/<Repo>`：
   - 已有 `origin`：以它為準。若指向其他帳號，或和指定名稱不同，停止並詢問。
   - 沒有 `origin`：使用指定名稱或資料夾名稱。
5. 執行 `gh repo view <帳號>/<Repo> --json url,visibility,isEmpty,defaultBranchRef`。只有明確回應 Repo 不存在時才視為「新建」；網路或權限錯誤要停止。
6. Repo 已存在時：
   - 沒有 `origin` 就加入 `https://github.com/<帳號>/<Repo>.git`，再執行 `git fetch origin`。
   - 預設分支不是 `main` 時，停止並詢問；空的 Repo 除外。
   - 遠端有本機沒有的 commit，或兩邊沒有共同歷史時，停止並列出差異，由使用者決定如何處理。
7. 有 `origin` 時，執行 `git remote get-url --push --all origin` 確認實際的 Push URL（會套用 `pushurl` 和 `pushInsteadOf` 設定）：
   - 必須只有一個，而且指向 `github.com` 上的 `<帳號>/<Repo>`。可接受 `https://github.com/<帳號>/<Repo>` 或 `git@github.com:<帳號>/<Repo>`，結尾的 `.git` 可有可無。
   - 不一致時停止並詢問，不要自行修改。URL 內嵌帳號密碼時，遮蔽後再回報。
8. 把這個 Repo 的 commit 信箱設為 GitHub noreply，避免公開個人信箱：

   ```bash
   git config --local user.email "$(gh api user --jq '"\(.id)+\(.login)@users.noreply.github.com"')"
   ```

## 3. 準備部署設定並暫存異動

1. 沒有 `node_modules` 時執行 `npm ci`，再從 Vite 實際設定取得輸出目錄，以下稱為 `<outDir>`：

   ```bash
   node --input-type=module -e "import { resolveConfig } from 'vite'; import path from 'node:path'; const c = await resolveConfig({}, 'build'); console.log(path.relative(process.cwd(), path.resolve(c.root, c.build.outDir)))"
   ```

   `<outDir>` 必須是專案內的子目錄，不能是空白、`.` 或以 `..` 開頭，而且 `git check-ignore -q <outDir>/index.html` 要成功，避免建置產物被 commit。不符合就停止並詢問。
2. 詢問使用者這次是否要部署 GitHub Pages；`.github/workflows/deploy.yml` 已存在時不用詢問，因為推送到 `main` 就會自動部署。
3. 要部署時先檢查相容性。有任何一項不相容或無法確認，就停止，說明問題和可行選項，等使用者決定。不得自行修改現有 workflow、Repo 可見性或 Pages 設定：
   - **可見性**：Repo 是私人（或使用者打算建立私人 Repo），而且無法確認帳號方案支援私人 Repo 的 Pages。
   - **Actions**：`gh api repos/<帳號>/<Repo>/actions/permissions` 顯示 Actions 已停用，或限制使用官方 Action。
   - **Pages 來源**：`gh api repos/<帳號>/<Repo>/pages` 顯示 `build_type` 不是 `workflow`。404 代表尚未啟用，屬於正常。
   - **現有的 `deploy.yml`**：沒有在推送到 `main` 時觸發、缺少 `pages: write` 或 `id-token: write` 權限、沒有使用 `--base=./` 或等效的子路徑設定，或上傳路徑不是 `<outDir>`。
   - **其他 workflow**：`.github/workflows/` 內還有別的檔案會部署 Pages。
4. 要部署但沒有 `.github/workflows/deploy.yml` 時，依下列內容建立，並把 `<outDir>` 換成步驟 1 的結果。檔案已存在時不要覆蓋：

   ```yaml
   name: Deploy to GitHub Pages

   on:
     push:
       branches: [main]
     workflow_dispatch:

   permissions:
     contents: read
     pages: write
     id-token: write

   concurrency:
     group: pages
     cancel-in-progress: false

   jobs:
     deploy:
       runs-on: ubuntu-latest
       environment:
         name: github-pages
         url: ${{ steps.deployment.outputs.page_url }}
       steps:
         - uses: actions/checkout@v7
         - uses: actions/setup-node@v7
           with:
             node-version: 22
             cache: npm
         - run: npm ci
         # 使用相對路徑，讓網站能在 /<Repo>/ 子路徑下運作
         - run: npm run build -- --base=./
         - uses: actions/configure-pages@v6
         - uses: actions/upload-pages-artifact@v5
           with:
             path: <outDir>
         - id: deployment
           uses: actions/deploy-pages@v5
   ```

5. 執行 `git add -A`。這只會暫存異動，不會 commit。

## 4. 安全檢查與建置測試

1. 執行 `npm ci --dry-run`，確認 `package-lock.json` 和 `package.json` 一致。
2. 執行 `npm run build -- --base=./`，確認成功，且 `<outDir>/index.html` 的資源路徑以 `./` 開頭。
3. 執行下列檢查，並把第一行的 `<outDir>` 換成實際目錄。它會檢查暫存區、所有尚未推送的 commit，以及建置產物：

   ```bash
   OUT_DIR='<outDir>' bash <<'SCAN'
   # 安全檢查：只列檔名，不顯示敏感內容
   # 結束碼 0=通過，1=不通過或掃描失敗，2=沒有明確問題，但有項目需人工檢視
   set -Eeuo pipefail
   export LC_ALL=C
   finished=0; fail=0; review=0
   # 任何指令失敗而提前結束時，一律視為不通過
   on_exit() {
     if [ "$finished" != 1 ]; then
       echo "不通過 - 掃描未完成，不可推送"
       trap - EXIT; exit 1
     fi
   }
   trap on_exit EXIT

   allow='^\.claude/commands/deploy_github_page\.md$|(^|/)\.env\.example$'
   names='(^|/)\.claude/|(^|/)\.claude\.json$|(^|/)(CLAUDE(\.local)?|MEMORY)\.md$|(^|/)\.mcp\.json$|(^|/)\.env($|\.)|(^|/)\.(npmrc|git-credentials|netrc)$|(^|/)_netrc$|(^|/)id_(rsa|ed25519)|(^|/)secrets/|(^|/)credentials\.json$|\.(pem|key|p12|pfx|p8|jks|keystore)$|\.(db|sqlite3?)(-journal|-wal|-shm)?$|^server/data/|(^|/)node_modules/|(^|/)\.DS_Store$'
   secrets='gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|(^|[^A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}|[sr]k_live_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}|xox[baprs]-[0-9A-Za-z-]{10,}|npm_[A-Za-z0-9]{36}|eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}|BEGIN [A-Z ]*PRIVATE KEY|https?://[^/@ :"]+:[^/@ "]+@|/Users/[A-Za-z]'
   # 可能誤判的項目：寫死的密碼或金鑰、常見個人信箱、台灣手機號碼
   suspects='(^|[^A-Za-z0-9_-])["'\'']?(password|passwd|pwd|secret|api_?key|access_?token|auth_?token)["'\'']?[[:space:]]*[:=][[:space:]]*["'\''`][^"'\''`]{6,}|[A-Za-z0-9._%+-]+@(gmail|yahoo|hotmail|outlook|icloud)\.[a-z]+|(^|[^0-9A-Za-z.+/_-])09[0-9]{2}-?[0-9]{3}-?[0-9]{3}($|[^0-9A-Za-z.+/=_-])'

   # 執行陣列 cmd 並把結果存入 out；grep 類指令回傳 1 代表沒有符合，大於 1 代表失敗
   search() {
     local rc=0
     out="$("${cmd[@]}")" || rc=$?
     if [ "$rc" -gt 1 ]; then echo "不通過 - 搜尋指令失敗"; exit 1; fi
   }
   # 自訂指令會替換「錢字號加數字」，因此用變數 where、out 傳值
   blocked() { if [ -n "$out" ]; then printf '不通過 - %s:\n%s\n' "$where" "$out"; fail=1; fi; }
   suspect() { if [ -n "$out" ]; then printf '需人工檢視 - %s:\n%s\n' "$where" "$out"; review=1; fi; }
   # 檢查 list 內的檔名
   check_names() {
     cmd=(grep -iE -e "$names"); search <<<"$list"
     if [ -n "$out" ]; then list="$out"; cmd=(grep -vE -e "$allow"); search <<<"$list"; fi
     where="${scope} 含有禁止推送的檔案"; blocked
   }
   # 以 finder 加上 target 檢查檔案內容
   check_content() {
     cmd=("${finder[@]}" -E -e "$secrets" "${target[@]}"); search
     where="${scope} 含有疑似憑證或本機路徑"; blocked
     cmd=("${finder[@]}" -iE -e "$suspects" "${target[@]}"); search
     where="${scope} 含有疑似密碼或個人資訊"; suspect
     if [ -n "$email" ]; then
       cmd=("${finder[@]}" -iF -e "$email" "${target[@]}"); search
       where="${scope} 含有個人信箱"; blocked
     fi
   }

   root="$(git rev-parse --show-toplevel)"
   [ "$(pwd -P)" = "$root" ] || { echo "不通過 - 請在 Git 專案根目錄執行"; exit 1; }
   cmd=(git config --global --get user.email); search; email="$out"
   [ -n "$email" ] || echo "注意 - 沒有設定全域 Git 信箱，未比對個人信箱"

   # 1. 暫存區
   scope="暫存區"
   list="$(git -c core.quotepath=false ls-files)"
   [ -n "$list" ] || { echo "不通過 - 暫存區沒有任何檔案"; exit 1; }
   check_names
   finder=(git -c core.quotepath=false grep -la); target=(--cached); check_content

   # 2. 尚未推送的 commit，包含訊息和作者資訊
   refs="$(git for-each-ref --format='%(refname)' refs/heads)"
   if [ -n "$refs" ]; then
     commits="$(git rev-list HEAD --not --remotes=origin)"
     for commit in $commits; do
       scope="commit ${commit}"
       list="$(git -c core.quotepath=false ls-tree -r --name-only "$commit")"
       check_names
       target=("$commit"); check_content
       info="$(git log -1 --format='%ae %ce%n%B' "$commit")"
       cmd=(grep -cE -e "$secrets"); search <<<"$info"; [ "$out" != 0 ] || out=""
       where="${scope} 的訊息含有疑似憑證或本機路徑，符合行數"; blocked
       if [ -n "$email" ]; then
         cmd=(grep -ciF -e "$email"); search <<<"$info"; [ "$out" != 0 ] || out=""
         where="${scope} 的作者或訊息含有個人信箱，符合行數"; blocked
       fi
     done
   fi

   # 3. 建置產物
   scope="建置產物"
   [ -s "$OUT_DIR/index.html" ] || { echo "不通過 - 找不到 ${OUT_DIR}/index.html"; exit 1; }
   list="$(find "$OUT_DIR" -type f)"
   check_names
   finder=(grep -rla); target=("$OUT_DIR"); check_content

   finished=1
   if [ "$fail" != 0 ]; then echo "安全檢查不通過"; exit 1; fi
   if [ "$review" != 0 ]; then echo "沒有明確問題，但有項目需人工檢視"; exit 2; fi
   echo "安全檢查通過"
   SCAN
   ```

   - 只有結束碼 0，而且最後一行是「安全檢查通過」，才算通過。
   - **結束碼 1 或其他情況**：停止。不要自行刪除檔案或改寫歷史；說明是哪些檔案，並建議處理方式。
   - **結束碼 2**：逐一查看列出的檔案，判斷是否為誤判，回報時不得顯示疑似敏感的值。確定是敏感資料就停止；其餘在步驟 5 列出檔名和判斷理由，由使用者決定。
4. 另外閱讀這次異動的內容，留意上述規則抓不到的情況，例如寫死的密碼或個人資料。
5. 要部署 Pages 時，搜尋 `src/` 是否仍呼叫 `/api/`。有的話在步驟 5 明確警告：Pages 只能放靜態檔案，相關功能（例如註冊、登入）無法使用。

## 5. 使用者確認

1. 記下 `git write-tree` 的結果、目前的 `HEAD`（還沒有 commit 時記為「無」），以及尚未推送的 commit 清單，用來確認之後推送的內容和使用者看到的相同。
2. 以 `git -c core.quotepath=false diff --cached --name-status` 取得異動，並列出下列資訊：
   - GitHub 帳號、Repo 名稱、新建或更新，以及實際的 Push URL（新建時為預計的 URL）
   - commit 會公開的作者名稱和信箱
   - 公開或私人。新建時預設公開，並說明任何人都能看到原始碼；GitHub 免費方案的私人 Repo 無法使用 Pages
   - **新增、修改、刪除、重新命名的所有檔案**，分類列出，不可省略
   - 尚未推送的既有 commit
   - 完整的 commit 訊息，包含所有附加的署名行
   - 是否會部署 Pages，以及步驟 4 的警告和人工檢視結果
3. 使用 AskUserQuestion 詢問「確認執行」或「取消」，並在問題中寫明 Repo、公開狀態、檔案數量和是否部署。新建時另外提供「改為私人」。
4. 使用者取消時停止，並說明異動仍在暫存區，尚未 commit 或推送。使用者改變任何設定時，回到步驟 3 重新檢查相容性，再列出資訊並再次確認。

沒有異動、也沒有未推送的 commit 時，回報不需要推送。若 Pages 尚未成功部署，詢問是否要繼續步驟 7。

## 6. 推送

1. 再次執行 `git write-tree`，並確認 `git status --porcelain` 沒有未暫存的異動。結果和步驟 5 不同時，回到步驟 4。
2. 有暫存的異動時，以確認過的訊息執行 `git commit`。
3. Push 之前，確認實際提交的內容和使用者確認的一致：
   - `git rev-parse 'HEAD^{tree}'` 等於步驟 5 記下的 tree。
   - 新 commit 的上一個 commit 等於步驟 5 記下的 `HEAD`；第一個 commit 則沒有上一個。這次沒有新 commit 時，`HEAD` 必須不變。
   - `git log -1 --format=%B` 和確認過的訊息相同，作者和提交者的信箱都是 GitHub noreply。
   - `git rev-list HEAD --not --remotes=origin` 只包含新 commit 和步驟 5 列出的 commit。
   - 重新執行步驟 4 的安全檢查，結果和使用者確認時相同。

   任何一項不符就停止，不要 push，也不要自行修改或撤銷 commit；列出差異，由使用者決定。
4. Repo 不存在時，依確認的公開狀態建立：

   ```bash
   gh repo create <帳號>/<Repo> --public --source=. --remote=origin
   ```

   私人 Repo 改用 `--private`。
5. 依步驟 2 的方式再次檢查 `git remote get-url --push --all origin`，並確認 `gh repo view <帳號>/<Repo> --json nameWithOwner,visibility` 和使用者確認的 Repo、公開狀態一致。不符就停止，不要 push。
6. 執行 `git push -u origin main`。遭拒時停止並回報，不得強制推送。

## 7. 部署 GitHub Pages

不部署時略過此步驟。

1. 以 `gh api repos/<帳號>/<Repo>/pages` 查詢目前設定：
   - 404：執行 `gh api --method POST repos/<帳號>/<Repo>/pages -f build_type=workflow`。
   - `build_type` 已是 `workflow`：不用變更。
   - 使用其他部署來源：停止並詢問，使用者同意後才以 `--method PUT` 改為 `workflow`。
2. 以 `gh run list --workflow deploy.yml --commit <完整 commit SHA> --json databaseId,status,conclusion` 找到這次的執行紀錄。剛推送時可能還沒出現，稍等後再查。這次沒有推送、也沒有紀錄時，執行 `gh workflow run deploy.yml`。
3. 執行 `gh run watch <執行 ID> --exit-status`。
4. 若失敗原因是 Pages 當時尚未啟用，執行一次 `gh run rerun <執行 ID>` 並再次等待。其他失敗以 `gh run view <執行 ID> --log-failed` 查明原因後停止。

## 8. 驗證與回報

1. 以 `gh api repos/<帳號>/<Repo>/pages --jq .html_url` 取得網址，確認回應 200，且頁面引用的 JS 和 CSS 也能載入。剛部署時可能需要稍等再試。
2. 回報：
   - Repo 網址、公開狀態、commit SHA
   - 新增、修改、刪除的檔案數量
   - Pages 網址和驗證結果
   - 任何略過、失敗或無法使用的功能
