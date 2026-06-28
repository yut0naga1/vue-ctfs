<template>
  <div>
    <h2>{{ challenge?.title }}</h2>
    <p>タグ: {{ challenge?.tags.join(', ') }}</p>
    <hr />
    <template v-if="challenge?.id === 'xss'">
      <h3>対策版（v-html 不使用）</h3>
      <div style="background:#e8f7ee;border:1px solid #6cc28b;padding:.75rem;border-radius:8px;margin:.5rem 0">
        <p style="margin:.25rem 0"><strong>対策:</strong> ユーザー入力を <code>v-html</code> で挿入せず、テキスト補間（<code v-pre>{{ }}</code>）で表示します。HTMLタグはエスケープされ、スクリプトは実行されません。</p>
        <ol style="margin:.25rem 0 0 1.25rem">
          <li>下のテキストエリアに脆弱版と同じペイロードを入力する。</li>
          <li>プレビュー領域でタグがそのまま<strong>文字列として</strong>表示され、実行されないことを確認する。</li>
          <li>確認できたらフラグ <code>SAFE{no_v_html}</code> を提出する。</li>
        </ol>
        <details style="margin-top:.5rem">
          <summary>ヒントを表示</summary>
          <ul style="margin:.25rem 0 0 1.25rem">
            <li><code>&lt;img src=x onerror=alert(1)&gt;</code> を入れても <code>alert</code> は出ません。</li>
            <li>脆弱版と異なり <code>window.__FLAG_XSS</code> のような秘密もグローバルに露出していません。</li>
          </ul>
        </details>
      </div>
      <textarea v-model="userInput" placeholder="ここに入力してプレビューを確認" style="width:100%; min-height:120px"></textarea>
      <!-- 安全: v-html ではなくテキスト補間で表示するため HTML はエスケープされる -->
      <div style="border:1px solid #ccc; padding:.5rem; margin-top:.5rem; white-space:pre-wrap">{{ userInput }}</div>
    </template>

    <template v-else-if="challenge?.id === 'cookie'">
      <h3>対策版: sid は httpOnly のため JS から読めない</h3>
      <div style="background:#e8f7ee;border:1px solid #6cc28b;padding:.75rem;border-radius:8px;margin:.5rem 0">
        <p>安全版では sid Cookie が <code>httpOnly: true</code> で発行されるため、<code>document.cookie</code> からは参照できません（XSS が起きても盗み出せません）。</p>
        <p><strong>やること:</strong> DevTools → Application → Cookies で sid の値を確認し、その値（初期状態では <code>demo-session</code>）をフラグとして提出してください。</p>
        <details style="margin-top:.5rem">
          <summary>ヒントを表示</summary>
          <ul style="margin:.25rem 0 0 1.25rem">
            <li>下のボタンで <code>document.cookie</code> を表示すると、sid が含まれないことを確認できます。</li>
            <li>sid は DevTools の Cookies 一覧でのみ確認できます。</li>
            <li>CSRF対策用の <code>csrfToken</code> は <code>httpOnly:false</code> なので JS から読めます（Double Submit のため）。</li>
          </ul>
          <button @click="showCookies" style="margin-top:.5rem">document.cookie を表示</button>
          <p v-if="cookieMsg" style="margin:.25rem 0 0"><code>{{ cookieMsg }}</code></p>
        </details>
      </div>
    </template>

    <template v-else-if="challenge?.id === 'csrf'">
      <h3>対策版: CSRFトークン必須（POSTのみ）</h3>
      <div style="background:#e8f7ee;border:1px solid #6cc28b;padding:.75rem;border-radius:8px;margin:.5rem 0">
        <p>安全版では送金は <code>POST /api/transfer</code> のみで受け付け、<code>csrfToken</code> Cookie と <code>x-csrf-token</code> ヘッダの一致（Double Submit パターン）を必須にしています。GET での送金は廃止し、さらにレート制限も適用しています。</p>
        <ol>
          <li><strong>正規の送金</strong>を実行 → トークンが一致するため成功することを確認する。</li>
          <li><strong>トークン無しの送金</strong>を実行 → <code>403</code> で拒否され、CSRF 攻撃が成立しないことを確認する。</li>
          <li>確認できたらフラグ <code>SAFE{csrf_double_submit}</code> を提出する。</li>
        </ol>
        <div style="display:flex; gap:.5rem; flex-wrap:wrap; margin-top:.5rem">
          <button @click="legitTransfer">✅ 正規の送金（POST + token）</button>
          <button @click="attackTransfer">🚨 トークン無しで送金（CSRF再現）</button>
        </div>
        <p v-if="transferMsg" style="margin:.5rem 0 0">{{ transferMsg }}</p>
        <details style="margin-top:.5rem">
          <summary>ヒントを表示</summary>
          <ul style="margin:.25rem 0 0 1.25rem">
            <li>脆弱版の <code>&lt;img src="/api/csrf/transfer?..."&gt;</code> のような GET 攻撃は、安全版にはエンドポイントが存在しないため成立しません。</li>
            <li>クロスサイトからのリクエストは <code>x-csrf-token</code> ヘッダを付けられないため、トークン照合で弾かれます。</li>
          </ul>
        </details>
      </div>
    </template>

    <hr />
    <FlagForm v-if="challenge" :challenge-id="challenge.id" @solved="solved = true" />
    <p v-if="solved">Solved!</p>
  </div>
</template>
<script setup lang="ts">
import { ref, onMounted } from 'vue'
import FlagForm from '../components/FlagForm.vue'
type Challenge = { id: string; title: string; points: number; tags: string[]; solved: boolean }
const props = defineProps<{ id: string }>()
const challenge = ref<Challenge | null>(null)
const userInput = ref('')
const solved = ref<boolean>(false)
const transferMsg = ref<string | null>(null)
const cookieMsg = ref<string | null>(null)

// Double Submit Cookie: httpOnly でない csrfToken を読み、ヘッダにも同じ値を載せる
function getCookie(name: string): string {
  return document.cookie.split('; ').find(c => c.startsWith(name + '='))?.split('=')[1] ?? ''
}

function showCookies() {
  cookieMsg.value = document.cookie || '(JS から読める Cookie はありません)'
}

// 正規の送金: POST + CSRFトークン → 成功する
async function legitTransfer() {
  const res = await fetch('/api/transfer', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'x-csrf-token': getCookie('csrfToken') },
    body: JSON.stringify({ to: 'attacker', amount: 100 })
  })
  const data = await res.json()
  transferMsg.value = data.ok
    ? `✅ 正規の送金は成功（残高: ${data.balance}）。トークンが一致したため受理されました。`
    : `送金できませんでした: ${data.error || 'unknown'}`
}

// CSRF攻撃の再現: トークン無しの送金 → 403 で拒否される
async function attackTransfer() {
  const res = await fetch('/api/transfer', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: 'attacker', amount: 100 })
  })
  if (res.status === 403) {
    transferMsg.value = '🛡️ トークン無しの送金は 403 で拒否されました（CSRF対策が有効）。'
  } else {
    const data = await res.json().catch(() => ({}))
    transferMsg.value = `想定外: ステータス ${res.status} / ${JSON.stringify(data)}`
  }
}

onMounted(async () => {
  const res = await fetch('/api/challenges/' + props.id, { credentials: 'include' })
  challenge.value = await res.json()
})
</script>
